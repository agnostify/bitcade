// Parse the destination in exactly the same way in the form and on publish.
// The server never contacts a creator's site.
export function gameLink(input: string) {
  const value = input.trim();
  if (!/^https:\/\/[^/\s]/i.test(value) || /[\s\\]/.test(value)) return "";
  try {
    const url = new URL(value);
    if (url.username || url.password || url.href.length > 2048) return "";
    if (
      url.hostname === "appleweiping.github.io" &&
      /^\/overdrive-city(?:\/|$)/i.test(url.pathname)
    )
      return "";
    return url.href;
  } catch {
    return "";
  }
}

export const maxGameSize = 1_000_000;
export const maxCoverLength = 240_000;
export const imagePrefix = "data:image/jpeg;base64,";
