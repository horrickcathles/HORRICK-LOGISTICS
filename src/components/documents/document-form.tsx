"use client";

import { FileUp, Loader2 } from "lucide-react";
import { useRef, useState } from "react";
import { buttonStyles } from "@/components/ui";
import { DOC_LABELS, KINDS_FOR } from "@/lib/compliance";

type Subject = keyof typeof KINDS_FOR;
const MAX = 15 * 1024 * 1024;
const TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
const field = "w-full rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm text-fg focus:border-accent focus:outline-none";

/**
 * Add a document: the file goes straight from the browser into the company's
 * private folder, then the details are saved by the server action.
 */
export function DocumentForm({
  action,
  companyId,
  trucks,
  drivers,
  initial,
}: {
  action: (fd: FormData) => Promise<void>;
  companyId: string;
  trucks: { id: string; plate_number: string }[];
  drivers: { id: string; full_name: string }[];
  initial?: { subject?: Subject; truck_id?: string; driver_id?: string; kind?: string };
}) {
  const [subject, setSubject] = useState<Subject>(initial?.subject ?? "truck");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const ref = useRef<HTMLFormElement>(null);

  async function submit(fd: FormData) {
    setErr(null);
    if (file) {
      if (file.size > MAX) return setErr("The file is larger than 15 MB.");
      if (!TYPES.includes(file.type)) return setErr("Use a PDF or a photo (JPG, PNG or WebP).");
      setBusy(true);
      try {
        const safe = file.name.replace(/[^\w.\- ]+/g, "").slice(-80) || "document";
        const path = `${companyId}/${crypto.randomUUID()}/${safe}`;
        const { browserClient } = await import("@/lib/supabase/client");
        const { error } = await browserClient().storage.from("documents").upload(path, file, { contentType: file.type, upsert: false });
        if (error) throw new Error(error.message);
        fd.set("file_path", path);
        fd.set("file_name", file.name);
      } catch (e) {
        setBusy(false);
        return setErr(`The file didn't upload: ${(e as Error).message}`);
      }
    }
    setBusy(true);
    await action(fd);
  }

  return (
    <form ref={ref} action={submit} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <label className="text-sm">
        <span className="mb-1 block text-xs font-medium text-fg-2">For</span>
        <select name="subject" value={subject} onChange={(e) => setSubject(e.target.value as Subject)} className={field}>
          <option value="truck">A truck</option>
          <option value="driver">A driver</option>
          <option value="company">The company</option>
        </select>
      </label>
      {subject === "truck" && (
        <label className="text-sm">
          <span className="mb-1 block text-xs font-medium text-fg-2">Truck</span>
          <select name="truck_id" required defaultValue={initial?.truck_id ?? ""} className={field}>
            <option value="" disabled>
              Choose a truck
            </option>
            {trucks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.plate_number}
              </option>
            ))}
          </select>
        </label>
      )}
      {subject === "driver" && (
        <label className="text-sm">
          <span className="mb-1 block text-xs font-medium text-fg-2">Driver</span>
          <select name="driver_id" required defaultValue={initial?.driver_id ?? ""} className={field}>
            <option value="" disabled>
              Choose a driver
            </option>
            {drivers.map((d) => (
              <option key={d.id} value={d.id}>
                {d.full_name}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="text-sm">
        <span className="mb-1 block text-xs font-medium text-fg-2">Type</span>
        <select key={subject} name="kind" required defaultValue={initial?.kind && (KINDS_FOR[subject] as readonly string[]).includes(initial.kind) ? initial.kind : KINDS_FOR[subject][0]} className={field}>
          {KINDS_FOR[subject].map((k) => (
            <option key={k} value={k}>
              {DOC_LABELS[k]}
            </option>
          ))}
        </select>
      </label>
      <label className="text-sm">
        <span className="mb-1 block text-xs font-medium text-fg-2">Name (optional)</span>
        <input name="title" placeholder="e.g. Zambia transit permit" className={field} />
      </label>
      <label className="text-sm">
        <span className="mb-1 block text-xs font-medium text-fg-2">Number (optional)</span>
        <input name="number" placeholder="Policy or certificate number" className={field} />
      </label>
      <label className="text-sm">
        <span className="mb-1 block text-xs font-medium text-fg-2">Issued</span>
        <input name="issued_on" type="date" className={field} />
      </label>
      <label className="text-sm">
        <span className="mb-1 block text-xs font-medium text-fg-2">Expires</span>
        <input name="expires_on" type="date" className={field} />
      </label>
      <label className="text-sm sm:col-span-2">
        <span className="mb-1 block text-xs font-medium text-fg-2">File (PDF or photo, up to 15 MB)</span>
        <span className="flex cursor-pointer items-center gap-3 rounded-lg border border-dashed border-line-strong bg-surface-2/40 px-3 py-2.5 text-sm text-fg-2 hover:border-accent">
          <FileUp size={16} className="shrink-0 text-accent-fg" />
          <span className="truncate">{file ? file.name : "Choose a file, or take a photo"}</span>
          <input type="file" accept="application/pdf,image/*" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </span>
      </label>
      <label className="text-sm sm:col-span-2 lg:col-span-3">
        <span className="mb-1 block text-xs font-medium text-fg-2">Notes (optional)</span>
        <textarea name="notes" rows={2} className={field} />
      </label>
      <div className="flex items-center gap-3 sm:col-span-2 lg:col-span-3">
        <button disabled={busy} className={`${buttonStyles.primary} disabled:opacity-60`}>
          {busy && <Loader2 size={15} className="animate-spin" />} {busy ? "Saving…" : "Save document"}
        </button>
        {err && <p className="text-sm text-neg">{err}</p>}
        <p className="text-xs text-muted">A newer insurance, road licence, inspection or driving licence also updates the date on the truck or driver.</p>
      </div>
    </form>
  );
}
