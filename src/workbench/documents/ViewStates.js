const PREFIX = 'view:';
const LIMIT = 40;
const MAX_SIZE = 200000;

export class ViewStates {
  static async read(url) {
    try {
      const key = PREFIX + url;
      return (await chrome.storage.session.get(key))[key]?.state ?? null;
    } catch {
      return null;
    }
  }

  static async write(url, state) {
    try {
      if (JSON.stringify(state).length > MAX_SIZE) return;
      await chrome.storage.session.set({ [PREFIX + url]: { state, time: Date.now() } });
      await ViewStates.prune();
    } catch {
      return;
    }
  }

  static async prune() {
    const all = Object.entries(await chrome.storage.session.get(null)).filter(([key]) => key.startsWith(PREFIX));
    if (all.length <= LIMIT) return;
    all.sort((left, right) => left[1].time - right[1].time);
    await chrome.storage.session.remove(all.slice(0, all.length - LIMIT).map(([key]) => key));
  }
}
