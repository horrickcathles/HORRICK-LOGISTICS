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

      <section className="mobile-dark relative flex min-h-screen flex-col overflow-hidden bg-bg lg:min-h-0 lg:items-center lg:justify-center lg:px-8 lg:py-12">
        {/* Phone & tablet: futuristic backdrop */}
        <div className="pointer-events-none absolute inset-0 lg:hidden" aria-hidden>
          <div className="grid-bg absolute inset-0 [mask-image:radial-gradient(ellipse_at_50%_22%,black_10%,transparent_70%)]" />
          <div className="absolute -top-24 left-1/2 size-[420px] -translate-x-1/2 rounded-full bg-[#4d7cff]/20 blur-3xl" />
          <div className="absolute top-[38%] -right-24 size-[260px] rounded-full bg-[#22d3ee]/10 blur-3xl" />
        </div>

        {/* Top bar */}
        <div className="relative z-10 flex items-center justify-between px-5 pt-5 lg:absolute lg:top-5 lg:right-5 lg:p-0">
          <div className="lg:hidden">
            <RoadMark />
          </div>
          <LanguagePicker value={lang} label={t.language} tone="page" />
        </div>

        {/* Phone & tablet hero */}
        <div className="relative z-10 px-5 pt-2 text-center lg:hidden">
          <GlobeMap className="float mx-auto -mb-6 w-[88%] max-w-[360px]" />
          <p className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.05] px-3 py-1 text-[11px] text-white/75 backdrop-blur">
            <span className="size-1.5 rounded-full bg-[#22d3ee] shadow-[0_0_8px_#22d3ee]" />
            {L.badge}
          </p>
          <h1 className="display mx-auto mt-4 max-w-sm text-[34px] leading-[1.05] font-semibold text-white">
            {L.headline1}{" "}
            <span className="bg-gradient-to-r from-[#7da0ff] to-[#22d3ee] bg-clip-text text-transparent">{L.headline2}</span>
          </h1>
          <p className="mx-auto mt-3 max-w-sm text-[15px] leading-relaxed text-white/60">{L.sub}</p>
        </div>

        {/* Sign-in card: glass on phones, plain on desktop */}
        <div className="relative z-10 mx-auto mt-7 w-full max-w-sm px-5 pb-6 lg:mt-0 lg:px-0 lg:pb-0">
          <div className="rounded-2xl border border-white/[0.09] bg-white/[0.04] p-5 shadow-[0_20px_60px_-20px_rgba(77,124,255,0.45)] backdrop-blur-xl lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none lg:backdrop-blur-none">
            <h2 className="display text-[24px] font-semibold text-fg lg:text-[26px]">{isSignup ? L.create : L.signIn}</h2>
            <p className="mt-1 mb-5 text-sm text-muted lg:mb-6">{isSignup ? L.createSub : L.signInSub}</p>

            <Notice error={error} message={message} />

            <form action={isSignup ? signUp : signIn} className="flex flex-col gap-4">
              {isSignup && (
                <>
                  <Field label={L.name}>
                    <Input name="full_name" required autoComplete="name" className="max-lg:py-2.5 max-lg:text-base" />
                  </Field>
                  <Field label={L.company} hint={L.companyHint}>
                    <Input name="company_name" placeholder="e.g. Mbeya Transporters Ltd" className="max-lg:py-2.5 max-lg:text-base" />
                  </Field>
                </>
              )}
              <Field label={L.email}>
                <Input name="email" type="email" required autoComplete="email" inputMode="email" className="max-lg:py-2.5 max-lg:text-base" />
              </Field>
              <Field label={L.password} hint={isSignup ? L.passwordHint : undefined}>
                <Input
                  name="password"
                  type="password"
                  required
                  minLength={isSignup ? 8 : undefined}
                  autoComplete={isSignup ? "new-password" : "current-password"}
                  className="max-lg:py-2.5 max-lg:text-base"
                />
              </Field>
              <button
                type="submit"
                className="brand-gradient mt-1 rounded-xl px-4 py-3 text-[15px] font-semibold text-white shadow-glow transition active:scale-[0.99] hover:brightness-110 lg:mt-2 lg:rounded-lg lg:py-2.5 lg:text-sm lg:font-medium"
              >
                {isSignup ? L.createBtn : L.signIn}
              </button>
            </form>

            <p className="mt-5 text-center text-sm text-muted lg:mt-6 lg:text-left">
              {isSignup ? L.haveAccount : L.newHere}{" "}
              <Link href={isSignup ? "/login" : "/login?mode=signup"} className="font-medium text-accent-fg underline-offset-4 hover:underline">
                {isSignup ? L.signIn : L.createLink}
              </Link>
            </p>
          </div>
        </div>

        {/* Phone & tablet feature highlights */}
        <ul className="relative z-10 mx-auto grid w-full max-w-sm grid-cols-3 gap-2 px-5 pb-6 lg:hidden">
          {[L.f1, L.f2, L.f3].map(([title, d]) => (
            <li key={title} className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3 text-left backdrop-blur-sm">
              <span className="mb-2 block h-0.5 w-6 rounded-full bg-gradient-to-r from-[#4d7cff] to-[#22d3ee]" />
              <p className="text-[12px] leading-tight font-semibold text-white">{title}</p>
              <p className="mt-1 text-[10.5px] leading-snug text-white/50">{d}</p>
            </li>
          ))}
        </ul>
        <p className="relative z-10 mt-auto pb-6 text-center text-[11px] tracking-wide text-white/30 lg:hidden">© {new Date().getFullYear()} Horrick Logistics</p>
      </section>
    </main>
  );
}
