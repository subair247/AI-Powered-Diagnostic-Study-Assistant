import json
import shutil
from pathlib import Path
from fastapi import Depends, FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

from backend.database import Document, QuizAttempt, RevisionPlan, Topic, User, get_db, init_db
from backend.diagnostic import build_revision_plan, build_syllabus_topic_map, compute_gap_report
from backend.ingestion import UPLOADS_DIR, ingest_document
from backend.models import (
    LoginRequest,
    LoginResponse,
    QuizGenerateRequest,
    QuizSubmitRequest,
    RevisionPlanRequest,
    TopicChatRequest,
    TopicChatResponse,
)
from backend.rag_engine import (
    evaluate_student_answer,
    explain_topic_grounded,
    generate_grounded_quiz,
    retrieve_topic_context,
)
from backend.seed_demo import hash_password, seed_demo_data

seed_demo_data()  

app = FastAPI(title="AI-Powered Diagnostic Study Application")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/")
def health_check():
    return {"status": "running", "app": "AI-Powered Diagnostic Study Assistant"}

@app.post("/api/login", response_model=LoginResponse)
def login(data: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == data.email).first()
    if not user or user.password_hash != hash_password(data.password):
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    return LoginResponse(
        user_id=user.id,
        name=user.name,
        email=user.email,
        token=f"session-token-{user.id}",
    )


