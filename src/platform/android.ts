const prefs = () => (window as any).Capacitor?.Plugins?.Preferences;
export const storage = {
  async get(key: string): Promise<string | null> {
    try {
      return prefs() ? (await prefs().get({ key })).value : localStorage.getItem(key);
    } catch { return null; }
  },
  async set(key: string, value: string) {
    try {
      if (prefs()) await prefs().set({ key, value });
      else localStorage.setItem(key, value);
    } catch {}
  },
};