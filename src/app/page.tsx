"use client";

import { useState } from "react";

type Result = {
  url: string;
  title: string;
  via: "reader" | "direct";
  chars: number;
  answer: string;
  citations: string[];
  unverified: number;
  found: boolean;
  model: string;
};

const SAMPLES: { url: string; q: string }[] = [
  { url: "https://en.wikipedia.org/wiki/PostgreSQL", q: "What year was PostgreSQL first released?" },
  { url: "https://news.ycombinator.com", q: "What's the top story right now?" },
];

export default function Home() {
  const [url, setUrl] = useState("");
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(u = url, q = question) {
    if (!u.trim() || !q.trim() || loading) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: u, question: q }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error ?? "Something went wrong.");
      else setResult(data);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col gap-8 px-6 py-16">
      <header className="space-y-2">
        <p className="text-xs font-medium uppercase tracking-[0.2em] text-neutral-500">
          LeumaStudio · AI Engineering demo
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">Ask Any Website</h1>
        <p className="text-neutral-400">
          Paste any URL and a question. It reads the live page, answers — and backs every answer
          with <span className="text-emerald-300">verbatim quotes you can verify</span> on the
          page yourself.
        </p>
        <p className="pt-1 text-xs text-neutral-500">
          <span className="font-medium uppercase tracking-widest text-emerald-400">
            Demonstrates
          </span>{" "}
          Live retrieval (RAG) · citation grounding · source verification
        </p>
      </header>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          run();
        }}
        className="space-y-3"
      >
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://example.com/article"
          className="w-full rounded-lg border border-neutral-700 bg-neutral-900 px-4 py-3 text-sm outline-none focus:border-neutral-400"
        />
        <div className="flex gap-2">
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask something about that page…"
            className="flex-1 rounded-lg border border-neutral-700 bg-neutral-900 px-4 py-3 text-sm outline-none focus:border-neutral-400"
          />
          <button
            type="submit"
            disabled={loading}
            className="rounded-lg bg-white px-5 py-3 text-sm font-medium text-black transition hover:bg-neutral-200 disabled:opacity-50"
          >
            {loading ? "Reading…" : "Ask"}
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {SAMPLES.map((s) => (
            <button
              key={s.url + s.q}
              type="button"
              onClick={() => {
                setUrl(s.url);
                setQuestion(s.q);
                run(s.url, s.q);
              }}
              className="rounded-full border border-neutral-700 px-3 py-1 text-xs text-neutral-400 transition hover:border-neutral-500 hover:text-neutral-200"
            >
              {new URL(s.url).hostname.replace("www.", "")} · {s.q}
            </button>
          ))}
        </div>
      </form>

      {error && (
        <div className="rounded-lg border border-red-900 bg-red-950/40 p-4 text-sm text-red-300">
          {error}
        </div>
      )}

      {result && (
        <section className="space-y-5">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <a
              href={result.url}
              target="_blank"
              rel="noreferrer"
              className="rounded-full border border-neutral-700 px-2 py-1 text-neutral-300 hover:border-neutral-500"
            >
              ↗ {result.title.slice(0, 60)}
            </a>
            <span className="rounded-full bg-emerald-900/40 px-2 py-1 text-emerald-300">
              {result.model}
            </span>
            <span className="text-neutral-600">
              read {result.chars.toLocaleString()} chars via {result.via}
            </span>
          </div>

          <p className="text-lg leading-relaxed">{result.answer}</p>

          {result.citations.length > 0 ? (
            <div className="space-y-2">
              <p className="text-xs font-medium uppercase tracking-widest text-emerald-400">
                Verified on the page — {result.citations.length} quote
                {result.citations.length > 1 ? "s" : ""}
              </p>
              {result.citations.map((c, i) => (
                <blockquote
                  key={i}
                  className="rounded-lg border border-neutral-800 bg-neutral-900/50 p-3 text-sm text-neutral-300"
                >
                  &ldquo;{c}&rdquo;
                </blockquote>
              ))}
              <p className="text-xs text-neutral-600">
                Each quote is a verbatim substring of the live page — open it and Ctrl-F to check.
                {result.unverified > 0 &&
                  ` (${result.unverified} unverifiable quote${
                    result.unverified > 1 ? "s" : ""
                  } discarded.)`}
              </p>
            </div>
          ) : (
            <p className="text-sm text-neutral-500">
              {result.found
                ? "No verbatim citations were returned for this answer."
                : "The page didn't seem to contain the answer."}
            </p>
          )}
        </section>
      )}
    </main>
  );
}
