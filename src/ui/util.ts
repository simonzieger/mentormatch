import { useEffect, useState } from "preact/hooks";

/** State that survives a reload. Only for settings – never for personal data. */
export function usePersistent<T>(key: string, initial: T): [T, (v: T) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(`mentormatch:${key}`);
      return raw ? { ...initial, ...JSON.parse(raw) } : initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(`mentormatch:${key}`, JSON.stringify(value));
    } catch {
      /* storage blocked: settings are only kept for this session */
    }
  }, [key, value]);
  return [value, setValue];
}

export function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(`mentormatch:${key}`);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
export function saveJson(key: string, value: unknown) {
  try {
    localStorage.setItem(`mentormatch:${key}`, JSON.stringify(value));
  } catch {
    /* ignore */
  }
}

export function download(name: string, data: Uint8Array | string, type: string) {
  const blob = new Blob([data as BlobPart], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  }
}

export const isoDate = (d: Date | null) =>
  d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` : "";

export const today = () => isoDate(new Date());

/** "22-59" – for file names (":" is not allowed in Windows file names). */
export const nowTime = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}-${String(d.getMinutes()).padStart(2, "0")}`;
};

export const cls = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

/**
 * After a click on a mailto: link, the mail program comes to the front and the browser window loses focus.
 * If that does not happen within a short time, probably no mail program is set up for mailto: links.
 */
export function watchMailtoOpened(onNothing: () => void, ms = 2500) {
  let left = false;
  const onBlur = () => {
    left = true;
  };
  window.addEventListener("blur", onBlur);
  setTimeout(() => {
    window.removeEventListener("blur", onBlur);
    if (!left && document.hasFocus()) onNothing();
  }, ms);
}

export type RoundMode = "main" | "late" | "broadcast" | "certificates";
/** Modes that need only the newest result Excel (no exports, no matching). */
export const isMemoryOnly = (m: RoundMode | null) => m === "broadcast" || m === "certificates";
