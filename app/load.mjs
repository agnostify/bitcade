// A guest launch is read-only. A signed-in launch updates that player's one
// weekly record. All other POSTs must be delivered at most once by the UI.
export async function arcadeFetch(url, options = {}, onRetry = () => {}) {
  const safe =
    !options.method ||
    options.method === "GET" ||
    (options.method === "POST" && JSON.parse(options.body).action === "play");
  if (!safe) return fetch(url, options);
  for (let attempt = 0; ; attempt++) {
    try {
      const result = await fetch(url, {
        ...options,
        signal: AbortSignal.timeout(45000),
      });
      if (attempt === 2 || ![502, 503, 504].includes(result.status))
        return result;
      await result.body?.cancel();
    } catch (error) {
      if (attempt === 2) throw error;
    }
    onRetry();
    await new Promise((resolve) =>
      setTimeout(resolve, (300 + Math.random() * 1000) * 2 ** attempt),
    );
  }
}
