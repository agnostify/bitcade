import { NextRequest } from "next/server";
import { visible } from "../arena";
import { first, shareRead } from "../storage";

// Only a small server-encoded JPEG is served, never the original upload.
export async function GET(req: NextRequest) {
  const id = Number(req.nextUrl.searchParams.get("id"));
  const headers = { "Cache-Control": "private, no-store" };
  const missing = () => new Response(null, { status: 404, headers });
  if (!Number.isInteger(id) || id < 1 || id > 2147483647) return missing();
  const row = await shareRead("cover:" + id, () =>
    first(
      `SELECT l.cover FROM listings l JOIN games g ON g.id=l.game WHERE g.id=? AND ${visible}`,
      id,
    ),
  );
  if (!row?.cover) return missing();
  return new Response(
    Uint8Array.from(Buffer.from(String(row.cover), "base64")),
    {
      headers: {
        ...headers,
        "Vercel-CDN-Cache-Control": "public, max-age=10",
        "Content-Type": "image/jpeg",
        "X-Content-Type-Options": "nosniff",
      },
    },
  );
}
