"use client";

type StorageKind = "local" | "session";

function getStorage(kind: StorageKind): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return kind === "local" ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

export function getSafeStorageItem(
  key: string,
  kind: StorageKind = "local",
): string | null {
  const storage = getStorage(kind);
  if (!storage) return null;
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

export function setSafeStorageItem(
  key: string,
  value: string,
  kind: StorageKind = "local",
): boolean {
  const storage = getStorage(kind);
  if (!storage) return false;
  try {
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function removeSafeStorageItem(
  key: string,
  kind: StorageKind = "local",
): boolean {
  const storage = getStorage(kind);
  if (!storage) return false;
  try {
    storage.removeItem(key);
    // removeItem can silently do nothing (quota, privacy mode, wrappers); only
    // report success after confirming the entry is gone.
    return storage.getItem(key) === null;
  } catch {
    return false;
  }
}

/**
 * Distinguishes "storage is readable but empty" from "storage is unavailable".
 * getItem never writes, so this probe does not alter the user's storage.
 */
export function isSafeStorageAvailable(
  kind: StorageKind = "local",
): boolean {
  const storage = getStorage(kind);
  if (!storage) return false;
  try {
    storage.getItem("__safe_storage_probe__");
    return true;
  } catch {
    return false;
  }
}
