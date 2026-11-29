from typing import List, Literal, Optional
from pydantic import BaseModel, Field

# Authentication 
class LoginRequest(BaseModel):
    email: str
    password: str

class LoginResponse(BaseModel):
    user_id: int
    name: str
    email: str
    token: str

# Syllabus Topic 
class TopicItem(BaseModel):
    name: str = Field(description="Main syllabus topic name")
    subtopics: List[str] = Field(default_factory=list, description="List of subtopics under this topic")


class SyllabusTopicMapOutput(BaseModel):
    topics: List[TopicItem] = Field(description="Structured list of syllabus topics and subtopics")


class ExtractedQuestionsOutput(BaseModel):
    questions: List[str] = Field(description="Individual exam questions extracted from past paper text")


class TopicResponse(BaseModel):
    id: int
    name: str
    subtopics: List[str]
    past_paper_frequency: int

# Diagnostic 
class QuizQuestion(BaseModel):
    question_type: Literal["mcq", "short_answer"] = Field(
        description="Either 'mcq' or 'short_answer'"
    )
    question: str = Field(description="Diagnostic question strictly based on the provided context")
    options: Optional[List[str]] = Field(
        default=None,
        description="4 answer choices if question_type is 'mcq', otherwise null",
    )
    correct_answer: str = Field(description="Exact correct answer grounded in the context")
    explanation: str = Field(description="Why this answer is correct based on the source text")
    citation: str = Field(description="Exact citation string, e.g. 'Physics_Notes.pdf, Page 14'")


class GeneratedQuizOutput(BaseModel):
    questions: List[QuizQuestion]


class QuizGenerateRequest(BaseModel):
    user_id: int
    topic_id: int
    num_questions: int = Field(default=3, ge=1, le=5)


class StudentAnswerItem(BaseModel):
    question: str
    question_type: Literal["mcq", "short_answer"]
    correct_answer: str
    student_answer: str
    citation: str


class QuizSubmitRequest(BaseModel):
    user_id: int
    topic_id: int
    answers: List[StudentAnswerItem]


class AnswerEvaluationOutput(BaseModel):
    is_correct: bool = Field(description="True if the student's answer is correct, else False")
    explanation: str = Field(
        description="Clear explanation of why the student's answer is right or wrong using ONLY the source context"
    )
    citation: str = Field(description="Exact source citation supporting the explanation")

# Gap report 
class DiagnosticReasonOutput(BaseModel):
    reason: str = Field(
        description="Concise medical-style diagnostic reason pinpointing the specific concept missed"
    )


class TopicGapItem(BaseModel):
    topic_id: int
    topic_name: str
    subtopics: List[str]
    past_paper_frequency: int
    attempts_count: int
    accuracy_pct: float
    status: Literal["Weak", "Medium", "Strong"]
    badge_color: Literal["red", "yellow", "green"]
    priority_score: float
    diagnostic_reason: str

# Revision Plan 
class RevisionPlanRequest(BaseModel):
    user_id: int
    days_available: int = Field(ge=1, le=60)
    hours_per_day: float = Field(gt=0, le=16)


class DayTask(BaseModel):
    topic: str = Field(description="Syllabus topic to study")
    focus_area: str = Field(description="Specific weak subtopic or concept to focus on")
    hours: float = Field(description="Hours allocated for this topic on this day")
    priority: Literal["High", "Medium", "Low"]
    reason: str = Field(description="Why this topic is prioritized here based on gap & exam weightage")


class DaySchedule(BaseModel):
    day: int
    tasks: List[DayTask]


class RevisionPlanOutput(BaseModel):
    summary: str = Field(description="Brief overview of how the schedule prioritizes weak, high-weightage topics")
    schedule: List[DaySchedule]

# Ground Chat
class TopicChatRequest(BaseModel):
    user_id: int
    topic_name: str
    question: str


class TopicChatResponse(BaseModel):
    answer: str
    citations: List[str]
    retrieved_chunks_count: int