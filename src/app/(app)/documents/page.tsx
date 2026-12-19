import type { Metadata } from "next";
import { DocumentsView } from "@/components/documents/documents-view";
import { Card, PageHeader } from "@/components/ui";
import { compliance, type CDriver, type CTruck, type DocRow } from "@/lib/compliance";
import { needsMigration } from "@/lib/db-errors";
import { fetchAll } from "@/lib/fetch-all";
import { todayIn } from "@/lib/period";
import { getSession } from "@/lib/session";
import { addDocument, archiveDocument } from "./actions";

export const metadata: Metadata = { title: "Documents & compliance" };

export default async function DocumentsPage({ searchParams }: { searchParams: Promise<{ error?: string; message?: string; add?: string }> }) {
  const { error, message, add } = await searchParams;
  const { supabase, company, can } = await getSession();

  const docsRes = await supabase
    .from("documents")
    .select("id, subject, truck_id, driver_id, kind, title, number, issued_on, expires_on, file_path, file_name, notes, created_at, archived_at")
    .is("archived_at", null)
    .order("created_at", { ascending: false })
    .limit(1000);

  if (needsMigration(docsRes.error)) {
    return (
      <>
        <PageHeader eyebrow="Documents & compliance" title="Papers and expiry dates" />
        <Card>
          <p className="font-medium text-fg">One database update needed</p>
          <p className="mt-1 text-sm text-muted">
            Documents need migration 004. In Supabase, open SQL Editor → New query, paste the file <code className="rounded bg-surface-2 px-1">supabase/migrations/004_documents_and_cargo.sql</code> from GitHub, and press Run. It is safe while the app is live.
          </p>
        </Card>
      </>
    );
  }

  const [trucks, drivers] = await Promise.all([
    fetchAll<CTruck>((a, b) => supabase.from("trucks").select("id, plate_number, status, archived_at, insurance_expiry, road_licence_expiry, inspection_expiry").order("plate_number").range(a, b)),
    fetchAll<CDriver>((a, b) => supabase.from("drivers").select("id, full_name, status, archived_at, license_expiry").order("full_name").range(a, b)),
  ]);
  const docs = (docsRes.data ?? []) as DocRow[];
  const c = compliance({ trucks, drivers, docs }, todayIn());

  const paths = docs.map((d) => d.file_path).filter((x): x is string => !!x);
  const { data: signed } = paths.length ? await supabase.storage.from("documents").createSignedUrls(paths, 3600) : { data: [] };
  const files = new Map((signed ?? []).filter((x) => x.signedUrl && x.path).map((x) => [x.path as string, x.signedUrl as string]));

  return (
    <DocumentsView
      c={c}
      files={files}
      editable={can("fleet")}
      companyId={company.id}
      trucks={trucks.filter((t) => !t.archived_at)}
      drivers={drivers.filter((d) => !d.archived_at)}
      action={addDocument}
      archive={archiveDocument}
      error={error}
      message={message}
      add={add}
    />
  );
}
