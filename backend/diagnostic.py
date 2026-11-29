import json
import os
from dotenv import load_dotenv
from langchain_chroma import Chroma
from langchain_core.prompts import ChatPromptTemplate
from langchain_google_genai import GoogleGenerativeAIEmbeddings

from backend.database import QuizAttempt, RevisionPlan, Topic
from backend.ingestion import get_chunks_by_doc_type
from backend.models import (
    DiagnosticReasonOutput,
    ExtractedQuestionsOutput,
    RevisionPlanOutput,
    SyllabusTopicMapOutput,
)
from backend.rag_engine import get_llm

load_dotenv()


def extract_syllabus_topics(db, user_id):
    chunks = get_chunks_by_doc_type(user_id, "Syllabus")
    if not chunks:
        return []

    syllabus_text = ""
    for c in chunks:
        syllabus_text += c["content"] + "\n\n"

    prompt = ChatPromptTemplate.from_template(
        """Extract all main topics and their subtopics from this syllabus.
Only include topics that appear in the text.

Syllabus:
{syllabus_text}"""
    )
    llm = get_llm().with_structured_output(SyllabusTopicMapOutput)
    chain = prompt | llm
    result = chain.invoke({"syllabus_text": syllabus_text})

    db.query(Topic).filter(Topic.user_id == user_id).delete()
    db.commit()

    saved_topics = []
    for item in result.topics:
        new_topic = Topic(
            user_id=user_id,
            name=item.name,
            subtopics_json=json.dumps(item.subtopics),
            past_paper_frequency=0,
        )
        db.add(new_topic)
        saved_topics.append(new_topic)

    db.commit()
    return saved_topics


def match_past_papers_to_topics(db, user_id, saved_topics):
    chunks = get_chunks_by_doc_type(user_id, "Past Papers")
    if not chunks or not saved_topics:
        return

    past_text = ""
    for c in chunks:
        past_text += c["content"] + "\n\n"

    prompt = ChatPromptTemplate.from_template(
        """Extract each individual exam question from the past paper text below.

Past Paper:
{past_text}"""
    )
    llm = get_llm().with_structured_output(ExtractedQuestionsOutput)
    chain = prompt | llm
    result = chain.invoke({"past_text": past_text})

    if not result.questions:
        return

    topic_texts = []
    topic_metas = []
    for idx, topic in enumerate(saved_topics):
        subtopics = json.loads(topic.subtopics_json)
        topic_texts.append(topic.name + ": " + ", ".join(subtopics))
        topic_metas.append({"topic_index": idx})

    embeddings = GoogleGenerativeAIEmbeddings(
        model="models/gemini-embedding-001",
        google_api_key=os.getenv("GEMINI_API_KEY"),
    )
    topic_store = Chroma.from_texts(
        texts=topic_texts,
        embedding=embeddings,
        metadatas=topic_metas,
        collection_name=f"temp_topics_{user_id}",
        collection_metadata={"hnsw:space": "cosine"},
    )

    for question in result.questions:
        matches = topic_store.similarity_search(question, k=1)
        if matches:
            best_index = matches[0].metadata["topic_index"]
            saved_topics[best_index].past_paper_frequency += 1

    db.commit()
    topic_store.delete_collection()

def build_syllabus_topic_map(db, user_id):
    saved_topics = extract_syllabus_topics(db, user_id)
    match_past_papers_to_topics(db, user_id, saved_topics)
    for topic in saved_topics:
        db.refresh(topic)
    return saved_topics


def classify_topic_gap(correct, total, exam_frequency):
    accuracy = (correct / total) if total > 0 else 0.0

    if accuracy < 0.50:
        status = "Weak"
        color = "red"
    elif accuracy < 0.80:
        status = "Medium"
        color = "yellow"
    else:
        status = "Strong"
        color = "green"

    priority_score = round((1.0 - accuracy) * (1 + exam_frequency * 0.2), 2)

    return {
        "accuracy_pct": round(accuracy * 100, 1),
        "status": status,
        "badge_color": color,
        "priority_score": priority_score,
    }


