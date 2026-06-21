import { NextRequest, NextResponse } from "next/server";
import { normalizeUrl, readPage } from "@/lib/reader";
import { answerFromPage } from "@/lib/answer";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  let url: string | null;
  let question: string;
  try {
    const body = await req.json();
    url = normalizeUrl(String(body?.url ?? ""));
    question = String(body?.question ?? "").trim();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  if (!url) return NextResponse.json({ error: "Enter a valid URL." }, { status: 400 });
  if (!question) return NextResponse.json({ error: "Enter a question." }, { status: 400 });
  if (question.length > 400)
    return NextResponse.json({ error: "Question too long." }, { status: 400 });

  try {
    const page = await readPage(url);
    const answer = await answerFromPage(page, question);
    return NextResponse.json({
      url,
      title: page.title,
      via: page.via,
      chars: page.text.length,
      ...answer,
    });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
