import { RoadMark } from "@/components/road-mark";

export default function SetupPage() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-16 sm:px-6">
      <RoadMark compact />
      <h1 className="display mt-10 text-3xl font-semibold">Connect your database</h1>
      <p className="mt-3 text-muted">
        The app is running, but it isn&apos;t connected to Supabase yet. Add these two settings and restart the app:
      </p>
      <pre className="mt-6 overflow-x-auto rounded-lg bg-navy p-5 text-sm text-white">
{`NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key`}
      </pre>
      <ol className="mt-6 list-decimal space-y-2 pl-5 text-sm">
        <li>In Supabase, open Project Settings, then API, and copy the Project URL and the anon public key.</li>
        <li>On Vercel, paste them under Project Settings, then Environment Variables, and redeploy.</li>
        <li>On your own computer, put them in a file called <code>.env.local</code> instead.</li>
      </ol>
    </main>
  );
}
