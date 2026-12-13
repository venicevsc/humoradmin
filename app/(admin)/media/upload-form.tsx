"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { downscale } from "@/lib/image";
import { createUploadedPhoto, replacePhotoImage } from "./actions";

// Uploads straight from the browser to the photos bucket (a server action would
// hit the request-size limit), then tells the server about the new file.
// With photoId it replaces that photo's image; without, it creates a new photo.
export default function UploadForm({ userId, photoId }: { userId: string; photoId?: number }) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!file || busy) return;
    const form = event.currentTarget;
    // Read what is actually in the box when Upload is pressed (typing, pasting,
    // dictation and autofill all count).
    const description = String(new FormData(form).get("alt_text") ?? "").trim();
    setBusy(true);
    setError(null);
    setDone(false);

    try {
      const blob = await downscale(file);
      const path = `${userId}/${crypto.randomUUID()}.jpg`;
      const { error: uploadError } = await createClient()
        .storage.from("photos")
        .upload(path, blob, { contentType: "image/jpeg", upsert: false });
      if (uploadError) throw new Error(uploadError.message);

      const result = photoId
        ? await replacePhotoImage(photoId, path)
        : await createUploadedPhoto(path, description);
      if (!result.ok) throw new Error(result.error);

      form.reset();
      setFile(null);
      if ("id" in result) {
        router.push(`/media/photo/${result.id}?saved=1`);
      } else {
        setDone(true);
        router.refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="upload">
      <input
        type="file"
        accept="image/jpeg,image/png,image/webp"
        required
        disabled={busy}
        onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        style={{ flex: 1, minWidth: 200 }}
      />
      {!photoId && (
        <input
          name="alt_text"
          aria-label="Description for this upload (saved as alt text)"
          placeholder="Description (saved as alt text)"
          maxLength={200}
          disabled={busy}
          style={{ flex: 1, minWidth: 160 }}
        />
      )}
      <button className="button primary" type="submit" disabled={!file || busy}>
        {busy ? "Uploading…" : photoId ? "Replace image" : "Upload photo"}
      </button>
      {error && (
        <p className="notice error" role="alert" style={{ flexBasis: "100%" }}>
          {error}
        </p>
      )}
      {done && (
        <p className="notice" role="status" style={{ flexBasis: "100%" }}>
          Image replaced.
        </p>
      )}
    </form>
  );
}
