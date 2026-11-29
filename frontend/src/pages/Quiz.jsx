import React, { useEffect, useState } from "react";

const API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

export default function Quiz({ user, onOpenChat }) {
  const [topics, setTopics] = useState([]);
  const [selectedTopicId, setSelectedTopicId] = useState("");
  const [quizData, setQuizData] = useState(null);
  const [answers, setAnswers] = useState({});
  const [evaluation, setEvaluation] = useState(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadTopics() {
      try {
        const res = await fetch(`${API_URL}/api/topics/${user.user_id}`);
        if (res.ok) {
          const data = await res.json();
          setTopics(data);
          if (data.length > 0) setSelectedTopicId(String(data[0].id));
        }
      } catch (err) {
        setError("Could not load syllabus topics.");
      }
    }
    loadTopics();
  }, [user.user_id]);

  async function handleGenerateQuiz() {
    if (!selectedTopicId) return;
    setError("");
    setEvaluation(null);
    setAnswers({});
    setLoading(true);

    try {
      const res = await fetch(`${API_URL}/api/quiz/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: user.user_id,
          topic_id: Number(selectedTopicId),
          num_questions: 3,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.detail || "Failed to generate quiz.");
      } else {
        setQuizData(data);
      }
    } catch (err) {
      setError("Failed to connect to backend.");
    }

    setLoading(false);
  }

  function handleAnswerChange(index, value) {
    setAnswers((prev) => ({ ...prev, [index]: value }));
  }

  async function handleSubmitQuiz(e) {
    e.preventDefault();
    if (!quizData) return;

    setError("");
    setSubmitting(true);

    const payload = {
      user_id: user.user_id,
      topic_id: quizData.topic_id,
      answers: quizData.questions.map((q, idx) => ({
        question: q.question,
        question_type: q.question_type,
        correct_answer: q.correct_answer,
        student_answer: answers[idx] || "",
        citation: q.citation,
      })),
    };

    try {
      const res = await fetch(`${API_URL}/api/quiz/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.detail || "Failed to evaluate answers.");
      } else {
        setEvaluation(data);
      }
    } catch (err) {
      setError("Failed to submit quiz.");
    }

    setSubmitting(false);
  }

  return (
    <div className="space-y-6">
      {/* Topic Selector */}
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
        <h2 className="text-xl font-bold text-slate-900">Diagnostic Quiz</h2>
        <p className="text-sm text-slate-600 mt-1">
          Questions are generated strictly from your uploaded Study Material with exact source citations.
        </p>

        <div className="mt-4 flex flex-wrap gap-4 items-end">
          <div className="flex-1 min-w-56">
            <label className="block text-sm font-medium text-slate-700">Select Syllabus Topic</label>
            <select
              value={selectedTopicId}
              onChange={(e) => setSelectedTopicId(e.target.value)}
              className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              {topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} (Past Papers: {t.past_paper_frequency})
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={handleGenerateQuiz}
            disabled={loading || topics.length === 0}
            className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg disabled:opacity-50"
          >
            {loading ? "Generating Quiz..." : "Generate Diagnostic Quiz"}
          </button>
        </div>

        {error && (
          <p className="mt-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
            {error}
          </p>
        )}
      </div>

      {/* Quiz Questions Form */}
      {quizData && !evaluation && (
        <form onSubmit={handleSubmitQuiz} className="space-y-4">
          {quizData.questions.map((q, idx) => (
            <div key={idx} className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
              <div className="flex flex-wrap justify-between items-start gap-2">
                <span className="text-xs font-semibold uppercase text-blue-700 bg-blue-50 px-2.5 py-1 rounded-full">
                  Question {idx + 1} • {q.question_type === "mcq" ? "Multiple Choice" : "Short Answer"}
                </span>
                <span className="text-xs font-medium text-slate-700 bg-slate-100 px-2.5 py-1 rounded-full">
                  Source: {q.citation}
                </span>
              </div>

              <p className="mt-3 font-medium text-slate-900">{q.question}</p>

              {q.question_type === "mcq" && q.options ? (
                <div className="mt-3 space-y-2">
                  {q.options.map((opt, optIdx) => (
                    <label
                      key={optIdx}
                      className="flex items-center gap-2.5 p-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer text-sm"
                    >
                      <input
                        type="radio"
                        name={`q-${idx}`}
                        value={opt}
                        checked={answers[idx] === opt}
                        onChange={() => handleAnswerChange(idx, opt)}
                        required
                      />
                      <span>{opt}</span>
                    </label>
                  ))}
                </div>
              ) : (
                <textarea
                  rows="3"
                  placeholder="Type your answer here..."
                  value={answers[idx] || ""}
                  onChange={(e) => handleAnswerChange(idx, e.target.value)}
                  required
                  className="mt-3 w-full p-3 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              )}
            </div>
          ))}

          <button
            type="submit"
            disabled={submitting}
            className="px-6 py-2.5 bg-green-600 hover:bg-green-700 text-white font-medium rounded-lg disabled:opacity-50"
          >
            {submitting ? "Evaluating Answers..." : "Submit Answers"}
          </button>
        </form>
      )}

      {/* Grounded Evaluation Feedback */}
      {evaluation && (
        <div className="space-y-4">
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex flex-wrap justify-between items-center gap-4">
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                {evaluation.topic_name} — Attempt #{evaluation.attempt_number}
              </h3>
              <p className="text-sm text-slate-600 mt-1">
                Score: <strong>{evaluation.correct_answers}/{evaluation.total_questions}</strong> ({evaluation.accuracy_pct}%)
              </p>
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => onOpenChat(evaluation.topic_name)}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-lg"
              >
                Explain This Topic
              </button>
              <button
                onClick={handleGenerateQuiz}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white text-sm font-medium rounded-lg"
              >
                Retake Quiz
              </button>
            </div>
          </div>

          {evaluation.results.map((item, idx) => (
            <div
              key={idx}
              className={`p-5 rounded-xl border ${
                item.is_correct ? "bg-green-50 border-green-200" : "bg-red-50 border-red-200"
              }`}
            >
              <div className="flex flex-wrap justify-between items-center gap-2">
                <span
                  className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                    item.is_correct ? "bg-green-200 text-green-900" : "bg-red-200 text-red-900"
                  }`}
                >
                  {item.is_correct ? "Correct" : "Incorrect"}
                </span>
                <span className="text-xs text-slate-700 bg-white px-2.5 py-1 rounded-full border border-slate-200">
                  Source: {item.citation}
                </span>
              </div>

              <p className="mt-2 font-medium text-slate-900">{item.question}</p>
              <p className="mt-1 text-sm text-slate-700">
                <strong>Your Answer:</strong> {item.student_answer}
              </p>
              {!item.is_correct && (
                <p className="mt-1 text-sm text-slate-700">
                  <strong>Expected Answer:</strong> {item.correct_answer}
                </p>
              )}
              <p className="mt-2 text-sm text-slate-800">
                <strong>Explanation:</strong> {item.explanation}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}