def generate_diagnostic_reason(topic_name, correct, total, exam_frequency, wrong_items):

    if total == 0:
        return f"Not attempted yet. Appeared {exam_frequency} time(s) in past papers."

    if len(wrong_items) == 0:
        return f"Answered all {correct}/{total} questions correctly on {topic_name}."

    wrong_text = ""
    for w in wrong_items:
        wrong_text += f"- Question: {w['question']}\n"
        wrong_text += f"  Student Answer: {w['student_answer']} | Correct Answer: {w['correct_answer']}\n"

    prompt = ChatPromptTemplate.from_template(
        """You are a study doctor writing a 1-sentence diagnosis.
Topic: {topic_name}
Score: {correct}/{total}

Missed Questions:
{wrong_text}

Explain in one clear sentence which exact concept the student struggled with."""
    )
    llm = get_llm().with_structured_output(DiagnosticReasonOutput)
    chain = prompt | llm
    result = chain.invoke(
        {
            "topic_name": topic_name,
            "correct": correct,
            "total": total,
            "wrong_text": wrong_text,
        }
    )
    return result.reason

def compute_gap_report(db, user_id):
    topics = db.query(Topic).filter(Topic.user_id == user_id).all()
    report = []

    for topic in topics:
        attempts = (
            db.query(QuizAttempt)
            .filter(QuizAttempt.user_id == user_id, QuizAttempt.topic_id == topic.id)
            .order_by(QuizAttempt.attempt_number.asc())
            .all()
        )

        correct = 0
        total = 0
        wrong_items = []

        if attempts:
            latest = attempts[-1]
            correct = latest.correct_answers
            total = latest.total_questions
            details = json.loads(latest.details_json or "[]")
            for item in details:
                if not item.get("is_correct", False):
                    wrong_items.append(item)

        gap = classify_topic_gap(correct, total, topic.past_paper_frequency)
        reason = generate_diagnostic_reason(
            topic.name, correct, total, topic.past_paper_frequency, wrong_items
        )

        report.append(
            {
                "topic_id": topic.id,
                "topic_name": topic.name,
                "subtopics": json.loads(topic.subtopics_json or "[]"),
                "past_paper_frequency": topic.past_paper_frequency,
                "attempts_count": len(attempts),
                "accuracy_pct": gap["accuracy_pct"],
                "status": gap["status"],
                "badge_color": gap["badge_color"],
                "priority_score": gap["priority_score"],
                "diagnostic_reason": reason,
            }
        )

    report.sort(key=lambda x: x["priority_score"], reverse=True)
    return report


def build_revision_plan(db, user_id, days_available, hours_per_day):
    gap_report = compute_gap_report(db, user_id)
    if not gap_report:
        return None

    topics_text = ""
    for item in gap_report:
        topics_text += (
            f"- {item['topic_name']} | Status: {item['status']} | "
            f"Accuracy: {item['accuracy_pct']}% | Exam Frequency: {item['past_paper_frequency']} | "
            f"Priority: {item['priority_score']} | Reason: {item['diagnostic_reason']}\n"
        )

    prompt = ChatPromptTemplate.from_template(
        """Create a {days_available}-day study schedule with at most {hours_per_day} hours per day.

RULES:
1. Put 'Weak' and high-priority topics on the earliest days with the most hours.
2. Give 'Medium' topics targeted review time.
3. Shrink or skip 'Strong' topics because the student already knows them.

Gap Report:
{topics_text}"""
    )

    llm = get_llm().with_structured_output(RevisionPlanOutput)
    chain = prompt | llm
    plan = chain.invoke(
        {
            "days_available": days_available,
            "hours_per_day": hours_per_day,
            "topics_text": topics_text,
        }
    )

    saved_plan = RevisionPlan(
        user_id=user_id,
        days_available=days_available,
        hours_per_day=hours_per_day,
        plan_json=plan.model_dump_json(),
    )
    db.add(saved_plan)
    db.commit()

    return plan.model_dump()