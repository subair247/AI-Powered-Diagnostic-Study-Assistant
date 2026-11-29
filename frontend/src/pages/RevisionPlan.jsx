import React, { useEffect, useState } from "react";

const API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

export default function RevisionPlan({ user }) {
  const [daysAvailable, setDaysAvailable] = useState(5);
  const [hoursPerDay, setHoursPerDay] = useState(2);
  const [plan, setPlan] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadSavedPlan() {
      try {
        const res = await fetch(`${API_URL}/api/revision-plan/${user.user_id}`);
        if (res.ok) {
          const data = await res.json();
          if (data && data.plan) {
            setDaysAvailable(data.days_available);
            setHoursPerDay(data.hours_per_day);
            setPlan(data.plan);
          }
        }
      } catch (err) {
      }
    }
    loadSavedPlan();
  }, [user.user_id]);

  async function handleGeneratePlan(e) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await fetch(`${API_URL}/api/revision-plan`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: user.user_id,
          days_available: Number(daysAvailable),
          hours_per_day: Number(hoursPerDay),
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.detail || "Could not generate revision plan.");
      } else {
        setPlan(data);
      }
    } catch (err) {
      setError("Failed to connect to backend.");
    }

    setLoading(false);
  }

  function getPriorityBadge(priority) {
    if (priority === "High") return "bg-red-100 text-red-800";
    if (priority === "Medium") return "bg-amber-100 text-amber-800";
    return "bg-green-100 text-green-800";
  }

  return (
    <div className="space-y-6">
      {/* Time Budget Input Form */}
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
        <h2 className="text-xl font-bold text-slate-900">Adaptive Revision Plan</h2>
        <p className="text-sm text-slate-600 mt-1">
          Prioritizes weak, high-weightage topics first. Re-generate after retaking quizzes to shrink or remove mastered topics.
        </p>

        <form onSubmit={handleGeneratePlan} className="mt-4 flex flex-wrap gap-4 items-end">
          <div>
            <label className="block text-sm font-medium text-slate-700">Days Left</label>
            <input
              type="number"
              min="1"
              max="60"
              value={daysAvailable}
              onChange={(e) => setDaysAvailable(e.target.value)}
              required
              className="mt-1 w-32 px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">Hours per Day</label>
            <input
              type="number"
              min="0.5"
              max="16"
              step="0.5"
              value={hoursPerDay}
              onChange={(e) => setHoursPerDay(e.target.value)}
              required
              className="mt-1 w-36 px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg disabled:opacity-50"
          >
            {loading ? "Building Schedule..." : "Generate / Update Plan"}
          </button>
        </form>

        {error && (
          <p className="mt-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
            {error}
          </p>
        )}
      </div>

      {/* Day-by-Day Schedule */}
      {plan && (
        <div className="space-y-4">
          <div className="bg-blue-50 border border-blue-200 p-4 rounded-xl text-sm text-blue-900">
            <strong>Strategy Summary:</strong> {plan.summary}
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {plan.schedule.map((dayItem) => (
              <div key={dayItem.day} className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                <h3 className="text-lg font-bold text-slate-900">Day {dayItem.day}</h3>

                <div className="mt-3 space-y-3">
                  {dayItem.tasks.map((task, idx) => (
                    <div key={idx} className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                      <div className="flex justify-between items-center gap-2">
                        <span className="font-semibold text-slate-900 text-sm">{task.topic}</span>
                        <div className="flex items-center gap-2">
                          <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${getPriorityBadge(task.priority)}`}>
                            {task.priority}
                          </span>
                          <span className="text-xs font-medium text-slate-600">
                            {task.hours} hr(s)
                          </span>
                        </div>
                      </div>
                      <p className="text-xs text-slate-700 mt-1">
                        <strong>Focus:</strong> {task.focus_area}
                      </p>
                      <p className="text-xs text-slate-600 mt-1">{task.reason}</p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}