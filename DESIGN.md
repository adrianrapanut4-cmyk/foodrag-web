# FoodRAG — Design Document

**Author:** Adrian Kyle T. Rapanut  
**AI Builder Internship — Week 3**  
**Project:** Cloud-Enabled RAG System

---

## 1. Overview

FoodRAG is a cloud-hosted Retrieval-Augmented Generation (RAG) application that answers natural language questions about global cuisine. Users can optionally filter queries by region or food type before they hit the vector database, and the LLM response streams back to the browser in real time.

---

## 2. Architecture

```
Browser (Next.js Client)
       │
       │  POST /api/chat { question, region?, type? }
       ▼
Next.js API Route (Edge-compatible)
       │
       ├─► Upstash Vector (vector similarity search + metadata filter)
       │        returns top-3 matching food documents
       │
       └─► Groq Cloud LLM (llama-3.3-70b-versatile, stream: true)
                returns token stream → forwarded as ReadableStream
```

### Request / Response Flow

1. **User types a question** and optionally selects a Region and/or Type filter.  
2. **`POST /api/chat`** receives `{ question, region?, type? }`.  
3. The route builds an optional Upstash filter string (e.g. `"region = 'Japan' AND type = 'Dessert'"`).  
4. Upstash Vector performs semantic search (auto-embedding via the configured model) and returns the top-3 matches with metadata.  
5. Retrieved document text is assembled into a `context` block.  
6. A system + user prompt is sent to Groq with `stream: true`.  
7. The route opens a `ReadableStream` and:  
   - First emits a `{"type":"sources", ...}` JSON line with the source metadata.  
   - Then streams `{"type":"token", "token":"..."}` lines for each LLM token.  
8. The React client reads the stream, surfaces sources instantly, and appends tokens as they arrive (typewriter effect).

---

## 3. Component Breakdown

### `src/app/api/chat/route.ts`
- Accepts `POST` with JSON body.
- Builds Upstash metadata filter from `region` / `type` params.
- Queries Upstash Vector (`topK: 3, includeData, includeMetadata`).
- Streams Groq completion using `stream: true`.
- Returns `ReadableStream` with newline-delimited JSON events (`sources`, `token`).

### `src/app/api/seed/route.ts`
- Accepts `POST` with optional `{ force: true }`.
- If `force` is set, calls `index.reset()` to clear existing vectors before re-seeding.
- Upserts all 55 food items from `foods.json` in parallel.
- Uses Upstash's `data` field for automatic embedding (no external embedding call needed).

### `src/app/page.tsx`
- **State:** `messages`, `input`, `loading`, `seeding`, `seeded`, `selectedRegion`, `selectedType`.
- **Seed button:** calls `/api/seed` with `force: false` (skip if already seeded).
- **Re-seed button** (header, shown after first seed): calls `/api/seed` with `force: true`.
- **Filter bar:** two `<select>` dropdowns (18 regions + 7 types) shown after seeding.
- **Stream reader:** uses `res.body.getReader()` + `TextDecoder` to process newline-delimited JSON; appends tokens incrementally to the assistant message; shows a blinking cursor while streaming.

### `src/lib/vector.ts`
- Singleton `Index` client from `@upstash/vector`.
- Reads `UPSTASH_VECTOR_REST_URL` and `UPSTASH_VECTOR_REST_TOKEN` from environment.

### `src/lib/groq.ts`
- Singleton `Groq` client.
- Reads `GROQ_API_KEY` from environment.

---

## 4. Data Model

### `src/data/foods.json`
Each food item has the following shape:

```json
{
  "id": "food_0",
  "name": "Chicken Tikka Masala",
  "description": "...",
  "region": "India",
  "type": "Main Course",
  "ingredients": ["chicken", "tomato", "cream", "garam masala"]
}
```

**55 total items** across **18 regions** and **7 food types**.

| Dimension | Values |
|-----------|--------|
| Regions | China, France, Georgia, Greece, India, Indonesia, Italy, Japan, Malaysia, Mexico, Middle East, Philippines, Singapore, South Korea, Spain, Thailand, Vietnam, West Africa |
| Types | Appetizer, Breakfast, Dessert, Main Course, Side Dish, Snack, Soup |

### Upstash Vector Schema
Each vector is upserted with:
- `id` — food item ID string
- `data` — full text description (auto-embedded by Upstash)
- `metadata` — `{ name, region, type, ingredients }`

---

## 5. Key Technical Decisions

| Decision | Reason |
|----------|--------|
| Upstash Vector for storage | Serverless, HTTP-based, free tier — zero infra to manage |
| Groq for LLM | Ultra-fast inference (LPU), generous free tier, OpenAI-compatible SDK |
| Streaming response | Better perceived performance; user sees first tokens immediately |
| Newline-delimited JSON | Simple protocol that separates metadata (sources) from content (tokens) without WebSockets |
| Upstash string filter syntax | SDK requires string format: `"region = 'India' AND type = 'Dessert'"` |
| `index.reset()` for force re-seed | Cleanest way to reconcile a growing dataset with existing vectors |
| `data` field for embedding | Upstash auto-embeds via configured model; no separate embedding API call |

---

## 6. Environment Variables

| Variable | Purpose |
|----------|---------|
| `UPSTASH_VECTOR_REST_URL` | Upstash Vector database endpoint |
| `UPSTASH_VECTOR_REST_TOKEN` | Upstash Vector auth token |
| `GROQ_API_KEY` | Groq cloud LLM API key |

---

## 7. Deployment

- **Platform:** Vercel (automatic deployments on `git push` to `main`)
- **Repository:** `github.com/adrianrapanut4-cmyk/foodrag-web`
- **Environment variables:** configured in Vercel dashboard (Settings → Environment Variables)
- **Build command:** `next build` (default)
- **Runtime:** Node.js (Edge-compatible routes)

---

## 8. Week 3 Enhancements vs Week 2 Baseline

| Feature | Week 2 | Week 3 |
|---------|--------|--------|
| Dataset size | 35 foods, 12 regions | **55 foods, 18 regions** |
| LLM response | Full JSON, wait for completion | **Streaming tokens (ReadableStream)** |
| Metadata filtering | None | **Region + Type dropdowns** |
| Re-seed capability | Skip if already seeded | **Force re-seed (clears + re-upserts)** |
| Source display | Name + region | **Name + region + type for all 3 sources** |
| Design document | None | **This document** |
