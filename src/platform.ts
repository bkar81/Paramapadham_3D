const memStore = new Map<string, string>();

export function safeLoadSetting(key: string, fallback: string): string {
  try {
    const val = window.localStorage?.getItem(key);
    if (val !== null && val !== undefined) return val;
  } catch {
    // Sandboxed iframe fallback
  }
  return memStore.get(key) ?? fallback;
}

export function safeSaveSetting(key: string, value: string): void {
  memStore.set(key, value);
  try {
    window.localStorage?.setItem(key, value);
  } catch {
    // Ignore SecurityError in sandboxed iframes
  }
  try {
    window.pillowfort?.storage?.setItem?.(key, value);
  } catch {
    // Ignore platform storage errors
  }
}

export function vibrateLight(ms = 15): void {
  try {
    navigator.vibrate?.(ms);
  } catch {
    // Ignore unsupported devices
  }
}
