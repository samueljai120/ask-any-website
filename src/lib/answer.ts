import { z } from "zod";
import { chat } from "./llm";
import type { PageText } from "./reader";

/**
 * Answer a question from page text, WITH verifiable citations.
 *
 * The trust mechanism: we ask the model to quote verbatim, then we keep only the
 * quotes that are actually substrings of the fetched page. A visitor can Ctrl-F
 * any citation on the real page and find it. Hallucinated quotes are dropped, so
 * what's shown is grounded by construction — that's what makes the demo provable.
 */

const schema = z.object({
  answer: z.string(),
  citations: z.array(z.string()).default([]),
  found: z.boolean().default(true),
});

export type Answer = {
  answer: string;
  citations: string[]; // verified — each really appears on the page
  unverified: number; // how many model quotes we discarded as not-found
  found: boolean;
  model: string;
};

// Match on words only: lowercase, drop markdown/punctuation, collapse spaces.
// A quote "verifies" if its word sequence appears on the page — robust to
// markdown markup while still proving the words are really there.
const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export async function answerFromPage(page: PageText, question: string): Promise<Answer> {
  const result = await chat(
    [
      {
        role: "system",
        content:
          "You answer a question using ONLY the provided page text. Each citation MUST be an " +
          "EXACT span copied character-for-character from the page text — do NOT paraphrase, " +
          "summarize, or add words like 'stands for'. Copy a real sentence or phrase from the " +
          "page that supports your answer. If the page doesn't contain the answer, say so and " +
          'set found=false. Respond as JSON: {"answer": string, "citations": [exact quotes ' +
          'copied from the page], "found": boolean}. Keep each citation under 240 characters.',
      },
      {
        role: "user",
        content: `PAGE: ${page.title}\n\n${page.text}\n\n---\nQUESTION: ${question}`,
      },
    ],
    { temperature: 0, json: true },
  );

  let parsed: z.infer<typeof schema>;
  try {
    parsed = schema.parse(JSON.parse(result.content));
  } catch {
    return {
      answer: result.content.trim(),
      citations: [],
      unverified: 0,
      found: true,
      model: result.model,
    };
  }

  // Keep only citations that truly appear on the page.
  const haystack = norm(page.text);
  const verified: string[] = [];
  let unverified = 0;
  for (const q of parsed.citations) {
    const needle = norm(q);
    if (needle.length >= 8 && haystack.includes(needle)) verified.push(q.trim());
    else unverified++;
  }

  return {
    answer: parsed.answer,
    citations: verified,
    unverified,
    found: parsed.found,
    model: result.model,
  };
}
