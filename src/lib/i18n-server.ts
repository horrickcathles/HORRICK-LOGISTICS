import "server-only";
import { cookies, headers } from "next/headers";
import { DEFAULT_LANG, DICTS, isLang, type Lang } from "./i18n";

/** The person's chosen language: their saved choice, else their browser's language if we support it, else English. */
export async function getLang(): Promise<Lang> {
  const saved = (await cookies()).get("lang")?.value;
  if (isLang(saved)) return saved;
  const accept = (await headers()).get("accept-language") ?? "";
  const first = accept.split(",")[0]?.slice(0, 2).toLowerCase();
  return isLang(first) ? first : DEFAULT_LANG;
}

export async function getDict() {
  const lang = await getLang();
  return { lang, t: DICTS[lang] };
}
