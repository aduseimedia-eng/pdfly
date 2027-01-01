const READER_SESSION_KEY = "pdfly-reader-session";

export type ReaderSession = { id: string; page: number };

export function readReaderSession(): ReaderSession | null {
  try {
    const saved = sessionStorage.getItem(READER_SESSION_KEY);
    if (!saved) return null;
    const value = JSON.parse(saved) as Partial<ReaderSession>;
    if (typeof value.id !== "string" || !value.id || !Number.isSafeInteger(value.page) || (value.page ?? 0) < 1) return null;
    return { id: value.id, page: value.page! };
  } catch {
    return null;
  }
}

export function writeReaderSession(session: ReaderSession): void {
  try { sessionStorage.setItem(READER_SESSION_KEY, JSON.stringify(session)); } catch { /* The library remains usable if session storage is unavailable. */ }
}

export function clearReaderSession(): void {
  try { sessionStorage.removeItem(READER_SESSION_KEY); } catch { /* Ignore blocked browser storage. */ }
}
