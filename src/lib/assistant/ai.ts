import "server-only";
import Anthropic from "@anthropic-ai/sdk";

/** The Anthropic client, only if the server has a key (Vercel env var ANTHROPIC_API_KEY). Never sent to browsers. */
export function anthropic(): Anthropic | null {
  const key = process.env.ANTHROPIC_API_KEY;
  return key ? new Anthropic({ apiKey: key }) : null;
}

/** Main model for Horrick AI conversations, and a small fast one for summaries. Both overridable in Vercel. */
export const MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";
export const FAST_MODEL = process.env.ANTHROPIC_FAST_MODEL || "claude-haiku-5-5";

export const NO_KEY_MESSAGE =
  "Horrick AI isn't switched on yet: the owner needs to add an Anthropic API key (ANTHROPIC_API_KEY) in Vercel → Settings → Environment Variables, then redeploy.";
