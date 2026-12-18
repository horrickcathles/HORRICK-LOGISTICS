import Link from "next/link";
import { signIn, signUp } from "@/app/auth/actions";
import { Field, Input, Notice } from "@/components/ui";
import { CorridorMap } from "@/components/corridor-map";
import { RoadMark } from "@/components/road-mark";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string; error?: string; message?: string }>;
}) {
  const { mode, error, message } = await searchParams;
  const isSignup = mode === "signup";

  return (
    <main className="grid min-h-screen bg-bg lg:grid-cols-[1.25fr_1fr]">
      <section className="rail relative hidden overflow-hidden p-12 text-white lg:flex lg:flex-col">
        <div className="grid-bg pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_60%_45%,black_20%,transparent_75%)]" aria-hidden />
        <div className="relative">
          <RoadMark size="lg" />
        </div>

        <CorridorMap className="pointer-events-none absolute top-10 right-6 w-[58%] max-w-[520px] opacity-95" />

        <div className="relative mt-auto max-w-lg pt-10">
          <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs text-white/70">
            <span className="size-1.5 rounded-full bg-[#22d3ee] shadow-[0_0_8px_#22d3ee]" />
            The operating system for East African trucking
          </p>
          <h1 className="display text-[44px] leading-[1.05] font-semibold">
            Every truck, every trip,{" "}
            <span className="bg-gradient-to-r from-[#7da0ff] to-[#22d3ee] bg-clip-text text-transparent">every shilling.</span>
          </h1>
          <p className="mt-5 max-w-md text-base text-white/60">
            Run your fleet from Dar es Salaam to Tunduma and beyond. See what each truck earns, what it costs, and where your money goes.
          </p>
        </div>

        <ul className="relative mt-10 grid max-w-xl grid-cols-3 gap-3 text-sm">
          {[
            ["Profit per truck", "Revenue minus every linked cost"],
            ["Live fleet status", "On trip, available, in the workshop"],
            ["Private by design", "Each company sees only its own data"],
          ].map(([t, d]) => (
            <li key={t} className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3.5 backdrop-blur-sm">
              <p className="font-medium text-white">{t}</p>
              <p className="mt-0.5 text-xs text-white/50">{d}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex items-center justify-center px-4 py-12 sm:px-8">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <RoadMark compact />
          </div>
          <h2 className="display text-[26px] font-semibold text-fg">{isSignup ? "Create your company account" : "Sign in"}</h2>
          <p className="mt-1 mb-6 text-sm text-muted">
            {isSignup ? "Your fleet data stays private to your company." : "Welcome back. Pick up where your fleet left off."}
          </p>

          <Notice error={error} message={message} />

          <form action={isSignup ? signUp : signIn} className="flex flex-col gap-4">
            {isSignup && (
              <>
                <Field label="Your name">
                  <Input name="full_name" required autoComplete="name" />
                </Field>
                <Field label="Company name" hint="Invited by your company? Leave this empty: you'll join them automatically.">
                  <Input name="company_name" placeholder="e.g. Mbeya Transporters Ltd" />
                </Field>
              </>
            )}
            <Field label="Email">
              <Input name="email" type="email" required autoComplete="email" />
            </Field>
            <Field label="Password" hint={isSignup ? "At least 8 characters." : undefined}>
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
              {isSignup ? "Create account" : "Sign in"}
            </button>
          </form>

          <p className="mt-6 text-sm text-muted">
            {isSignup ? "Already have an account? " : "New to Horrick Logistics? "}
            <Link href={isSignup ? "/login" : "/login?mode=signup"} className="font-medium text-accent-fg underline-offset-4 hover:underline">
              {isSignup ? "Sign in" : "Create an account"}
            </Link>
          </p>
        </div>
      </section>
    </main>
  );
}
