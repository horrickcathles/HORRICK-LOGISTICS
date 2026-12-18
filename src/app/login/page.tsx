import Link from "next/link";
import { signIn, signUp } from "@/app/auth/actions";
import { Field, Input, Notice } from "@/components/ui";
import { GlobeMap } from "@/components/globe-map";
import { LanguagePicker } from "@/components/language-picker";
import { getDict } from "@/lib/i18n-server";
import { RoadMark } from "@/components/road-mark";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string; error?: string; message?: string }>;
}) {
  const { mode, error, message } = await searchParams;
  const isSignup = mode === "signup";
  const { lang, t } = await getDict();
  const L = t.login;

  return (
    <main className="grid min-h-screen bg-bg lg:grid-cols-[1.25fr_1fr]">
      <section className="rail relative hidden overflow-hidden p-12 text-white lg:flex lg:flex-col">
        <div className="grid-bg pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_60%_45%,black_20%,transparent_75%)]" aria-hidden />
        <div className="relative">
          <RoadMark size="lg" />
        </div>

        <GlobeMap className="pointer-events-none absolute top-8 right-4 w-[54%] max-w-[480px]" />

        <div className="relative mt-auto max-w-lg pt-10">
          <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs text-white/70">
            <span className="size-1.5 rounded-full bg-[#22d3ee] shadow-[0_0_8px_#22d3ee]" />
            {L.badge}
          </p>
          <h1 className="display text-[44px] leading-[1.05] font-semibold">
            {L.headline1}{" "}
            <span className="bg-gradient-to-r from-[#7da0ff] to-[#22d3ee] bg-clip-text text-transparent">{L.headline2}</span>
          </h1>
          <p className="mt-5 max-w-md text-base text-white/60">
            {L.sub}
          </p>
        </div>

        <ul className="relative mt-10 grid max-w-xl grid-cols-3 gap-3 text-sm">
          {[L.f1, L.f2, L.f3].map(([title, d]) => (
            <li key={title} className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3.5 backdrop-blur-sm">
              <p className="font-medium text-white">{title}</p>
              <p className="mt-0.5 text-xs text-white/50">{d}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="relative flex items-center justify-center px-4 py-12 sm:px-8">
        <div className="absolute top-5 right-5">
          <LanguagePicker value={lang} label={t.language} tone="page" />
        </div>
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <RoadMark compact />
          </div>
          <h2 className="display text-[26px] font-semibold text-fg">{isSignup ? L.create : L.signIn}</h2>
          <p className="mt-1 mb-6 text-sm text-muted">
            {isSignup ? L.createSub : L.signInSub}
          </p>

          <Notice error={error} message={message} />

          <form action={isSignup ? signUp : signIn} className="flex flex-col gap-4">
            {isSignup && (
              <>
                <Field label={L.name}>
                  <Input name="full_name" required autoComplete="name" />
                </Field>
                <Field label={L.company} hint={L.companyHint}>
                  <Input name="company_name" placeholder="e.g. Mbeya Transporters Ltd" />
                </Field>
              </>
            )}
            <Field label={L.email}>
              <Input name="email" type="email" required autoComplete="email" />
            </Field>
            <Field label={L.password} hint={isSignup ? L.passwordHint : undefined}>
              <Input
                name="password"
                type="password"
                required
                minLength={isSignup ? 8 : undefined}
                autoComplete={isSignup ? "new-password" : "current-password"}
              />
            </Field>
            <button
              type="submit"
              className="brand-gradient mt-2 rounded-lg px-4 py-2.5 text-sm font-medium text-white shadow-glow transition hover:brightness-110"
            >
              {isSignup ? L.createBtn : L.signIn}
            </button>
          </form>

          <p className="mt-6 text-sm text-muted">
            {isSignup ? L.haveAccount : L.newHere}{" "}
            <Link href={isSignup ? "/login" : "/login?mode=signup"} className="font-medium text-accent-fg underline-offset-4 hover:underline">
              {isSignup ? L.signIn : L.createLink}
            </Link>
          </p>
        </div>
      </section>
    </main>
  );
}
