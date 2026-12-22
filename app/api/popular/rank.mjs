import { games, source } from "../../chart.mjs";

// Only accept the simple GUID-first layout of this specific browse feed.
// Count *all* entries before filtering, so omitted games leave gaps.
export function ranks(xml) {
  const feed = xml
    .replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, "")
    .replace(/<!--[\s\S]*?-->/g, "");
  if (
    !feed.includes("<link>" + source + "</link>") ||
    !feed.trimEnd().endsWith("</channel></rss>")
  )
    return [];
  const items = feed.split("<item>").slice(1);
  const seen = new Set();
  const result = [];
  for (const [index, item] of items.entries()) {
    const guid = item.match(/^\s*<guid>([^<]+)<\/guid>/)?.[1];
    if (!guid || seen.has(guid) || !item.includes("</item>")) return [];
    seen.add(guid);
    const match = games.find((g) => "https://" + g.path === guid);
    if (
      match &&
      item.includes("<link>" + guid + "</link>") &&
      item.includes("<html>yes</html>")
    )
      result.push({ path: match.path, rank: index + 1 });
  }
  return result;
}
