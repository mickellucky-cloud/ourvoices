"use client";

import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { auth, storage } from "./firebase";

/**
 * Upload full-resolution EC8A photo or announcement video to Firebase Storage.
 * Content-addressed by SHA-256 so duplicate files share one immutable path.
 * Falls back cleanly to null (inline compressed thumbnail) if Storage bucket
 * rules aren't enabled or the device is offline.
 */
export async function uploadEvidenceToStorage(
  file: File,
  kind: "video" | "photo",
  sha256: string,
): Promise<{ url: string | null; source: "firebase-storage" | "thumbnail-fallback" }> {
  if (!sha256 || !/^[a-f0-9]{64}$/.test(sha256)) {
    return { url: null, source: "thumbnail-fallback" };
  }
  if (!auth.currentUser) {
    return { url: null, source: "thumbnail-fallback" };
  }
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return { url: null, source: "thumbnail-fallback" };
  }
  try {
    const extRaw = (file.name.split(".").pop() || (kind === "video" ? "mp4" : "jpg"))
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "")
      .slice(0, 5);
    const ext = extRaw.length >= 2 ? extRaw : kind === "video" ? "mp4" : "jpg";
    const path = `evidence/${kind}/${sha256}.${ext}`;
    const storageRef = ref(storage, path);
    await uploadBytes(storageRef, file, {
      contentType: file.type || (kind === "video" ? "video/mp4" : "image/jpeg"),
      customMetadata: { sha256, kind },
    });
    const url = await getDownloadURL(storageRef);
    return { url, source: "firebase-storage" };
  } catch (err) {
    console.warn("[weRev] Firebase Storage upload unavailable, keeping hashed thumbnail:", (err as Error).message);
    return { url: null, source: "thumbnail-fallback" };
  }
}
