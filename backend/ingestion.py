import os 
from pathlib import Path
import fitz  
from dotenv import load_dotenv
from langchain_chroma import Chroma
from langchain_core.documents import Document as LCDocument
from langchain_google_genai import GoogleGenerativeAIEmbeddings

load_dotenv()

BASE_DIR = Path(__file__).resolve().parent.parent
UPLOADS_DIR = BASE_DIR / "storage" / "uploads"
CHROMA_DIR = BASE_DIR / "storage" / "chroma_db"

UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
CHROMA_DIR.mkdir(parents=True, exist_ok=True)


def get_user_vectorstore(user_id):
    api_key = os.getenv("GEMINI_API_KEY")
    embeddings = GoogleGenerativeAIEmbeddings(
        model="models/gemini-embedding-001",
        google_api_key=api_key,
    )
    return Chroma(
        collection_name=f"user_{user_id}_materials",
        embedding_function=embeddings,
        persist_directory=str(CHROMA_DIR),
    )

def get_section_heading(page_text):
    for line in page_text.splitlines():
        line = line.strip()
        if line:
            return line if len(line) <= 80 else "General"
    return "General"

def extract_chunks_with_metadata(file_path, filename, doc_type, user_id):
    pages = []  

    if filename.lower().endswith(".pdf"):
        pdf = fitz.open(file_path)
        for i in range(len(pdf)):
            text = pdf[i].get_text("text").strip()
            if text:
                pages.append((i + 1, text))
        pdf.close()

    elif filename.lower().endswith(".txt"):
        with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
            text = f.read().strip()
        if text:
            pages.append((1, text))

    else:
        raise ValueError("Only .pdf and .txt files are supported.")

    chunks = []
    for page_num, page_text in pages:
        heading = get_section_heading(page_text)

        for start in range(0, len(page_text), 500):  
            chunk_text = page_text[start : start + 600].strip()
            if not chunk_text:
                continue

            chunks.append(
                LCDocument(
                    page_content=chunk_text,
                    metadata={
                        "user_id": user_id,
                        "filename": filename,
                        "doc_type": doc_type,  
                        "page_number": page_num,
                        "section_heading": heading,
                    },
                )
            )

    return chunks

def ingest_document(file_path, filename, doc_type, user_id):
    chunks = extract_chunks_with_metadata(file_path, filename, doc_type, user_id)
    if not chunks:
        return 0

    vectorstore = get_user_vectorstore(user_id)
    vectorstore.add_documents(chunks)
    return len(chunks)

def get_chunks_by_doc_type(user_id, doc_type):
    vectorstore = get_user_vectorstore(user_id)
    data = vectorstore.get(where={"doc_type": doc_type})

    results = []
    for text, meta in zip(data["documents"], data["metadatas"]):
        results.append({"content": text, "metadata": meta})
    return results