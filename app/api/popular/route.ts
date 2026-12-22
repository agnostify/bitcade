import { source } from "../../chart.mjs";
import { ranks } from "./rank.mjs";

export const dynamic = "force-dynamic";

async function readChart() {
  const response = await fetch(source + ".xml", {
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok || !response.body) throw Error();
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let xml = "",
    size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 256000) {
      await reader.cancel();
      throw Error();
    }
    xml += decoder.decode(value, { stream: true });
  }
  const rows = ranks(xml + decoder.decode());
  if (!rows.length) throw Error();
  return rows;
}

// Collapse concurrent requests, including cache misses on a busy instance.
let cached: Promise<ReturnType<typeof ranks>> | undefined;
let expires = 0;
export async function GET() {
  if (!cached || Date.now() >= expires) {
    expires = Date.now() + 3600000;
    cached = readChart().catch(() => {
      expires = Date.now() + 60000;
      return [];
    });
  }
  const rows = await cached;
  return Response.json(rows, {
    headers: { "Cache-Control": "public, max-age=60" },
  });
}
