import React, { useEffect, useState } from "react";

const API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

export default function Upload({ user }) {
  const [docType, setDocType] = useState("Syllabus");
  const [file, setFile] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [topics, setTopics] = useState([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [buildingMap, setBuildingMap] = useState(false);

  async function loadData() {
    try {
      const [docsRes, topicsRes] = await Promise.all([
        fetch(`${API_URL}/api/documents/${user.user_id}`),
        fetch(`${API_URL}/api/topics/${user.user_id}`),
      ]);
      if (docsRes.ok) setDocuments(await docsRes.json());
      if (topicsRes.ok) setTopics(await topicsRes.json());
    } catch (err) {
      setError("Could not load existing files or topics.");
    }
  }

  useEffect(() => {
    loadData();
  }, [user.user_id]);

  async function handleUpload(e) {
    e.preventDefault();
    if (!file) {
      setError("Please select a .pdf or .txt file first.");
      return;
    }

    setError("");
    setMessage("");
    setUploading(true);

    const formData = new FormData();
    formData.append("user_id", user.user_id);
    formData.append("doc_type", docType);
    formData.append("file", file);

    try {
      const res = await fetch(`${API_URL}/api/upload`, {
        method: "POST",
        body: formData,
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.detail || "Upload failed.");
      } else {
        setMessage(`Uploaded "${data.filename}" (${data.doc_type}) — ${data.chunk_count} chunks indexed.`);
        setFile(null);
        await loadData();
      }
    } catch (err) {
      setError("Upload failed. Make sure the backend is running.");
    }

    setUploading(false);
  }

  async function handleBuildTopicMap() {
    setError("");
    setMessage("");
    setBuildingMap(true);

    try {
      const res = await fetch(`${API_URL}/api/topics/generate/${user.user_id}`, {
        method: "POST",
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.detail || "Could not build topic map.");
      } else {
        setTopics(data);
        setMessage(`Topic map built with ${data.length} topics and exam weightage.`);
      }
    } catch (err) {
      setError("Failed to generate topic map.");
    }

    setBuildingMap(false);
  }

  return (
    <div className="space-y-6">
      {/* 1. Upload Form */}
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
        <h2 className="text-xl font-bold text-slate-900">1. Upload Study Materials</h2>
        <p className="text-sm text-slate-600 mt-1">
          Upload your Syllabus, Study Material (notes/textbook chapters), and Past Papers (.pdf or .txt).
        </p>

        <form onSubmit={handleUpload} className="mt-4 flex flex-wrap gap-4 items-end">
          <div>
            <label className="block text-sm font-medium text-slate-700">Material Category</label>
            <select
              value={docType}
              onChange={(e) => setDocType(e.target.value)}
              className="mt-1 px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="Syllabus">Syllabus</option>
              <option value="Study Material">Study Material</option>
              <option value="Past Papers">Past Papers</option>
            </select>
          </div>

          <div className="flex-1 min-w-56">
            <label className="block text-sm font-medium text-slate-700">File (.pdf or .txt)</label>
            <input
              type="file"
              accept=".pdf,.txt"
              onChange={(e) => setFile(e.target.files[0])}
              className="mt-1 w-full text-sm text-slate-700 border border-slate-300 rounded-lg p-1.5"
            />
          </div>

          <button
            type="submit"
            disabled={uploading}
            className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg disabled:opacity-50"
          >
            {uploading ? "Uploading & Indexing..." : "Upload File"}
          </button>
        </form>

        {message && (
          <p className="mt-4 text-sm text-green-700 bg-green-50 border border-green-200 rounded-lg p-3">
            {message}
          </p>
        )}
        {error && (
          <p className="mt-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
            {error}
          </p>
        )}
      </div>

      {/* 2. Uploaded Files List */}
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
        <h3 className="text-lg font-semibold text-slate-900">Uploaded Files</h3>
        {documents.length === 0 ? (
          <p className="text-sm text-slate-500 mt-2">No files uploaded yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100">
            {documents.map((doc) => (
              <li key={doc.id} className="py-2.5 flex justify-between items-center text-sm">
                <div>
                  <span className="font-medium text-slate-800">{doc.filename}</span>
                  <span className="ml-2 px-2 py-0.5 text-xs rounded-full bg-slate-100 text-slate-700">
                    {doc.doc_type}
                  </span>
                </div>
                <span className="text-slate-500">{doc.chunk_count} chunks</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* 3. Syllabus Topic Map & Exam Weightage */}
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
        <div className="flex flex-wrap justify-between items-center gap-3">
          <div>
            <h3 className="text-lg font-semibold text-slate-900">
              2. Syllabus Topic Map & Exam Weightage
            </h3>
            <p className="text-sm text-slate-600">
              Extracts topics/subtopics from your Syllabus and counts how often each appears in Past Papers.
            </p>
          </div>
          <button
            onClick={handleBuildTopicMap}
            disabled={buildingMap}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-lg disabled:opacity-50"
          >
            {buildingMap ? "Analyzing Syllabus..." : "Build Topic Map"}
          </button>
        </div>

        {topics.length === 0 ? (
          <p className="text-sm text-slate-500 mt-4">No syllabus topics extracted yet.</p>
        ) : (
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {topics.map((topic) => (
              <div key={topic.id} className="p-4 rounded-lg border border-slate-200 bg-slate-50">
                <div className="flex justify-between items-start gap-2">
                  <h4 className="font-semibold text-slate-900">{topic.name}</h4>
                  <span className="px-2.5 py-0.5 text-xs font-medium rounded-full bg-amber-100 text-amber-800">
                    Past Papers: {topic.past_paper_frequency}
                  </span>
                </div>
                <ul className="mt-2 list-disc list-inside text-sm text-slate-600 space-y-0.5">
                  {topic.subtopics.map((sub, idx) => (
                    <li key={idx}>{sub}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}