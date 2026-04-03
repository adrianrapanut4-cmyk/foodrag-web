"use client";

import { useState, useRef, useEffect } from "react";

interface Source {
  name: string;
  region: string;
  type: string;
  score: number;
}

interface Message {
  role: "user" | "assistant";
  content: string;
  sources?: Source[];
}

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [seeded, setSeeded] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const seedDatabase = async () => {
    setSeeding(true);
    try {
      const res = await fetch("/api/seed", { method: "POST" });
      const data = await res.json();
      if (res.ok) {
        setSeeded(true);
        setMessages([
          {
            role: "assistant",
            content: `${data.message} You can now ask me anything about food from around the world!`,
          },
        ]);
      } else {
        setMessages([
          {
            role: "assistant",
            content: `Error seeding: ${data.error}. ${data.details || ""}`,
          },
        ]);
      }
    } catch {
      setMessages([
        { role: "assistant", content: "Failed to connect to the server." },
      ]);
    }
    setSeeding(false);
  };

  const sendMessage = async () => {
    if (!input.trim() || loading) return;

    const question = input.trim();
    setInput("");
    setMessages((prev) => [...prev, { role: "user", content: question }]);
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question }),
      });
      const data = await res.json();

      if (res.ok) {
        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: data.answer, sources: data.sources },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: `Error: ${data.error}` },
        ]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: "Failed to connect to the server." },
      ]);
    }
    setLoading(false);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-orange-50 to-amber-50 flex flex-col">
      {/* Header */}
      <header className="bg-white/80 backdrop-blur-sm border-b border-orange-200 px-6 py-4">
        <div className="max-w-3xl mx-auto flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-orange-800">
              🍽️ FoodRAG
            </h1>
            <p className="text-sm text-orange-600">
              AI-powered food knowledge — RAG with Upstash Vector + Groq
            </p>
          </div>
          <div className="text-xs text-gray-500 text-right">
            <div>Week 2 Project</div>
            <div>Adrian Kyle T. Rapanut</div>
          </div>
        </div>
      </header>

      {/* Chat Area */}
      <main className="flex-1 max-w-3xl w-full mx-auto flex flex-col p-4 gap-4">
        {messages.length === 0 && !seeded && (
          <div className="flex-1 flex flex-col items-center justify-center gap-6 text-center">
            <div className="text-6xl">🧠</div>
            <h2 className="text-xl font-semibold text-gray-700">
              Welcome to FoodRAG
            </h2>
            <p className="text-gray-500 max-w-md">
              This is a Retrieval-Augmented Generation demo. Click the button
              below to load 35 food items from 12 world cuisines into the vector
              database, then start asking questions!
            </p>
            <button
              onClick={seedDatabase}
              disabled={seeding}
              className="bg-orange-600 hover:bg-orange-700 disabled:bg-orange-300 text-white px-6 py-3 rounded-lg font-medium transition-colors cursor-pointer"
            >
              {seeding ? "⏳ Seeding database..." : "🚀 Seed Food Database"}
            </button>
          </div>
        )}

        {messages.length > 0 && (
          <div className="flex-1 overflow-y-auto space-y-4">
            {messages.map((msg, i) => (
              <div
                key={i}
                className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[80%] rounded-2xl px-4 py-3 ${
                    msg.role === "user"
                      ? "bg-orange-600 text-white"
                      : "bg-white text-gray-800 border border-orange-100 shadow-sm"
                  }`}
                >
                  <p className="whitespace-pre-wrap">{msg.content}</p>
                  {msg.sources && msg.sources.length > 0 && (
                    <div className="mt-3 pt-3 border-t border-orange-100">
                      <p className="text-xs font-semibold text-orange-600 mb-1">
                        📚 Sources:
                      </p>
                      {msg.sources.map((s, j) => (
                        <span
                          key={j}
                          className="inline-block text-xs bg-orange-50 text-orange-700 rounded-full px-2 py-0.5 mr-1 mb-1"
                        >
                          {s.name} ({s.region})
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex justify-start">
                <div className="bg-white rounded-2xl px-4 py-3 border border-orange-100 shadow-sm">
                  <div className="flex gap-1">
                    <span className="w-2 h-2 bg-orange-400 rounded-full animate-bounce" />
                    <span className="w-2 h-2 bg-orange-400 rounded-full animate-bounce [animation-delay:0.15s]" />
                    <span className="w-2 h-2 bg-orange-400 rounded-full animate-bounce [animation-delay:0.3s]" />
                  </div>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
        )}

        {/* Input */}
        {(seeded || messages.length > 0) && (
          <div className="flex gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && sendMessage()}
              placeholder="Ask about food... e.g. &quot;Which dishes use chickpeas?&quot;"
              className="flex-1 border border-orange-200 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-orange-400 bg-white text-gray-800 placeholder:text-gray-400"
              disabled={loading}
            />
            <button
              onClick={sendMessage}
              disabled={loading || !input.trim()}
              className="bg-orange-600 hover:bg-orange-700 disabled:bg-orange-300 text-white px-5 py-3 rounded-xl font-medium transition-colors cursor-pointer"
            >
              Send
            </button>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="text-center text-xs text-gray-400 py-3 border-t border-orange-100">
        FoodRAG — Built with Next.js, Upstash Vector, and Groq | AI Builder
        Internship Week 2
      </footer>
    </div>
  );
}
