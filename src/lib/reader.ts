/**
 * Fetch readable text for any URL.
 *
 * Primary: Jina AI Reader (https://r.jina.ai/<url>) — returns clean markdown for
 * arbitrary pages, including JS-rendered ones, no API key. Fallback: a direct
 * fetch with a crude HTML-to-text strip. Either way we cap the size so the
 * prompt stays bounded.
 */

export const MAX_CHARS = 14_000;

export type PageText = { title: string; text: string; via: "reader" | "direct" };

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeUrl(input: string): string | null {
  let u = input.trim();
  if (!u) return null;
  if (!/^https?:\/\//i.test(u)) u = "https://" + u;
  try {
    const parsed = new URL(u);
    if (!["http:", "https:"].includes(parsed.protocol)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

async function withTimeout(url: string, ms: number, headers?: Record<string, string>) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { signal: ctrl.signal, headers });
  } finally {
    clearTimeout(timer);
  }
}

export async function readPage(url: string): Promise<PageText> {
  // Primary: Jina Reader.
  try {
    const res = await withTimeout(`https://r.jina.ai/${url}`, 15_000, {
      "X-Return-Format": "text",
    });
    if (res.ok) {
      const raw = (await res.text()).trim();
      if (raw.length > 80) {
        const titleMatch = raw.match(/^Title:\s*(.+)$/m);
        return {
          title: titleMatch?.[1]?.trim() || url,
          text: raw.slice(0, MAX_CHARS),
          via: "reader",
        };
      }
    }
  } catch {
    // fall through to direct fetch
  }

  // Fallback: direct fetch + strip.
  const res = await withTimeout(url, 12_000, {
    "User-Agent": "Mozilla/5.0 (compatible; AskAnyWebsite/1.0)",
  });
  if (!res.ok) throw new Error(`Could not fetch the page (HTTP ${res.status}).`);
  const html = await res.text();
  const title = html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1]?.trim() || url;
  const text = stripHtml(html).slice(0, MAX_CHARS);
  if (text.length < 40) throw new Error("That page had no readable text.");
  return { title, text, via: "direct" };
}
