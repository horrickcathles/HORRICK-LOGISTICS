import { NextResponse } from "next/server";
import { NO_KEY_MESSAGE } from "@/lib/assistant/ai";
import { explainTopic } from "@/lib/intel/ai";
import { getSession } from "@/lib/session";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(req: Request) {
  await getSession(); // signed-in users only
  const body = (await req.json().catch(() => null)) as { topic?: string; level?: string; lang?: string } | null;
  const topic = typeof body?.topic === "string" ? body.topic.trim() : "";
  if (topic.length < 3) return NextResponse.json({ text: "Type a word or question first." }, { status: 400 });
  if (!process.env.ANTHROPIC_API_KEY) return NextResponse.json({ setup: true, text: NO_KEY_MESSAGE }, { status: 503 });
  try {
    const text = await explainTopic(topic, body?.level ?? "Beginner", body?.lang ?? "en");
    return NextResponse.json({ text: text ?? "No explanation came back. Please try again." });
  } catch (e) {
    console.error("explain failed", e);
    return NextResponse.json({ text: "Horrick AI couldn't answer just now. Please try again." }, { status: 502 });
  }
}
