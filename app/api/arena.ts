import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import {
  first,
  query,
  shareRead,
  uploads,
  updateRoom,
  type Statement,
} from "./storage";
import { codePattern, roundMs, validScore, type Match } from "../competition";

// Retire the broken editorial link on old catalogs without changing user data.
export const visible = `NOT EXISTS(SELECT 1 FROM game_categories WHERE game=g.id AND slug='drive') AND NOT EXISTS(SELECT 1 FROM hidden WHERE game=g.id AND post=0) ${uploads ? "" : "AND g.html=''"}`;
export const capabilities = ["boards", "duels"]
  .map(
    (k) =>
      `COALESCE((SELECT ${k} FROM game_options WHERE game=g.id), CASE WHEN g.html='' THEN 1 ELSE 0 END) AS ${k}`,
  )
  .join(", ");

const respond = (data: object, status = 200) =>
  NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
const reject = (error: string, status = 400) => respond({ error }, status);
const weekOf = (time: number) => Math.floor((time + 3 * 86400000) / 604800000); // Monday UTC
const grace = 2000;
const ttl = 10 * 60 * 1000;

// One row per player per game. A lower, later or repeated submission cannot
// erase a personal best. A week rolls over lazily on the first new result.
function bestScore(
  game: number,
  user: string,
  score: number,
  now: number,
  duel = false,
): Statement {
  const source = duel
    ? "SELECT ?,?,?,?,? FROM changed WHERE locked=0"
    : "VALUES(?,?,?,?,?)";
  return [
    `INSERT INTO scores(game,name,best,week,weekly) ${source}
    ON CONFLICT(game,name) DO UPDATE SET
      best=CASE WHEN excluded.best>scores.best THEN excluded.best ELSE scores.best END,
      weekly=CASE WHEN excluded.week>scores.week OR (excluded.week=scores.week AND excluded.weekly>scores.weekly)
        THEN excluded.weekly ELSE scores.weekly END,
      week=CASE WHEN excluded.week>scores.week THEN excluded.week ELSE scores.week END
    WHERE excluded.best>scores.best OR excluded.week>scores.week OR (excluded.week=scores.week AND excluded.weekly>scores.weekly)`,
    game,
    user,
    score,
    weekOf(now),
    score,
  ];
}
async function board(game: number, now: number) {
  const week = weekOf(now);
  const [weekly, all] = await Promise.all([
    query(
      "SELECT name,weekly AS points FROM scores WHERE game=? AND week=? ORDER BY weekly DESC,name LIMIT 10",
      game,
      week,
    ),
    query(
      "SELECT name,best AS points FROM scores WHERE game=? ORDER BY best DESC,name LIMIT 10",
      game,
    ),
  ]);
  return { week: weekly.rows, all: all.rows };
}

