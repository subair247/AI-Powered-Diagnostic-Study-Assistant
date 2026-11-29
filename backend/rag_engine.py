import os
from dotenv import load_dotenv
from langchain_core.prompts import ChatPromptTemplate
from langchain_google_genai import ChatGoogleGenerativeAI

from backend.ingestion import get_user_vectorstore
from backend.models import AnswerEvaluationOutput, GeneratedQuizOutput

load_dotenv()

def get_llm():
    api_key = os.getenv("GEMINI_API_KEY")
    model_name = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")
    return ChatGoogleGenerativeAI(
        model=model_name,
        google_api_key=api_key,
        temperature=0, 
    )

def format_context(retrieved_blocks):
    parts = []
    for block in retrieved_blocks:
        parts.append(f"[Source: {block['citation']}]\n{block['content']}")
    return "\n\n".join(parts)

# STAGE A: RETRIEVAL ONLY (Deterministic Search — No LLM Call)
def retrieve_topic_context(user_id, query, top_k=4):
    """
    Searches ONLY the student's uploaded 'Study Material' chunks in ChromaDB.
    Returns top 3-5 matching chunks along with their exact source citations.
    """
    vectorstore = get_user_vectorstore(user_id)

    docs = vectorstore.similarity_search(
        query=query,
        k=top_k,
        filter={"doc_type": "Study Material"},
    )

    retrieved_blocks = []
    for doc in docs:
        meta = doc.metadata
        citation = f"{meta['filename']}, Page {meta['page_number']} ({meta['section_heading']})"
        retrieved_blocks.append(
            {
                "content": doc.page_content,
                "citation": citation,
            }
        )

    return retrieved_blocks

# STAGE B: CONSTRAINED GENERATION (Uses ONLY Stage A Output)

# Generated Quiz Questions (Diagnostic)
def generate_grounded_quiz(topic_name, retrieved_blocks, num_questions=3):
    if not retrieved_blocks:
        return GeneratedQuizOutput(questions=[])

    context_str = format_context(retrieved_blocks)

    prompt = ChatPromptTemplate.from_template(
        """You are a diagnostic exam generator.
Create {num_questions} diagnostic questions on the topic "{topic_name}".
Include a mix of multiple-choice ('mcq' with 4 options) and 'short_answer' questions.

STRICT RULES:
1. Use ONLY the Context provided below. Do not use any outside knowledge.
2. Every question MUST include the exact citation from the [Source: ...] label.
3. For each question, explain why the correct answer is right based ONLY on the Context.

Context:
{context}"""
    )

    llm = get_llm().with_structured_output(GeneratedQuizOutput)
    chain = prompt | llm
    return chain.invoke(
        {
            "num_questions": num_questions,
            "topic_name": topic_name,
            "context": context_str,
        }
    )

#Evaluate Student Answer (Diagnostic)
def evaluate_student_answer(question, correct_answer, student_answer, retrieved_blocks):
    context_str = format_context(retrieved_blocks)

    prompt = ChatPromptTemplate.from_template(
        """You are a strict, helpful study evaluator.
Grade the student's answer using ONLY the Context provided below.

STRICT RULES:
1. Decide if the student's answer is correct (true/false).
2. Explain clearly WHY the answer is right or wrong using ONLY the Context.
3. Include the exact source citation from the [Source: ...] label.

Question: {question}
Expected Answer: {correct_answer}
Student's Answer: {student_answer}

Context:
{context}"""
    )

    llm = get_llm().with_structured_output(AnswerEvaluationOutput)
    chain = prompt | llm
    return chain.invoke(
        {
            "question": question,
            "correct_answer": correct_answer,
            "student_answer": student_answer,
            "context": context_str,
        }
    )

#Explain Topic Grounded (Diagnostic)
def explain_topic_grounded(topic_name, student_question, retrieved_blocks):
    if not retrieved_blocks:
        return {
            "answer": "Your uploaded study material does not cover this topic or question.",
            "citations": [],
            "retrieved_chunks_count": 0,
        }

    context_str = format_context(retrieved_blocks)
    citations = list({block["citation"] for block in retrieved_blocks})

    prompt = ChatPromptTemplate.from_template(
        """You are a grounded study tutor explaining "{topic_name}".

STRICT RULES:
1. Use ONLY the provided Context to answer the student's question.
2. If the answer is not in the Context, state clearly: "Your uploaded study material does not cover this."
3. Cite the exact filename and page number from the [Source: ...] labels in your explanation.

Context:
{context}

Student's Question:
{student_question}"""
    )

    llm = get_llm()
    chain = prompt | llm
    response = chain.invoke(
        {
            "topic_name": topic_name,
            "context": context_str,
            "student_question": student_question,
        }
    )

    return {
        "answer": response.content,
        "citations": citations,
        "retrieved_chunks_count": len(retrieved_blocks),
    }