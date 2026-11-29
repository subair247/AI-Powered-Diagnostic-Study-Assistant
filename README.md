# AI-Powered Diagnostic Study Assistant
We built a full-stack **AI-Powered Diagnostic Study Assistant** that acts like a "study doctor" for students preparing for exams. Instead of waiting passively for a student to ask questions, the application ingests the student's own course materials (Syllabus, Study Material, and Past Papers), maps exam weightage, tests understanding with source-cited diagnostic quizzes, diagnoses weak topics in a color-coded **Gap Report**, and generates an **Adaptive Revision Plan** that updates automatically as the student improves.

## Description
Students often revise every chapter equally and still miss the exact concepts they do not understand. A standard chatbot cannot fix this because a student cannot ask about a knowledge gap they do not know they have.

## Retrieval vs. Generation Separation (Mandatory RAG Architecture)
Every AI feature enforces a strict two-stage pipeline in `backend/rag_engine.py` so the LLM never relies on outside internet knowledge.

* **Where Retrieval Is Used (Stage A — Deterministic Search):** `retrieve_topic_context()` queries the student's isolated ChromaDB collection `(user_{user_id}_materials)` filtered strictly by `doc_type="Study Material"` and returns only the top 3–5 matching chunks with exact citation metadata `(filename, page_number, section_heading)`. Zero LLM calls occur in this stage.
* **Where Generation Is Used (Stage B — Constrained Synthesis):** `generate_grounded_quiz()`, `evaluate_student_answer()`, and `explain_topic_grounded()` receive only the Stage A retrieved chunks. Each LangChain prompt instructs Gemini to answer solely from the provided context, cite exact sources, and explicitly state when the uploaded material does not cover a question.
* **How They Are Kept Separate:** Retrieval runs in its own standalone function before any LLM chain is invoked. If Stage A returns zero chunks, Stage B immediately refuses without calling the LLM.

## System Architecture Diagram
```mermaid
flowchart TB
    subgraph L1["Layer 1: Frontend UI (React + Vite + Tailwind CSS)"]
        direction LR
        UI_Login["Login.jsx<br/>Demo Auth"]
        UI_Upload["Upload.jsx<br/>PDF / TXT & Topic Map"]
        UI_Quiz["Quiz.jsx<br/>MCQs, Short Answer & Citations"]
        UI_Gap["GapReport.jsx<br/>Weak / Medium / Strong"]
        UI_Plan["RevisionPlan.jsx<br/>Adaptive Daily Schedule"]
        UI_Dash["Dashboard.jsx<br/>Attempt Progress Charts"]
        UI_Chat["TopicChat.jsx<br/>Grounded Tutor Sidebar"]
    end

    subgraph L2["Layer 2: Backend REST API (FastAPI + Uvicorn)"]
        direction LR
        API_Auth["/api/login"]
        API_Ingest["/api/upload<br/>/api/topics/generate"]
        API_Quiz["/api/quiz/generate<br/>/api/quiz/submit"]
        API_Diag["/api/gap-report<br/>/api/revision-plan<br/>/api/progress"]
        API_Chat["/api/chat/explain"]
    end

    subgraph L3["Layer 3: Core AI & Diagnostic Pipelines (LangChain + Gemini)"]
        direction LR
        ING["ingestion.py<br/>PyMuPDF + 600-Char Chunks<br/>+ Metadata Tagging"]
        RAG_A["rag_engine.py — STAGE A<br/>Retrieval Only<br/>ChromaDB Filtered Search"]
        RAG_B["rag_engine.py — STAGE B<br/>Constrained Generation<br/>Pydantic Structured JSON"]
        DIAG["diagnostic.py<br/>Cosine Past-Paper Matching<br/>Gap Tiers & Priority Scoring"]
    end

    subgraph L4["Layer 4: Persistent Local Storage"]
        direction LR
        DB[("SQLite<br/>storage/study_app.db<br/>Users, Documents, Topics,<br/>QuizAttempts, RevisionPlans")]
        VDB[("ChromaDB<br/>storage/chroma_db/<br/>User-Isolated Embeddings<br/>+ Cosine Similarity")]
        FS[("Raw Files<br/>storage/uploads/")]
    end

    UI_Login --> API_Auth
    UI_Upload --> API_Ingest
    UI_Quiz --> API_Quiz
    UI_Gap --> API_Diag
    UI_Plan --> API_Diag
    UI_Dash --> API_Diag
    UI_Chat --> API_Chat

    API_Auth --> DB
    API_Ingest --> ING
    API_Ingest --> DIAG
    API_Quiz --> RAG_A
    API_Chat --> RAG_A
    RAG_A -->|"Top 3-5 Chunks + Citations"| RAG_B
    API_Diag --> DIAG
    DIAG --> RAG_B

    ING --> FS
    ING --> VDB
    ING --> DB
    RAG_A --> VDB
    DIAG --> DB
    DIAG --> VDB

    style L1 fill:#ecfdf5,stroke:#10b981,stroke-width:2px,color:#064e3b
    style L2 fill:#d1fae5,stroke:#059669,stroke-width:2px,color:#064e3b
    style L3 fill:#a7f3d0,stroke:#047857,stroke-width:2px,color:#022c22
    style L4 fill:#f0fdf4,stroke:#15803d,stroke-width:2px,color:#14532d
    style RAG_A fill:#6ee7b7,stroke:#047857,stroke-width:2px,color:#022c22
    style RAG_B fill:#34d399,stroke:#065f46,stroke-width:2px,color:#022c22
```

