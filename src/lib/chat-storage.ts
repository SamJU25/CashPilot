export function clearChatStorage(): void {
  for (const store of [
    typeof sessionStorage !== 'undefined' ? sessionStorage : null,
    typeof localStorage !== 'undefined' ? localStorage : null,
  ]) {
    if (!store) continue;
    try {
      for (let i = store.length - 1; i >= 0; i--) {
        const k = store.key(i);
        if (k && k.startsWith('cashpilot.chat.')) {
          store.removeItem(k);
        }
      }
    } catch {
      // Ignore storage access errors
    }
  }
}
