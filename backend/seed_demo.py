import hashlib
import json 
import sys
from pathlib import Path 

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from backend.database import SessionLocal, Topic, User, init_db


def hash_password(password: str) -> str:
    """Simple SHA-256 hash using Python's standard library (no extra package needed)."""
    return hashlib.sha256(password.encode("utf-8")).hexdigest()


def seed_demo_data():
    """Creates the SQLite DB, demo user (student@demo.com / demo123), and sample syllabus topics."""
    init_db()
    db = SessionLocal()

    try:
        demo_user = db.query(User).filter(User.email == "student@demo.com").first()
        if not demo_user:
            demo_user = User(
                name="Demo Student",
                email="student@demo.com",
                password_hash=hash_password("demo123"),
            )
            db.add(demo_user)
            db.commit()
            db.refresh(demo_user)
            print("Created demo user: student@demo.com / demo123")
        else:
            print("Demo user already exists: student@demo.com")


        existing_topics = db.query(Topic).filter(Topic.user_id == demo_user.id).count()
        if existing_topics == 0:
            sample_topics = [
                {
                    "name": "Thermodynamics",
                    "subtopics": [
                        "First Law of Thermodynamics",
                        "Adiabatic and Isothermal Processes",
                        "Second Law and Entropy",
                    ],
                    "past_paper_frequency": 5,
                },
                {
                    "name": "Electromagnetism",
                    "subtopics": [
                        "Gauss's Law",
                        "Faraday's Law of Induction",
                        "Magnetic Fields and Lorentz Force",
                    ],
                    "past_paper_frequency": 4,
                },
                {
                    "name": "Wave Optics",
                    "subtopics": [
                        "Interference and Young's Double Slit",
                        "Diffraction",
                        "Polarization",
                    ],
                    "past_paper_frequency": 2,
                },
                {
                    "name": "Classical Mechanics",
                    "subtopics": [
                        "Newton's Laws of Motion",
                        "Work, Energy, and Power",
                        "Rotational Dynamics",
                    ],
                    "past_paper_frequency": 3,
                },
            ]

            for item in sample_topics:
                topic = Topic(
                    user_id=demo_user.id,
                    name=item["name"],
                    subtopics_json=json.dumps(item["subtopics"]),
                    past_paper_frequency=item["past_paper_frequency"],
                )
                db.add(topic)

            db.commit()
            print(f"Seeded {len(sample_topics)} sample syllabus topics for Demo Student.")
        else:
            print(f"Demo user already has {existing_topics} topics. Skipping sample topics.")

    finally:
        db.close()


if __name__ == "__main__":
    seed_demo_data()