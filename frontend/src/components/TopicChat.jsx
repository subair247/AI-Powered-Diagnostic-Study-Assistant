import React, { useState } from "react";

const API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

export default function TopicChat({ user, topicName, onClose }) {
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);

  async function handleAsk(e) {
    e.preventDefault();
    if (!question.trim()) return;

    const studentQuestion = question.trim();
    setMessages((prev) => [...prev, { role: "student", text: studentQuestion }]);
    setQuestion("");
    setLoading(true);

    try {
      const res = await fetch(`${API_URL}/api/chat/explain`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: user.user_id,
          topic_name: topicName || "General Study Material",
          question: studentQuestion,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        setMessages((prev) => [
          ...prev,
          { role: "tutor", text: data.detail || "Could not get an answer.", citations: [] },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            role: "tutor",
            text: data.answer,
            citations: data.citations || [],
            chunksCount: data.retrieved_chunks_count || 0,
          },
        ]);
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: "tutor", text: "Failed to connect to backend.", citations: [] },
      ]);
    }

    setLoading(false);
  }

  return (
    <div className="fixed inset-y-0 right-0 w-full max-w-md bg-white border-l border-slate-200 shadow-xl flex flex-col z-50">
      {/* Sidebar Header */}
      <div className="p-4 border-b border-slate-200 flex justify-between items-center bg-slate-900 text-white">
        <div>
          <h3 className="font-bold text-sm">Explain This Topic (Grounded Tutor)</h3>
          <p className="text-xs text-slate-300 mt-0.5">
            Topic: {topicName || "All Uploaded Study Material"}
          </p>
        </div>
        <button
          onClick={onClose}
          className="px-2.5 py-1 text-xs bg-slate-700 hover:bg-slate-600 rounded"
        >
          Close
        </button>
      </div>

      {/* Chat Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50">
        {messages.length === 0 && (
          <p className="text-xs text-slate-500 bg-white p-3 rounded-lg border border-slate-200">
            Ask any question about this topic. The tutor answers strictly from your uploaded Study Material and shows exact citations.
          </p>
        )}

        {messages.map((msg, idx) => (
          <div
            key={idx}
            className={`p-3 rounded-lg text-sm ${
              msg.role === "student"
                ? "bg-blue-600 text-white ml-8"
                : "bg-white border border-slate-200 text-slate-800 mr-4"
            }`}
          >
            <p className="whitespace-pre-wrap">{msg.text}</p>

            {msg.role === "tutor" && msg.citations && msg.citations.length > 0 && (
              <div className="mt-2 pt-2 border-t border-slate-100">
                <p className="text-xs font-semibold text-slate-500">
                  Sources ({msg.chunksCount} chunk(s) retrieved):
                </p>
                <ul className="mt-1 space-y-0.5 text-xs text-blue-700">
                  {msg.citations.map((c, cIdx) => (
                    <li key={cIdx}>• {c}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ))}

        {loading && <p className="text-xs text-slate-500">Searching uploaded study material...</p>}
      </div>

      {/* Input Box */}
      <form onSubmit={handleAsk} className="p-3 border-t border-slate-200 flex gap-2 bg-white">
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about this topic..."
          className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <button
          type="submit"
          disabled={loading}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg disabled:opacity-50"
        >
          Ask
        </button>
      </form>
    </div>
  );
}