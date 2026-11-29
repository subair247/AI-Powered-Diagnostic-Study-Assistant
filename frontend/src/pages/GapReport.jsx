import React, { useEffect, useState } from "react";

const API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

export default function GapReport({ user, onOpenChat }) {
  const [report, setReport] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadGapReport() {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`${API_URL}/api/gap-report/${user.user_id}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.detail || "Could not load gap report.");
      } else {
        setReport(data);
      }
    } catch (err) {
      setError("Failed to connect to backend.");
    }
    setLoading(false);
  }

  useEffect(() => {
    loadGapReport();
  }, [user.user_id]);

  // Count how many topics fall into each tier
  const weakCount = report.filter((item) => item.status === "Weak").length;
  const mediumCount = report.filter((item) => item.status === "Medium").length;
  const strongCount = report.filter((item) => item.status === "Strong").length;

  function getCardStyles(status) {
    if (status === "Weak") {
      return {
        border: "border-red-300 bg-red-50",
        badge: "bg-red-600 text-white",
        bar: "bg-red-500",
      };
    }
    if (status === "Medium") {
      return {
        border: "border-amber-300 bg-amber-50",
        badge: "bg-amber-500 text-white",
        bar: "bg-amber-500",
      };
    }
    return {
      border: "border-green-300 bg-green-50",
      badge: "bg-green-600 text-white",
      bar: "bg-green-500",
    };
  }

  return (
    <div className="space-y-6">
      {/* Header & Summary Counts */}
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
        <div className="flex flex-wrap justify-between items-center gap-3">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Diagnostic Gap Report</h2>
            <p className="text-sm text-slate-600 mt-1">
              Topics are sorted by urgency (Weak and high-weightage topics appear first).
            </p>
          </div>
          <button
            onClick={loadGapReport}
            disabled={loading}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white text-sm font-medium rounded-lg disabled:opacity-50"
          >
            {loading ? "Refreshing..." : "Refresh Diagnosis"}
          </button>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-4">
          <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-center">
            <p className="text-xs font-semibold uppercase text-red-700">Weak (&lt; 50%)</p>
            <p className="text-2xl font-bold text-red-800 mt-1">{weakCount}</p>
          </div>
          <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 text-center">
            <p className="text-xs font-semibold uppercase text-amber-700">Medium (50% - 79%)</p>
            <p className="text-2xl font-bold text-amber-800 mt-1">{mediumCount}</p>
          </div>
          <div className="p-4 rounded-lg bg-green-50 border border-green-200 text-center">
            <p className="text-xs font-semibold uppercase text-green-700">Strong (80%+)</p>
            <p className="text-2xl font-bold text-green-800 mt-1">{strongCount}</p>
          </div>
        </div>

        {error && (
          <p className="mt-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
            {error}
          </p>
        )}
      </div>

      {/* Topic Diagnosis Cards */}
      {loading ? (
        <p className="text-sm text-slate-500">Computing topic-level diagnosis...</p>
      ) : report.length === 0 ? (
        <p className="text-sm text-slate-500">
          No syllabus topics found yet. Upload a syllabus and take a quiz to see your Gap Report.
        </p>
      ) : (
        <div className="space-y-4">
          {report.map((item) => {
            const styles = getCardStyles(item.status);
            return (
              <div key={item.topic_id} className={`p-5 rounded-xl border ${styles.border} shadow-sm`}>
                <div className="flex flex-wrap justify-between items-start gap-3">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${styles.badge}`}>
                        {item.status}
                      </span>
                      <h3 className="text-lg font-bold text-slate-900">{item.topic_name}</h3>
                    </div>
                    <p className="text-xs text-slate-600 mt-1">
                      Attempts: {item.attempts_count} • Past Paper Frequency: {item.past_paper_frequency} • Priority Score: {item.priority_score}
                    </p>
                  </div>

                  <button
                    onClick={() => onOpenChat(item.topic_name)}
                    className="px-3.5 py-1.5 bg-white hover:bg-slate-100 text-slate-800 text-xs font-semibold rounded-lg border border-slate-300"
                  >
                    Explain This Topic
                  </button>
                </div>

                {/* Accuracy Progress Bar */}
                <div className="mt-3">
                  <div className="flex justify-between text-xs font-medium text-slate-700 mb-1">
                    <span>Accuracy</span>
                    <span>{item.accuracy_pct}%</span>
                  </div>
                  <div className="w-full h-2.5 bg-white rounded-full overflow-hidden border border-slate-200">
                    <div
                      className={`h-full ${styles.bar}`}
                      style={{ width: `${item.accuracy_pct}%` }}
                    />
                  </div>
                </div>

                {/* Data-Backed Diagnostic Reason */}
                <p className="mt-3 text-sm text-slate-800 bg-white p-3 rounded-lg border border-slate-200">
                  <strong>Diagnosis:</strong> {item.diagnostic_reason}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}