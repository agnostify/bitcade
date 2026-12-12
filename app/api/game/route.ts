import { playableHTML } from "../playable";
import { NextRequest, NextResponse } from "next/server";
import { first, shareRead, uploads } from "../storage";

// This route reads no account, cookies, likes, or player history. Only the public
// game file can be shared by the CDN. Never return an upload as executable HTML.
export async function GET(req: NextRequest) {
  const id = Number(req.nextUrl.searchParams.get("id"));
  const missing = () =>
    NextResponse.json(
      { error: "Game unavailable." },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) return missing();
  try {
    const game = await shareRead("file:" + id, () =>
      first(
        `SELECT html,author,title FROM games WHERE id=? ${uploads ? "" : "AND html=''"} AND NOT EXISTS(SELECT 1 FROM listings WHERE game=games.id AND link<>'') AND NOT EXISTS(SELECT 1 FROM hidden WHERE game=? AND post=0)`,
        id,
        id,
      ),
    );
    if (!game) return missing();
    return NextResponse.json(
      {
        html: playableHTML(String(game.html), {
          id,
          author: String(game.author),
          title: String(game.title),
        }),
      },
      {
        headers: {
          "Cache-Control": "private, no-store",
          "Vercel-CDN-Cache-Control": game.html
            ? "public, max-age=10"
            : "no-store",
          "X-Content-Type-Options": "nosniff",
        },
      },
    );
  } catch {
    return NextResponse.json(
      { error: "Try again." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
