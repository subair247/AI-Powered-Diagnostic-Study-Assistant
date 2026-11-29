import React, { useEffect, useState } from "react";

const API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

export default function Dashboard({ user }) {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadProgress() {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`${API_URL}/api/progress/${user.user_id}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.detail || "Could not load progress history.");
      } else {
        setHistory(data);
      }
    } catch (err) {
      setError("Failed to connect to backend.");
    }
    setLoading(false);
  }

  useEffect(() => {
    loadProgress();
  }, [user.user_id]);

  const groupedByTopic = {};
  for (const item of history) {
    if (!groupedByTopic[item.topic_name]) {
      groupedByTopic[item.topic_name] = [];
    }
    groupedByTopic[item.topic_name].push(item);
  }

  const topicNames = Object.keys(groupedByTopic);

  function getBarColor(pct) {
    if (pct < 50) return "bg-red-500";
    if (pct < 80) return "bg-amber-500";
    return "bg-green-500";
  }

  return (
    <div className="space-y-6">
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex flex-wrap justify-between items-center gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Progress Dashboard</h2>
          <p className="text-sm text-slate-600 mt-1">
            Tracks your score improvements across quiz attempts for every topic.
          </p>
        </div>
        <button
          onClick={loadProgress}
          disabled={loading}
          className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white text-sm font-medium rounded-lg disabled:opacity-50"
        >
          {loading ? "Refreshing..." : "Refresh Progress"}
        </button>
      </div>

      {error && (
        <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
          {error}
        </p>
      )}

      {loading ? (
        <p className="text-sm text-slate-500">Loading attempt history...</p>
      ) : history.length === 0 ? (
        <div className="bg-white p-6 rounded-xl border border-slate-200 text-sm text-slate-500">
          No quiz attempts recorded yet. Complete a diagnostic quiz to start tracking progress.
        </div>
      ) : (
        <>
          {/* Per-Topic Attempt-over-Attempt Visual Charts */}
          <div className="grid gap-4 md:grid-cols-2">
            {topicNames.map((topicName) => {
              const attempts = groupedByTopic[topicName];
              const firstScore = attempts[0].accuracy_pct;
              const latestScore = attempts[attempts.length - 1].accuracy_pct;
              const delta = Math.round((latestScore - firstScore) * 10) / 10;

              return (
                <div key={topicName} className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                  <div className="flex justify-between items-start gap-2">
                    <h3 className="font-bold text-slate-900">{topicName}</h3>
                    {attempts.length > 1 && (
                      <span
                        className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                          delta >= 0 ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"
                        }`}
                      >
                        {delta >= 0 ? `+${delta}%` : `${delta}%`} ({firstScore}% → {latestScore}%)
                      </span>
                    )}
                  </div>

                  <div className="mt-4 space-y-2.5">
                    {attempts.map((a) => (
                      <div key={a.attempt_id}>
                        <div className="flex justify-between text-xs text-slate-700 mb-1">
                          <span>Attempt {a.attempt_number}</span>
                          <span>
                            {a.correct_answers}/{a.total_questions} ({a.accuracy_pct}%)
                          </span>
                        </div>
                        <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full ${getBarColor(a.accuracy_pct)}`}
                            style={{ width: `${a.accuracy_pct}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Full Attempt History Table */}
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
            <h3 className="text-lg font-semibold text-slate-900 mb-3">All Quiz Attempts</h3>
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-2 pr-4">Topic</th>
                  <th className="py-2 pr-4">Attempt</th>
                  <th className="py-2 pr-4">Score</th>
                  <th className="py-2 pr-4">Accuracy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.map((item) => (
                  <tr key={item.attempt_id}>
                    <td className="py-2.5 pr-4 font-medium text-slate-800">{item.topic_name}</td>
                    <td className="py-2.5 pr-4 text-slate-600">Attempt {item.attempt_number}</td>
                    <td className="py-2.5 pr-4 text-slate-600">
                      {item.correct_answers}/{item.total_questions}
                    </td>
                    <td className="py-2.5 pr-4 font-semibold text-slate-900">
                      {item.accuracy_pct}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}