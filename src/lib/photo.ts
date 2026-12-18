"use client";

/**
 * Shrinks a phone photo (often 3–6 MB) to about 200–400 KB before upload, so it
 * goes through on a slow connection and costs drivers little data.
 */
export async function compressImage(file: File, max = 1600, quality = 0.72): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", quality));
    return blob && blob.size < file.size ? blob : file;
  } catch {
    return file;
  }
}

/** Uploads into the person's own folder: <company>/<user>/<random>.jpg. Returns the stored path. */
export async function uploadPhoto(blob: Blob, companyId: string, userId: string): Promise<string> {
  const path = `${companyId}/${userId}/${crypto.randomUUID()}.jpg`;
  // Loaded only when a photo is actually sent, so the driver app opens fast on a slow connection.
  const { browserClient } = await import("@/lib/supabase/client");
  const { error } = await browserClient().storage.from("field-photos").upload(path, blob, { contentType: "image/jpeg", upsert: false });
  if (error) throw new Error(error.message);
  return path;
}
