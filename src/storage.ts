/**
 * storage.ts — safe localStorage access.
 * Sandboxed preview iframes may block storage entirely (SecurityError on ANY
 * access, even reading .getItem). Fall back to an in-memory map so the game
 * keeps working (highscores simply won't persist in that case).
 */
const mem = new Map<string, string>();

export function loadVal(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return mem.has(key) ? (mem.get(key) as string) : null;
  }
}

export function saveVal(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    mem.set(key, value);
  }
}
