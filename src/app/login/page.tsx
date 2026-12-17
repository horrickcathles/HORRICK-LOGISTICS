import Link from "next/link";
import { signIn, signUp } from "@/app/auth/actions";
import { Field, Input, Notice } from "@/components/ui";
import { RoadMark } from "@/components/road-mark";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string; error?: string; message?: string }>;
}) {
  const { mode, error, message } = await searchParams;
  const isSignup = mode === "signup";

  return (
    <main className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <section className="relative hidden overflow-hidden bg-ink p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <RoadMark />
        <div className="relative max-w-md">
          <h1 className="display text-5xl leading-[1.05] font-bold">
            Every truck, every trip, every shilling.
          </h1>
          <p className="mt-5 text-lg text-white/70">
            Track your fleet from Dar es Salaam to Tunduma and beyond. See what each truck earns, what it costs, and where your money goes.
          </p>
        </div>
        <div className="relative mt-10 flex h-24 items-center" aria-hidden>
          <div className="h-1 flex-1 bg-[repeating-linear-gradient(90deg,var(--color-signal)_0_28px,transparent_28px_48px)]" />
        </div>
      </section>

      <section className="flex items-center justify-center px-4 py-12 sm:px-8">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <RoadMark compact />
          </div>
          <h2 className="display text-2xl font-bold">{isSignup ? "Create your company account" : "Sign in"}</h2>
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
                <Field label="Company name">
                  <Input name="company_name" required placeholder="e.g. Mbeya Transporters Ltd" />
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
              className="mt-2 rounded-md bg-ink px-4 py-3 text-sm font-semibold text-white hover:bg-ink-2"
            >
              {isSignup ? "Create account" : "Sign in"}
            </button>
          </form>

          <p className="mt-6 text-sm text-muted">
            {isSignup ? "Already have an account? " : "New to Horrick Logistics? "}
            <Link href={isSignup ? "/login" : "/login?mode=signup"} className="font-semibold text-ink underline underline-offset-4">
              {isSignup ? "Sign in" : "Create an account"}
            </Link>
          </p>
        </div>
      </section>
    </main>
  );
}
