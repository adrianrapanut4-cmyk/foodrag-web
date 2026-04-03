import { NextRequest, NextResponse } from "next/server";
import index from "@/lib/vector";
import groq from "@/lib/groq";

export async function POST(request: NextRequest) {
  try {
    const { question } = await request.json();

    if (!question || typeof question !== "string" || question.trim().length === 0) {
      return NextResponse.json(
        { error: "Question is required" },
        { status: 400 }
      );
    }

    const trimmedQuestion = question.trim().slice(0, 500);

    // Step 1: Query Upstash Vector for relevant food items
    const results = await index.query({
      data: trimmedQuestion,
      topK: 3,
      includeData: true,
      includeMetadata: true,
    });

    // Step 2: Build context from retrieved documents
    const sources = results.map((r) => ({
      name: (r.metadata as { name: string })?.name ?? "Unknown",
      region: (r.metadata as { region: string })?.region ?? "Unknown",
      type: (r.metadata as { type: string })?.type ?? "Unknown",
      score: r.score,
      content: r.data ?? "",
    }));

    const context = sources.map((s) => s.content).join("\n\n---\n\n");

    // Step 3: Generate answer using Groq LLM
    const chatCompletion = await groq.chat.completions.create({
      model: "llama-3.3-70b-versatile",
      messages: [
        {
          role: "system",
          content: `You are a helpful food expert assistant. Use ONLY the following context to answer the question. If the answer is not in the context, say "I don't have information about that in my food database." Be concise but informative.`,
        },
        {
          role: "user",
          content: `Context:\n${context}\n\nQuestion: ${trimmedQuestion}`,
        },
      ],
      temperature: 0.7,
      max_tokens: 512,
    });

    const answer =
      chatCompletion.choices[0]?.message?.content ??
      "Sorry, I could not generate a response.";

    return NextResponse.json({
      answer,
      sources: sources.map(({ name, region, type, score }) => ({
        name,
        region,
        type,
        score: Math.round(score * 100) / 100,
      })),
    });
  } catch (error) {
    console.error("Chat error:", error);
    return NextResponse.json(
      { error: "Failed to process question", details: String(error) },
      { status: 500 }
    );
  }
}
