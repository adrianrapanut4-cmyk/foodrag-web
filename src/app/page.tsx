"use client";

import { useState, useRef, useEffect } from "react";

const REGIONS = [
  "China", "France", "Georgia", "Greece", "India", "Indonesia",
  "Italy", "Japan", "Malaysia", "Mexico", "Middle East", "Philippines",
  "Singapore", "South Korea", "Spain", "Thailand", "Vietnam", "West Africa",
];

const TYPES = ["Appetizer", "Breakfast", "Dessert", "Main Course", "Side Dish", "Snack", "Soup"];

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
  streaming?: boolean;
}

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [seeded, setSeeded] = useState(false);
  const [selectedRegion, setSelectedRegion] = useState("");
  const [selectedType, setSelectedType] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const seedDatabase = async (force = false) => {
    setSeeding(true);
    try {
      const res = await fetch("/api/seed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ force }),
      });
      const data = await res.json();
      if (res.ok) {
        setSeeded(true);
        setMessages([
          {
            role: "assistant",
            content: force
              ? `✅ Database re-seeded with ${data.count} items! You can now ask about 55 foods from 18 world cuisines.`
              : `${data.message} You can now ask me anything about food from around the world!`,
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
      setMessages([{ role: "assistant", content: "Failed to connect to the server." }]);
    }
    setSeeding(false);
  };

  const sendMessage = async () => {
    if (!input.trim() || loading) return;

    const question = input.trim();
    setInput("");

    setMessages((prev) => [...prev, { role: "user", content: question }]);
    setLoading(true);

    // Add a placeholder streaming message
    setMessages((prev) => [
      ...prev,
      { role: "assistant", content: "", sources: [], streaming: true },
    ]);

    try {
      const body: Record<string, string> = { question };
      if (selectedRegion) body.region = selectedRegion;
      if (selectedType) body.type = selectedType;

      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      if (!res.ok || !res.body) {
        const err = await res.json().catch(() => ({ error: "Unknown error" }));
        setMessages((prev) => {
          const updated = [...prev];
          updated[updated.length - 1] = {
            role: "assistant",
            content: `Error: ${err.error}`,
          };
          return updated;
        });
        setLoading(false);
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let sources: Source[] = [];

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const parsed = JSON.parse(line);
            if (parsed.type === "sources") {
              sources = parsed.sources;
              setMessages((prev) => {
                const updated = [...prev];
                updated[updated.length - 1] = {
                  ...updated[updated.length - 1],
                  sources,
                };
                return updated;
              });
            } else if (parsed.type === "token") {
              setMessages((prev) => {
                const updated = [...prev];
                const last = updated[updated.length - 1];
                updated[updated.length - 1] = {
                  ...last,
                  content: last.content + parsed.token,
                  streaming: true,
                };
                return updated;
              });
            }
          } catch {
            // skip malformed lines
          }
        }
      }

      // Mark streaming done
      setMessages((prev) => {
        const updated = [...prev];
        updated[updated.length - 1] = {
          ...updated[updated.length - 1],
          streaming: false,
        };
        return updated;
      });
    } catch {
      setMessages((prev) => {
        const updated = [...prev];
        updated[updated.length - 1] = {
          role: "assistant",
          content: "Failed to connect to the server.",
        };
        return updated;
      });
    }
    setLoading(false);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-orange-50 to-amber-50 flex flex-col">
      {/* Header */}
      <header className="bg-white/80 backdrop-blur-sm border-b border-orange-200 px-6 py-4">
        <div className="max-w-3xl mx-auto flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-orange-800">🍽️ FoodRAG</h1>
            <p className="text-sm text-orange-600">
              AI-powered food knowledge — RAG with Upstash Vector + Groq
            </p>
          </div>
          <div className="text-xs text-gray-500 text-right">
            <div className="font-medium">Week 3 Project</div>
            <div>Adrian Kyle T. Rapanut</div>
            {(seeded || messages.length > 0) && (
              <button
                onClick={() => seedDatabase(true)}
                disabled={seeding}
                className="mt-1 text-orange-500 hover:text-orange-700 disabled:text-orange-300 underline cursor-pointer"
              >
                {seeding ? "re-seeding…" : "↺ Re-seed DB"}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Filter Bar */}
      {(seeded || messages.length > 0) && (
        <div className="bg-white/60 border-b border-orange-100 px-6 py-2">
          <div className="max-w-3xl mx-auto flex gap-3 items-center flex-wrap">
            <span className="text-xs font-semibold text-orange-700">Filter:</span>
            <select
              value={selectedRegion}
              onChange={(e) => setSelectedRegion(e.target.value)}
              className="text-xs border border-orange-200 rounded-lg px-2 py-1.5 bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-orange-400 cursor-pointer"
            >
              <option value="">All Regions</option>
              {REGIONS.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
            <select
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value)}
              className="text-xs border border-orange-200 rounded-lg px-2 py-1.5 bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-orange-400 cursor-pointer"
            >
              <option value="">All Types</option>
              {TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
            {(selectedRegion || selectedType) && (
              <button
                onClick={() => { setSelectedRegion(""); setSelectedType(""); }}
                className="text-xs text-orange-500 hover:text-orange-700 underline cursor-pointer"
              >
                Clear filters
              </button>
            )}
            {(selectedRegion || selectedType) && (
              <span className="text-xs text-orange-400 ml-auto">
                Active: {[selectedRegion, selectedType].filter(Boolean).join(" · ")}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Chat Area */}
      <main className="flex-1 max-w-3xl w-full mx-auto flex flex-col p-4 gap-4">
        {messages.length === 0 && !seeded && (
          <div className="flex-1 flex flex-col items-center justify-center gap-6 text-center">
            <div className="text-6xl">🧠</div>
            <h2 className="text-xl font-semibold text-gray-700">Welcome to FoodRAG</h2>
            <p className="text-gray-500 max-w-md">
              A Retrieval-Augmented Generation demo. Load{" "}
              <strong>55 food items</strong> from <strong>18 world cuisines</strong>{" "}
              into the vector database, then ask questions with optional region &amp; type filters.
            </p>
            <button
              onClick={() => seedDatabase(false)}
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
                  {msg.role === "assistant" && msg.streaming && msg.content === "" ? (
                    <div className="flex gap-1 py-1">
                      <span className="w-2 h-2 bg-orange-400 rounded-full animate-bounce" />
                      <span className="w-2 h-2 bg-orange-400 rounded-full animate-bounce [animation-delay:0.15s]" />
                      <span className="w-2 h-2 bg-orange-400 rounded-full animate-bounce [animation-delay:0.3s]" />
                    </div>
                  ) : (
                    <p className="whitespace-pre-wrap">
                      {msg.content}
                      {msg.streaming && (
                        <span className="inline-block w-0.5 h-4 bg-orange-500 animate-pulse ml-0.5 align-middle" />
                      )}
                    </p>
                  )}
                  {msg.sources && msg.sources.length > 0 && (
                    <div className="mt-3 pt-3 border-t border-orange-100">
                      <p className="text-xs font-semibold text-orange-600 mb-1">📚 Sources:</p>
                      {msg.sources.map((s, j) => (
                        <span
                          key={j}
                          className="inline-flex items-center gap-1 text-xs bg-orange-50 text-orange-700 rounded-full px-2 py-0.5 mr-1 mb-1"
                        >
                          {s.name}
                          <span className="text-orange-400">·</span>
                          {s.region}
                          <span className="text-orange-300">·</span>
                          {s.type}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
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
              placeholder={
                selectedRegion || selectedType
                  ? `Ask about ${[selectedRegion, selectedType].filter(Boolean).join(" / ")}…`
                  : `Ask about food… e.g. "Which dishes use chickpeas?"`
              }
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
        FoodRAG — Built with Next.js, Upstash Vector, and Groq | AI Builder Internship Week 3
      </footer>
    </div>
  );
}
