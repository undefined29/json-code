export class Messenger {
  static async send(type, payload = {}) {
    const response = await chrome.runtime.sendMessage({ type, ...payload });
    if (response?.error) throw new Error(response.error);
    return response?.result;
  }

  static serve(handlers) {
    chrome.runtime.onMessage.addListener((message, sender, respond) => {
      const handler = handlers[message?.type];
      if (!handler) return false;
      Promise.resolve()
        .then(() => handler(message, sender))
        .then(
          (result) => respond({ result }),
          (error) => respond({ error: error?.message ?? String(error) }),
        );
      return true;
    });
  }
}
