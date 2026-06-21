# Ask Any Website

Paste a URL and a question — it fetches the **live** page, answers from that page's content, and every citation is **verified as a verbatim substring of the page**, so hallucinated quotes are discarded. That citation-verification is the trust mechanism: anything you see quoted, you can Ctrl-F on the real page and find.

**Live demo:** https://ask-any-website-alpha.vercel.app
**Part of:** [LeumaStudio.com](https://leumastudio.com) portfolio

---

## Why this exists

"Ask a question about a web page" demos are everywhere, and most of them will happily invent a quote that isn't on the page. The interesting engineering problem isn't getting an LLM to answer — it's making the answer *checkable*. This demo treats every citation as untrusted until proven: the model is asked to quote verbatim, and then each quote is mechanically verified against the fetched page text. Quotes that don't actually appear are thrown away before they ever reach the UI.

| Concern | How it's handled | Where |
|---|---|---|
| **Fetch the live page** | Primary path is [Jina AI Reader](https://r.jina.ai) (`https://r.jina.ai/<url>`, `X-Return-Format: text`, 15s timeout) — clean text for arbitrary, even JS-rendered, pages with no API key. If it fails or returns too little, it falls back to a direct `fetch` with a crude HTML-to-text strip (12s timeout). | [`src/lib/reader.ts`](src/lib/reader.ts) |
| **Turn a page into context** | URL is normalized and protocol-checked (http/https only), then the readable text is capped at `MAX_CHARS = 14,000` so the prompt stays bounded regardless of page size. | [`src/lib/reader.ts`](src/lib/reader.ts) |
| **Cited generation** | The model answers from the page text *only*, at `temperature: 0`, in JSON (`{answer, citations[], found}`), instructed to copy citations character-for-character and set `found=false` when the page doesn't contain the answer. Output is validated with Zod. | [`src/lib/answer.ts`](src/lib/answer.ts) |
| **Citation verification** (the centerpiece) | Both the page and each quote are normalized — lowercased, every non-`[a-z0-9]` run collapsed to a single space, trimmed. A quote is kept only if its normalized word sequence is `>= 8` chars **and** a substring of the normalized page. Everything else is discarded and counted as `unverified`. | [`src/lib/answer.ts`](src/lib/answer.ts) |

The normalization is what makes verification both robust *and* honest: it ignores markdown markup and punctuation differences (so a real quote wrapped in `**bold**` still matches) while still proving the actual *words* appear on the page, in order. No fuzzy matching, no embedding similarity — a verified citation is a literal substring of what was fetched.

## Architecture

```
URL + question
  │
  ▼
normalizeUrl ─ http/https only
  │
  ▼
readPage ───────► Jina Reader (r.jina.ai)
  │                  └─ fails / too short ─► direct fetch + HTML strip
  ▼
page text (capped at 14k chars)
  │
  ▼
answerFromPage ─► LLM (temp 0, JSON: answer + verbatim quotes + found)
  │                  via OpenRouter, fast model → free fallbacks
  ▼
verify each quote  ─ normalize → is it a substring of the page?
  │                     ├─ yes → keep  (citations[])
  │                     └─ no  → drop  (unverified++)
  ▼
cited answer  (only verified quotes reach the UI)
```

Everything runs server-side in a single Next.js Route Handler ([`src/app/api/ask/route.ts`](src/app/api/ask/route.ts), `runtime = "nodejs"`); the client ([`src/app/page.tsx`](src/app/page.tsx)) just posts `{url, question}` and renders the result, labelling each quote "Verified on the page" and noting how many were discarded.

## Run locally

```bash
pnpm install
cp .env.example .env.local   # then set OPENROUTER_API_KEY
pnpm dev
```

Open http://localhost:3000. You'll need an [OpenRouter](https://openrouter.ai/keys) key; the default model chain starts at `gpt-4o-mini` and falls back through free models, so even a key with no balance works for the free tier.

## Tech

- **Next.js 16** (App Router, React 19) — single Route Handler backend, client page
- **TypeScript** throughout
- **Zod** — schema-validates the model's JSON response
- **OpenRouter** — one HTTP client, fast-model-first with automatic fallback across a model list ([`src/lib/llm.ts`](src/lib/llm.ts))
- **Jina AI Reader** — keyless live-page extraction, with a direct-fetch fallback
- **Tailwind CSS v4** — UI
