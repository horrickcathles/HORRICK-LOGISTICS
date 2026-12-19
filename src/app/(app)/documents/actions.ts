"use server";

import { revalidatePath } from "next/cache";
import { DOC_KINDS, KINDS_FOR } from "@/lib/compliance";
import { done, text } from "@/lib/form";
import { requireWrite } from "@/lib/session";

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Saves a document. The file (if any) was already uploaded by the browser into the company's folder. */
export async function addDocument(fd: FormData) {
  const { supabase, company } = await requireWrite("fleet", "/documents");
  const subject = text(fd, "subject");
  if (subject !== "truck" && subject !== "driver" && subject !== "company") done("/documents", { message: "Choose who the document is for." });
  const kind = text(fd, "kind");
  if (!kind || !(DOC_KINDS as readonly string[]).includes(kind) || !(KINDS_FOR[subject] as readonly string[]).includes(kind)) done("/documents", { message: "Choose the type of document." });
  const truck = subject === "truck" ? text(fd, "truck_id") : null;
  const driver = subject === "driver" ? text(fd, "driver_id") : null;
  if (subject === "truck" && !truck) done("/documents", { message: "Choose the truck." });
  if (subject === "driver" && !driver) done("/documents", { message: "Choose the driver." });
  const issued = text(fd, "issued_on");
  const expires = text(fd, "expires_on");
  if ((issued && !ISO.test(issued)) || (expires && !ISO.test(expires))) done("/documents", { message: "Dates must be real dates." });
  // Only accept a file stored in this company's own folder.
  const path = text(fd, "file_path");
  if (path && !path.startsWith(`${company.id}/`)) done("/documents", { message: "That file can't be attached." });

  const { error } = await supabase.from("documents").insert({
    subject,
    truck_id: truck,
    driver_id: driver,
    kind,
    title: text(fd, "title"),
    number: text(fd, "number"),
    issued_on: issued,
    expires_on: expires,
    file_path: path,
    file_name: path ? text(fd, "file_name") : null,
    notes: text(fd, "notes"),
  });
  revalidatePath("/documents");
  revalidatePath("/trucks");
  revalidatePath("/drivers");
  done("/documents", error, "Document saved.");
}

/** Archives a document (kept for the record, no longer counted). */
export async function archiveDocument(fd: FormData) {
  const { supabase } = await requireWrite("fleet", "/documents");
  const { error } = await supabase.from("documents").update({ archived_at: new Date().toISOString() }).eq("id", text(fd, "id"));
  revalidatePath("/documents");
  done("/documents", error, "Document archived.");
}