@app.post("/api/upload")
def upload_document(
    user_id: int = Form(...),
    doc_type: str = Form(...),  
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    if doc_type not in {"Syllabus", "Study Material", "Past Papers"}:
        raise HTTPException(status_code=400, detail="doc_type must be Syllabus, Study Material, or Past Papers.")

    user_folder = UPLOADS_DIR / f"user_{user_id}"
    user_folder.mkdir(parents=True, exist_ok=True)
    saved_path = user_folder / file.filename

    with open(saved_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    try:
        chunk_count = ingest_document(str(saved_path), file.filename, doc_type, user_id)
    except ValueError as err:
        raise HTTPException(status_code=400, detail=str(err))

    doc_record = Document(
        user_id=user_id,
        filename=file.filename,
        doc_type=doc_type,
        file_path=str(saved_path),
        chunk_count=chunk_count,
    )
    db.add(doc_record)
    db.commit()
    db.refresh(doc_record)

    return {
        "document_id": doc_record.id,
        "filename": doc_record.filename,
        "doc_type": doc_record.doc_type,
        "chunk_count": doc_record.chunk_count,
    }


@app.get("/api/documents/{user_id}")
def list_documents(user_id: int, db: Session = Depends(get_db)):
    docs = db.query(Document).filter(Document.user_id == user_id).all()
    results = []
    for d in docs:
        results.append(
            {
                "id": d.id,
                "filename": d.filename,
                "doc_type": d.doc_type,
                "chunk_count": d.chunk_count,
                "uploaded_at": d.uploaded_at.isoformat(),
            }
        )
    return results


@app.post("/api/topics/generate/{user_id}")
def generate_topics(user_id: int, db: Session = Depends(get_db)):
    topics = build_syllabus_topic_map(db, user_id)
    if not topics:
        raise HTTPException(status_code=400, detail="Please upload a Syllabus file first.")

    results = []
    for t in topics:
        results.append(
            {
                "id": t.id,
                "name": t.name,
                "subtopics": json.loads(t.subtopics_json or "[]"),
                "past_paper_frequency": t.past_paper_frequency,
            }
        )
    return results

@app.get("/api/topics/{user_id}")
def get_topics(user_id: int, db: Session = Depends(get_db)):
    topics = db.query(Topic).filter(Topic.user_id == user_id).all()
    results = []
    for t in topics:
        results.append(
            {
                "id": t.id,
                "name": t.name,
                "subtopics": json.loads(t.subtopics_json or "[]"),
                "past_paper_frequency": t.past_paper_frequency,
            }
        )
    return results


@app.post("/api/quiz/generate")
def generate_quiz(req: QuizGenerateRequest, db: Session = Depends(get_db)):
    topic = db.query(Topic).filter(Topic.id == req.topic_id, Topic.user_id == req.user_id).first()
    if not topic:
        raise HTTPException(status_code=404, detail="Topic not found.")

    # STAGE A: Retrieval ONLY
    retrieved_blocks = retrieve_topic_context(req.user_id, topic.name, top_k=4)
    if not retrieved_blocks:
        raise HTTPException(
            status_code=400,
            detail="No Study Material found for this topic. Please upload Study Material notes/textbooks first.",
        )

    # STAGE B: Constrained Generation ONLY
    quiz = generate_grounded_quiz(topic.name, retrieved_blocks, num_questions=req.num_questions)

    return {
        "topic_id": topic.id,
        "topic_name": topic.name,
        "questions": [q.model_dump() for q in quiz.questions],
    }

@app.post("/api/quiz/submit")
def submit_quiz(req: QuizSubmitRequest, db: Session = Depends(get_db)):
    topic = db.query(Topic).filter(Topic.id == req.topic_id, Topic.user_id == req.user_id).first()
    if not topic:
        raise HTTPException(status_code=404, detail="Topic not found.")

    evaluated_details = []
    correct_count = 0

    for item in req.answers:
        retrieved_blocks = retrieve_topic_context(req.user_id, item.question, top_k=3)

        evaluation = evaluate_student_answer(
            question=item.question,
            correct_answer=item.correct_answer,
            student_answer=item.student_answer,
            retrieved_blocks=retrieved_blocks,
        )

        if evaluation.is_correct:
            correct_count += 1

        evaluated_details.append(
            {
                "question": item.question,
                "question_type": item.question_type,
                "student_answer": item.student_answer,
                "correct_answer": item.correct_answer,
                "is_correct": evaluation.is_correct,
                "explanation": evaluation.explanation,
                "citation": evaluation.citation or item.citation,
            }
        )

    total = len(req.answers)
    accuracy = (correct_count / total) if total > 0 else 0.0

    prev_count = (
        db.query(QuizAttempt)
        .filter(QuizAttempt.user_id == req.user_id, QuizAttempt.topic_id == req.topic_id)
        .count()
    )

    attempt = QuizAttempt(
        user_id=req.user_id,
        topic_id=req.topic_id,
        attempt_number=prev_count + 1,
        total_questions=total,
        correct_answers=correct_count,
        accuracy=accuracy,
        details_json=json.dumps(evaluated_details),
    )
    db.add(attempt)
    db.commit()
    db.refresh(attempt)

    return {
        "attempt_id": attempt.id,
        "attempt_number": attempt.attempt_number,
        "topic_name": topic.name,
        "correct_answers": correct_count,
        "total_questions": total,
        "accuracy_pct": round(accuracy * 100, 1),
        "results": evaluated_details,
    }


@app.get("/api/gap-report/{user_id}")
def get_gap_report(user_id: int, db: Session = Depends(get_db)):
    return compute_gap_report(db, user_id)

@app.post("/api/revision-plan")
def create_revision_plan(req: RevisionPlanRequest, db: Session = Depends(get_db)):
    plan = build_revision_plan(db, req.user_id, req.days_available, req.hours_per_day)
    if not plan:
        raise HTTPException(status_code=400, detail="No topics found. Upload a syllabus or seed demo data first.")
    return plan

@app.get("/api/revision-plan/{user_id}")
def get_latest_revision_plan(user_id: int, db: Session = Depends(get_db)):
    latest = (
        db.query(RevisionPlan)
        .filter(RevisionPlan.user_id == user_id)
        .order_by(RevisionPlan.created_at.desc())
        .first()
    )
    if not latest:
        return None

    return {
        "days_available": latest.days_available,
        "hours_per_day": latest.hours_per_day,
        "created_at": latest.created_at.isoformat(),
        "plan": json.loads(latest.plan_json),
    }


@app.post("/api/chat/explain", response_model=TopicChatResponse)
def explain_topic(req: TopicChatRequest):
    # STAGE A: Retrieval ONLY
    search_query = f"{req.topic_name}: {req.question}"
    retrieved_blocks = retrieve_topic_context(req.user_id, search_query, top_k=4)

    # STAGE B: Constrained Generation ONLY
    result = explain_topic_grounded(req.topic_name, req.question, retrieved_blocks)
    return TopicChatResponse(**result)


@app.get("/api/progress/{user_id}")
def get_progress(user_id: int, db: Session = Depends(get_db)):
    attempts = (
        db.query(QuizAttempt)
        .filter(QuizAttempt.user_id == user_id)
        .order_by(QuizAttempt.created_at.asc())
        .all()
    )

    history = []
    for a in attempts:
        topic = db.query(Topic).filter(Topic.id == a.topic_id).first()
        history.append(
            {
                "attempt_id": a.id,
                "topic_id": a.topic_id,
                "topic_name": topic.name if topic else "Unknown",
                "attempt_number": a.attempt_number,
                "correct_answers": a.correct_answers,
                "total_questions": a.total_questions,
                "accuracy_pct": round(a.accuracy * 100, 1),
                "created_at": a.created_at.isoformat(),
            }
        )
    return history