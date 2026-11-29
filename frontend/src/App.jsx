import React, { useState } from "react";
import Login from "./pages/Login.jsx";
import Upload from "./pages/Upload.jsx";
import Quiz from "./pages/Quiz.jsx";
import GapReport from "./pages/GapReport.jsx";
import RevisionPlan from "./pages/RevisionPlan.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import TopicChat from "./components/TopicChat.jsx";

export default function App() {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem("study_user");
    return saved ? JSON.parse(saved) : null;
  });

  const [activeTab, setActiveTab] = useState("upload");
  const [chatOpen, setChatOpen] = useState(false);
  const [chatTopic, setChatTopic] = useState("");

  function handleLogin(userData) {
    localStorage.setItem("study_user", JSON.stringify(userData));
    setUser(userData);
  }

  function handleLogout() {
    localStorage.removeItem("study_user");
    setUser(null);
    setChatOpen(false);
  }

  function openTopicChat(topicName = "") {
    setChatTopic(topicName);
    setChatOpen(true);
  }

  if (!user) {
    return <Login onLogin={handleLogin} />;
  }

  const tabs = [
    { id: "upload", label: "1. Upload & Topic Map" },
    { id: "quiz", label: "2. Diagnostic Quiz" },
    { id: "gap", label: "3. Gap Report" },
    { id: "plan", label: "4. Revision Plan" },
    { id: "dashboard", label: "5. Progress Dashboard" },
  ];

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Top Navbar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap justify-between items-center gap-3">
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              AI-Powered Diagnostic Study Assistant
            </h1>
            <p className="text-xs text-slate-500">Logged in as {user.name} ({user.email})</p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => openTopicChat("")}
              className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg"
            >
              Explain Topic Chat
            </button>
            <button
              onClick={handleLogout}
              className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg"
            >
              Logout
            </button>
          </div>
        </div>

        {/* Navigation Tabs following the Core Loop */}
        <div className="max-w-6xl mx-auto px-4 flex gap-2 overflow-x-auto pb-2">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-1.5 rounded-lg text-sm font-medium whitespace-nowrap ${
                activeTab === tab.id
                  ? "bg-blue-600 text-white"
                  : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </header>

      {/* Active Page Content */}
      <main className="max-w-6xl mx-auto px-4 py-6">
        {activeTab === "upload" && <Upload user={user} />}
        {activeTab === "quiz" && <Quiz user={user} onOpenChat={openTopicChat} />}
        {activeTab === "gap" && <GapReport user={user} onOpenChat={openTopicChat} />}
        {activeTab === "plan" && <RevisionPlan user={user} />}
        {activeTab === "dashboard" && <Dashboard user={user} />}
      </main>

      {/* Slide-out Grounded Tutor Sidebar */}
      {chatOpen && (
        <TopicChat
          user={user}
          topicName={chatTopic}
          onClose={() => setChatOpen(false)}
        />
      )}
    </div>
  );
}