export async function arena(
  id: number,
  user: string,
  b: Record<string, unknown>,
) {
  if (!Number.isInteger(id) || id < 1 || id > 2147483647)
    return reject("Game unavailable.", 404);
  const { op, score } = b;
  if (score !== undefined && op !== "sync" && op !== "score")
    return reject("Unexpected score.");
  if (op !== "board" && !user) return reject("Sign in to compete.", 401);
  const game = await shareRead("features:" + id, () =>
    first(
      `SELECT g.author,${capabilities} FROM games g WHERE g.id=? AND ${visible} AND NOT EXISTS(SELECT 1 FROM listings WHERE game=g.id AND link<>'')`,
      id,
    ),
  );
  if (!game) return reject("Game unavailable.", 404);
  const now = Date.now();
  if (op === "board") {
    if (!game.boards) return reject("Leaderboards are off.", 403);
    return respond(await shareRead("board:" + id, () => board(id, now)));
  }
  if (op === "score") {
    if (!game.boards) return reject("Leaderboards are off.", 403);
    if (!validScore(score)) return reject("Invalid score.");
    if (
      !(await first(
        "SELECT 1 FROM plays WHERE game=? AND name=? AND played>?",
        id,
        user,
        now - 4 * 3600000,
      ))
    )
      return reject("Start this game again to save scores.", 403);
    await query(...bestScore(id, user, score, now));
    return respond({ saved: true });
  }
  if (!game.duels) return reject("Duels are off.", 403);
  let code = String(b.code || "")
    .trim()
    .toUpperCase();
  if (op === "create") {
    // Eight unambiguous characters, with a conditional insert for collisions.
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    code = Array.from(randomBytes(8), (n) => alphabet[n % 32]).join("");
    await query("DELETE FROM duel_rooms WHERE expires<=?", now);
    if (
      !(
        await query(
          "INSERT INTO duel_rooms(code,game,host,expires) VALUES(?,?,?,?) ON CONFLICT DO NOTHING",
          code,
          id,
          user,
          now + ttl,
        )
      ).changes
    )
      return reject("Please try creating a new room.", 409);
  } else if (!codePattern.test(code))
    return reject("Enter an eight-character room code.");
  else if (op === "join") {
    // Concurrent invitations can fill only the one empty seat. Existing
    // participants can reopen the same link without resetting anything.
    await query(
      "UPDATE duel_rooms SET guest=? WHERE code=? AND game=? AND host<>? AND guest='' AND expires>?",
      user,
      code,
      id,
      user,
      now,
    );
  } else if (op === "start") {
    // A failed join or an abandoned lobby is not a play. Count both seats
    // exactly once when the host successfully starts the countdown.
    await updateRoom(
      [
        `UPDATE duel_rooms SET start_at=?,expires=? WHERE code=? AND game=? AND host=? AND guest<>'' AND start_at=0 AND expires>? RETURNING *`,
        now + 5000,
        now + ttl,
        code,
        id,
        user,
        now,
      ],
      [
        `INSERT INTO plays(game,name,played)
          SELECT game,host,CAST(? AS BIGINT) FROM changed
          UNION ALL SELECT game,guest,CAST(? AS BIGINT) FROM changed WHERE guest<>''
          ON CONFLICT(game,name) DO UPDATE SET played=excluded.played`,
        now,
        now,
      ],
    );
  } else if (op === "leave") {
    // The host owns the invite. A departing guest only frees their seat.
    const cancelled = await query(
      "DELETE FROM duel_rooms WHERE code=? AND game=? AND host=? AND start_at=0",
      code,
      id,
      user,
    );
    if (!cancelled.changes)
      await query(
        "UPDATE duel_rooms SET guest='' WHERE code=? AND game=? AND guest=? AND start_at=0",
        code,
        id,
        user,
      );
    return respond({ left: true });
  } else if (op !== "sync") return reject("Unknown room action.");

  let room = await first(
    "SELECT * FROM duel_rooms WHERE code=? AND game=? AND expires>? AND (host=? OR guest=?)",
    code,
    id,
    now,
    user,
    user,
  );
  if (!room)
    return reject(
      "Room closed, full or expired. Check your game and code.",
      404,
    );
  const start = Number(room.start_at);
  const until = start + roundMs;
  // Serialize the finish with the last score update. A delayed score must
  // never change a result already shown to either player.
  if (start && now >= until + grace && !room.locked) {
    const locked = await first(
      "UPDATE duel_rooms SET locked=1 WHERE game=? AND code=? AND start_at=? RETURNING *",
      id,
      code,
      start,
    );
    if (!locked) return reject("Room closed.", 404);
    room = locked;
  }
  const side = room.host === user ? "host_best" : "guest_best";
  if (score !== undefined) {
    if (op !== "sync" || !validScore(score)) return reject("Invalid score.");
    if (
      start &&
      now >= start &&
      now < until + grace &&
      score > Number(room[side])
    ) {
      const updated = await updateRoom(
        [
          `UPDATE duel_rooms SET ${side}=? WHERE game=? AND code=? AND ${side}<? AND start_at=? AND locked=0 AND expires>? RETURNING *`,
          score,
          id,
          code,
          score,
          start,
          now,
        ],
        game.boards ? bestScore(id, user, score, now, true) : undefined,
      );
      if (updated) Object.assign(room, updated);
    }
  }
  const phase: Match["phase"] = room.locked
    ? "finished"
    : !start
      ? "waiting"
      : now < start
        ? "countdown"
        : now < until
          ? "playing"
          : now < until + grace
            ? "settling"
            : "finished";
  const result: Match = {
    code,
    host: String(room.host),
    guest: String(room.guest),
    hostBest: Number(room.host_best),
    guestBest: Number(room.guest_best),
    start,
    until,
    now,
    phase,
  };
  return respond(result);
}
