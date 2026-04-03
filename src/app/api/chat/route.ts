import { NextRequest } from "next/server";
import index from "@/lib/vector";
import groq from "@/lib/groq";

export async function POST(request: NextRequest) {
  try {
    const { question, region, type: foodType } = await request.json();

    if (!question || typeof question !== "string" || question.trim().length === 0) {
      return new Response(JSON.stringify({ error: "Question is required" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    const trimmedQuestion = question.trim().slice(0, 500);

    // Build optional metadata filter string (Upstash Vector filter syntax)
    let filter: string | undefined;
    if (region && foodType) {
      filter = `region = '${region}' AND type = '${foodType}'`;
    } else if (region) {
      filter = `region = '${region}'`;
    } else if (foodType) {
      filter = `type = '${foodType}'`;
    }

    // Step 1: Query Upstash Vector for relevant food items
    const results = await index.query({
      data: trimmedQuestion,
      topK: 3,
      includeData: true,
      includeMetadata: true,
      ...(filter ? { filter } : {}),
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

    // Step 3: Stream response using Groq LLM
    const stream = await groq.chat.completions.create({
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
      stream: true,
    });

    // Return a streaming response
    const encoder = new TextEncoder();
    const readable = new ReadableStream({
      async start(controller) {
        // First, send sources as a JSON prefix line
        const sourcesPayload = JSON.stringify({
          type: "sources",
          sources: sources.map(({ name, region, type, score }) => ({
            name,
            region,
            type,
            score: Math.round(score * 100) / 100,
          })),
        });
        controller.enqueue(encoder.encode(sourcesPayload + "\n"));

        // Then stream tokens
        for await (const chunk of stream) {
          const token = chunk.choices[0]?.delta?.content ?? "";
          if (token) {
            controller.enqueue(
              encoder.encode(JSON.stringify({ type: "token", token }) + "\n")
            );
          }
        }
        controller.close();
      },
    });

    return new Response(readable, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Transfer-Encoding": "chunked",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (error) {
    console.error("Chat error:", error);
    return new Response(JSON.stringify({ error: "Failed to process question", details: String(error) }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}