## Key Features
* **Demo Login & Persistent Storage:** Pre-seeded demo credentials `(student@demo.com / demo123)` with persistent SQLite storage for student profiles, uploaded files, topic maps, quiz attempts, and revision plans.
* **Document Ingestion & Metadata Chunking:** Uploads `.pdf` and `.txt` files categorized as **Syllabus, Study Material,** or **Past Papers,** extracts text page-by-page using PyMuPDF, splits into 600-character overlapping chunks (100-character overlap), and indexes embeddings in user-specific ChromaDB collections.
* **Syllabus Topic Map & Past Paper Exam Weightage:** Extracts structured topics and subtopics from uploaded syllabi and matches extracted past-paper questions to syllabus topics using ChromaDB cosine similarity to compute `past_paper_frequency`.
* **Grounded Diagnostic Quiz & Answer Evaluator:** Generates MCQs and short-answer questions strictly from retrieved study material chunks with exact source citation badges `(filename, Page X (Heading))`, then evaluates submitted answers with right/wrong explanations grounded in the source text.
* **Color-Coded Gap Report (Core Output):** Classifies every topic into **Weak (< 50%, Red), Medium (50%–79%, Yellow),** and **Strong (≥ 80%, Green),** calculates urgency using `priority_score = (1.0 - accuracy) * (1 + exam_frequency * 0.2)`, and generates data-backed diagnostic reasons from missed questions.
* **Adaptive Revision Plan:** Generates a day-by-day study schedule tailored to the student's available days and hours per day—placing weak, high-weightage topics first and automatically shrinking or removing mastered topics after re-tests.
* **Grounded "Explain This Topic" Chat:** Slide-out tutor sidebar powered by the same two-stage RAG pipeline that cites uploaded files and refuses to answer topics outside the student's material.
* **Progress Dashboard:** Tracks attempt-over-attempt score improvements per topic with visual progress bars, delta badges, and a full attempt history table.

## Tech Stack Used

| Frontend | Backend & Storage | AI & Document Pipeline |
|---|---|---|
| **React** — UI for login, upload, topic map, quiz, gap report, revision plan, dashboard, and tutor sidebar | **FastAPI + Uvicorn** — Python 3.11 REST API server | **LangChain** (`langchain-google-genai`) — Prompt pipelines and `.with_structured_output()` |
| **Vite** — Frontend build tool and dev server |**uv** — Fast Python virtual environment and package manager | **Google Gemini** — `gemini-2.5-flash` LLM and `models/gemini-embedding-001` embeddings |
| **Tailwind CSS** — Responsive styling and Weak/Medium/Strong color-coded cards | **Pydantic** — Request validation and structured LLM JSON schemas | **ChromaDB** (`langchain-chroma`) — Persistent user-isolated vector store with cosine similarity |
| | **SQLite + SQLAlchemy** — Persistent relational storage (`Users`, `Documents`, `Topics`, `QuizAttempts`, `RevisionPlans`) | **PyMuPDF** (`fitz`) — Page-by-page PDF text and section heading extraction | 

## Challenges Faced & How We Solved Them

| Challenge | How We Solved It |
|---|---|
| **Preventing LLM hallucinations & outside-knowledge answers** | Enforced a strict two-stage RAG pipeline in `backend/rag_engine.py`: Stage A retrieves only `doc_type="Study Material"` chunks from ChromaDB, and Stage B prompts Gemini to answer strictly from that context with mandatory source citations when the topic is covered. |
| **Unreliable free-text JSON from LLM responses** | Defined strict Pydantic output schemas in `backend/models.py` and bound them via LangChain's `.with_structured_output(...)` across syllabus extraction, quiz generation, answer grading, diagnostic reasons, and revision plan generation. |
| **Accurate past-paper-to-syllabus topic matching** | Extracted individual questions from Past Papers and matched each question to the closest syllabus topic using ChromaDB vector similarity search configured with `collection_metadata={"hnsw:space": "cosine"}`. |
| **Gemini Free-Tier daily quota limits (429 RESOURCE_EXHAUSTED)** | Loaded `GEMINI_API_KEY` and `GEMINI_MODEL (gemini-2.5-flash)` via `.env` so API keys can be rotated cleanly without modifying backend code. |
| **Keeping student data isolated and persistent across restarts** | Stored relational records per `user_id` in `storage/study_app.db` and created user-specific persistent ChromaDB collections (`user_{user_id}_materials`) in `storage/chroma_db/`. |    

## Quick Start (Run Locally)
### 1. Backend Setup (using `uv`)
```
uv venv
.\.venv\Scripts\Activate.ps1
uv pip install -r requirements.txt
```

Create a `.env` file in the project root:
```
GEMINI_API_KEY=your_gemini_api_key_here
```

Seed the SQLite database and start FastAPI (from the project root folder):
```
python backend/seed_demo.py
uvicorn backend.main:app --reload
```

### 2. Frontend Setup (in a second terminal)
```
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` and sign in with the demo credentials: `student@demo.com` / `demo123`.