import { gameLink, maxGameSize, maxCoverLength, imagePrefix } from "../listing";
import sharp from "sharp";
import { paused, rehearsal, contributionError } from "./access";
import { scrypt, randomBytes, timingSafeEqual, createHash } from "node:crypto";
import { promisify } from "node:util";
import { NextRequest, NextResponse } from "next/server";
import { mailEnabled, requestCode, confirmCode, validEmail } from "./mail";
import { isCategory, pickForLink } from "../collection";
import { worlds } from "../games";
import { arena, capabilities, visible } from "./arena";
import { playableHTML } from "./playable";
import {
  first,
  query,
  beta,
  uploads,
  shareRead,
  startSession,
  publishGame,
  contribute,
  linkStub,
} from "./storage";
const random = () => randomBytes(32).toString("hex");
const digest = (v: string) => createHash("sha256").update(v).digest("hex");
const fail = (error: string, status = 400) =>
  NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
const model = beta ? undefined : process.env.BITCADE_MODEL;
const visiblePost =
  "NOT EXISTS(SELECT 1 FROM hidden h WHERE h.game=p.game AND h.post IN (p.id,p.parent))";
async function record(name: string, kind: string, limit: number) {
  const now = Date.now();
  await query("DELETE FROM activity WHERE created<=?", now - 60000);
  return (
    (
      await query(
        "INSERT INTO activity(name,kind,created) SELECT CAST(? AS TEXT),CAST(? AS TEXT),CAST(? AS BIGINT) WHERE (SELECT COUNT(*) FROM activity WHERE name=? AND kind=?)<?",
        name,
        kind,
        now,
        name,
        kind,
        limit,
      )
    ).changes > 0
  );
}
async function respond(req: NextRequest) {
  try {
    if (req.method === "GET") return await handle(req);
    const origin =
      process.env.BITCADE_ORIGIN ||
      (process.env.VERCEL ? "https://" : "http://") + req.headers.get("host");
    if (
      req.headers.get("origin") !== origin ||
      !req.headers.get("content-type")?.startsWith("application/json")
    )
      return fail("Please reload the arcade.");
    if (Number(req.headers.get("content-length")) > 2200000)
      return fail("File too large.");
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body))
      return fail("Missing data.");
    return await handle(req, body);
  } catch (e) {
    console.error(
      "LoopBadger request failed",
      e instanceof Error ? e.name : "unknown",
      typeof e === "object" && e && "code" in e
        ? String(e.code).slice(0, 12)
        : "",
    );
    return fail(
      "The arcade is temporarily unavailable. Please try again.",
      503,
    );
  }
}
export { respond as GET, respond as POST };
async function handle(req: NextRequest, b?: Record<string, unknown>) {
  const token = digest(req.cookies.get("arcade")?.value || "");
  let user = req.cookies.has("arcade")
    ? String(
        (
          await first(
            "SELECT name FROM sessions WHERE token=? AND expires>?",
            token,
            Date.now(),
          )
        )?.name || "",
      )
    : "";
  let mailMessage = "",
    mailError = false;
  let cookie = "",
    id = Number(req.nextUrl.searchParams.get("id") || 0);
  if (!Number.isSafeInteger(id) || id < 0 || id > 2147483647)
    return fail("Game not found.", 404);
  if (b) {
    const { action } = b;
    const blocked = contributionError(action, b.accepted);
    if (blocked) return fail(blocked, 403);
    if (action === "arena") {
      const op = b.op;
      if (
        user &&
        (op === "create" || op === "join" || op === "score") &&
        !(await record(
          user,
          "arena-" + op,
          op === "create" ? 6 : op === "join" ? 30 : 80,
        ))
      )
        return fail("Take a breather and try again in a minute.", 429);
      return arena(Number(b.id), user, b);
    }
    if (
      (beta || mailEnabled) &&
      typeof action === "string" &&
      ["signup", "login", "forgot", "reset", "verify", "sendCode"].includes(
        action,
      )
    ) {
      const source = process.env.VERCEL
        ? req.headers.get("x-vercel-forwarded-for")?.split(",")[0] || "unknown"
        : "local";
      if (!(await record(digest(source), action, action === "login" ? 20 : 5)))
        return fail("Too many requests. Try again in a minute.", 429);
    }
    if (
      beta &&
      user &&
      typeof action === "string" &&
      ["publish", "post", "report", "like", "settings", "devices"].includes(
        action,
      ) &&
      !(await record(user, action, action === "publish" ? 3 : 20))
    )
      return fail("Slow down and try again in a minute.", 429);
    const read = (k: string) => (typeof b[k] === "string" ? b[k].trim() : "");
    const email = read("email").toLowerCase();
    if (
      action === "sendCode" ||
      action === "forgot" ||
      action === "verify" ||
      action === "reset"
    ) {
      if (!mailEnabled) return fail("Email is currently unavailable.");
      if ((action === "verify" || action === "sendCode") && !user)
        return fail("Log in to continue.");
      if (action === "forgot" || action === "sendCode") {
        const result = await requestCode(
          action === "forgot" ? "reset" : "verify",
          email,
          user,
        );
        if (result.error) return fail(result.message);
        return NextResponse.json(
          { message: result.message },
          { headers: { "Cache-Control": "no-store" } },
        );
      }
      const password = typeof b.password === "string" ? b.password : "";
      if (action === "reset" && (password.length < 8 || password.length > 128))
        return fail("Use an 8–128 character password.");
      if (!(await confirmCode(action, email, user, read("code"), password)))
        return fail("Invalid or expired code. Request a new one.");
      if (action === "reset")
        return NextResponse.json(
          { message: "Password changed. Log in with your new password." },
          { headers: { "Cache-Control": "no-store" } },
        );
    } else if (action === "signup" || action === "login") {
      if (action === "signup" && email && (!mailEnabled || !validEmail(email)))
        return fail("Check your email or leave it blank.");
      const login = read("name").toLowerCase();
      const name =
          action === "login" && login.includes("@")
            ? String(
                (await first("SELECT name FROM mailboxes WHERE email=?", login))
                  ?.name || "bitcade_missing_user",
              )
            : login,
        password = typeof b.password === "string" ? b.password : "";
      if (
        !/^[a-z0-9_]{3,20}$/.test(name) ||
        password.length < 8 ||
        password.length > 128
      )
        return fail(
          "Use 3–20 letters, numbers or underscores and an 8–128 character password.",
        );
      // New reservations must not lock out existing accounts.
      if (
        name === "bitcade" ||
        (action === "signup" &&
          ["slopcade", "bitcade_jam", "loopbadger", "loopbadger_jam"].includes(
            name,
          ))
      )
        return fail("That handle is reserved. Choose another one.");
      const row = await first("SELECT * FROM users WHERE name=?", name);
      const salt = String(row?.salt || random()),
        hash = (await promisify(scrypt)(password, salt, 64)) as Buffer;
      if (action === "signup") {
        if (
          !(await contribute(
            "signup",
            name,
            "INSERT INTO users VALUES(?,?,?) ON CONFLICT DO NOTHING",
            name,
            salt,
            hash,
          ))
        )
          return fail("That handle is taken.");
        const source = read("source");
        await query(
          "INSERT INTO creators VALUES(?,?,?) ON CONFLICT DO NOTHING",
          name,
          [
            "github",
            "x",
            "reddit",
            "jam",
            "share",
            "discord",
            "bluesky",
            "itch",
          ].includes(source)
            ? source
            : "direct",
          Date.now(),
        );
        if (email) {
          const result = await requestCode("verify", email, name).catch(() => ({
            message:
              "Your account is ready. Add an email later in your profile.",
            error: true,
          }));
          mailMessage = result.message;
          mailError = !!result.error;
        }
      } else if (
        (login.includes("@") &&
          !(await first(
            "SELECT name FROM mailboxes WHERE email=? AND name=?",
            login,
            name,
          ))) ||
        !row ||
        !timingSafeEqual(hash, row.hash as Uint8Array)
      )
        return fail("Check your handle and password.");
      cookie = random();
      user = name;
      if (!(await startSession(digest(cookie), user, salt)))
        return fail("Your password changed. Log in again.");
    } else if (action === "logout") {
      await query("DELETE FROM sessions WHERE token=?", token);
      user = "";
    } else if (!user && action !== "play") return fail("Sign in to continue.");
    else if (action === "generate" && model) {
      try {
        const result = await fetch("http://127.0.0.1:11434/api/generate", {
          method: "POST",
          body: JSON.stringify({
            model,
            stream: false,
            think: false,
            format: "json",
            options: { num_predict: 200 },
            prompt:
              "Design a tiny arcade game. Return JSON only with title (max 40 chars), description (max 200 chars, include controls), world (integer 0 castle, 1 space, 2 forest, 3 racing, 4 ocean, 5 lava), mode (integer 0 tap to jump over blocks, 1 move horizontally to dodge, 2 move horizontally to catch gold), speed (integer 1-5). Request: " +
              read("prompt").slice(0, 500),
          }),
          signal: AbortSignal.timeout(90000),
        });
        const d = JSON.parse((await result.json()).response);
        if (
          typeof d.title !== "string" ||
          typeof d.description !== "string" ||
          ![d.world, d.mode, d.speed].every(Number.isInteger) ||
          d.world < 0 ||
          d.world > 5 ||
          d.mode < 0 ||
          d.mode > 2 ||
          d.speed < 1 ||
          d.speed > 5
        )
          throw Error();
        return NextResponse.json({
          title: d.title.slice(0, 40),
          description: d.description.slice(0, 200),
          mode: d.mode,
          speed: d.speed,
          world: d.world,
        });
      } catch {
        return fail("Local AI could not finish. Try again or use the editor.");
      }
    } else if (action === "publish") {
      const { world, mode, speed } = b,
        title = read("title"),
        description = read("description"),
        html = read("html"),
        link = gameLink(read("link"));
      if (
        (b.link !== undefined && b.link !== "" && !link) ||
        (link && html) ||
        (b.kind === "link" && !link) ||
        (["html", "zip"].includes(read("kind")) && !html)
      )
        return fail("Choose a web game or enter a valid https:// link.");
      if (b.mobile !== undefined && typeof b.mobile !== "boolean")
        return fail("Choose where people can play.");
      const category = b.category === undefined ? "" : b.category;
      if (category !== "" && !isCategory(category))
        return fail("Choose a category from the list.");
      let cover = "";
      if (
        (!uploads && (html || link || b.cover)) ||
        !title ||
        title.length > 40 ||
        !description ||
        description.length > 200 ||
        ![world, mode, speed].every(Number.isInteger) ||
        Number(world) < 0 ||
        Number(world) > 5 ||
        Number(mode) < 0 ||
        Number(mode) > 2 ||
        Number(speed) < 1 ||
        Number(speed) > 5 ||
        Buffer.byteLength(html) > maxGameSize ||
        html.includes("\0")
      )
        return fail("Check the game details and file size.");
      const featured = link && pickForLink(link);
      if (
        featured &&
        (await first(
          "SELECT 1 FROM game_categories WHERE slug=?",
          featured.slug,
        ))
      )
        return fail("This game is already listed.");
      if (b.cover !== undefined && b.cover !== "") {
        const image = read("cover");
        if (image.length > maxCoverLength || !image.startsWith(imagePrefix))
          return fail("Choose a smaller cover image.");
        try {
          const data = Buffer.from(image.slice(imagePrefix.length), "base64");
          if (data[0] !== 255 || data[1] !== 216 || data[2] !== 255)
            throw Error();
          const jpg = await sharp(data, { limitInputPixels: 640 * 360 })
            .resize(640, 360)
            .jpeg({ quality: 84 })
            .toBuffer();
          cover = jpg.toString("base64");
        } catch {
          return fail("Choose a different cover image.");
        }
      }
      id = await publishGame(
        [
          title,
          description,
          user,
          Number(world),
          Number(mode),
          Number(speed),
          // Older arcade clients use empty HTML to identify Studio games.
          link ? linkStub : html,
        ],
        (b.jam === true ? "jam-" : "") +
          (link
            ? "link"
            : html
              ? read("kind") === "zip"
                ? "zip"
                : "html"
              : read("kind") === "cartridge"
                ? "cartridge"
                : "studio"),
        {
          boards: !link && (typeof b.boards === "boolean" ? b.boards : !html),
          duels: !link && (typeof b.duels === "boolean" ? b.duels : !html),
        },
        link,
        cover,
        category,
        b.mobile === true,
      );
    } else {
      id = Number(b.id);
      const current =
        Number.isSafeInteger(id) &&
        id > 0 &&
        id <= 2147483647 &&
        (await shareRead("visible:" + id, () =>
          first(
            `SELECT id, author, COALESCE(l.link,'') AS link FROM games g LEFT JOIN listings l ON l.game=g.id WHERE id=? AND ${visible}`,
            id,
          ),
        ));
      if (!current) return fail("Game not found.", 404);
      if (action === "devices") {
        if (typeof b.mobile !== "boolean")
          return fail("Choose where people can play.");
        // Both uploads and links store nonempty HTML. A featured listing
        // may have a community owner but uses the reviewed device support.
        const result = await query(
          `INSERT INTO game_devices(game,mobile)
           SELECT g.id,? FROM games g
           WHERE g.id=? AND g.author=? AND g.html<>'' AND ${visible}
           AND NOT EXISTS (SELECT 1 FROM game_categories c WHERE c.game=g.id AND c.slug IS NOT NULL)
           ON CONFLICT(game) DO UPDATE SET mobile=excluded.mobile`,
          Number(b.mobile),
          id,
          user,
        );
        if (!result.changes)
          return fail("Only the publisher can change device support.", 403);
      } else if (action === "settings") {
        if (
          typeof b.boards !== "boolean" ||
          typeof b.duels !== "boolean" ||
          current.link ||
          current.author !== user
        )
          return fail("Only the creator can change these settings.", 403);
        await query(
          "INSERT INTO game_options VALUES(?,?,?) ON CONFLICT(game) DO UPDATE SET boards=excluded.boards,duels=excluded.duels",
          id,
          Number(b.boards),
          Number(b.duels),
        );
        if (!b.duels) await query("DELETE FROM duel_rooms WHERE game=?", id);
      } else if (action === "report") {
        const post = Number(b.post ?? 0);
        if (
          !Number.isSafeInteger(post) ||
          post < 0 ||
          (!post && id <= worlds.length) ||
          (post &&
            !(await first(
              `SELECT id FROM posts p WHERE game=? AND id=? AND ${visiblePost}`,
              id,
              post,
            )))
        )
          return fail("Item unavailable.");
        await query(
          "INSERT INTO reports VALUES(?,?,?,?) ON CONFLICT DO NOTHING",
          id,
          post,
          user,
          Date.now(),
        );
      } else if (action === "play" || action === "visit") {
        if (!current.link && action === "visit")
          return fail("Open this game in LoopBadger.");
        if (user && !!current.link === (action === "visit"))
          await query(
            "INSERT INTO plays VALUES(?,?,?) ON CONFLICT(game,name) DO UPDATE SET played=excluded.played",
            id,
            user,
            Date.now(),
          );
      } else if (action === "like") {
        if (
          !(await query("DELETE FROM likes WHERE game=? AND name=?", id, user))
            .changes
        )
          await query(
            "INSERT INTO likes VALUES(?,?) ON CONFLICT DO NOTHING",
            id,
            user,
          );
      } else if (action === "post") {
        const body = read("body"),
          subject = read("subject"),
          parent = Number(b.parent || 0);
        if (
          !body ||
          body.length > 1500 ||
          subject.length > 100 ||
          !Number.isSafeInteger(parent) ||
          (parent &&
            !(await first(
              `SELECT id FROM posts p WHERE game=? AND id=? AND parent=0 AND ${visiblePost}`,
              id,
              parent,
            )))
        )
          return fail("Check your comment or thread.");
        await contribute(
          "post",
          user,
          "INSERT INTO posts(game,author,body,subject,parent,created) VALUES(?,?,?,?,?,?)",
          id,
          user,
          body,
          subject,
          parent,
          Date.now(),
        );
      } else return fail("Unknown action.");
    }
  }
  const catalog = () =>
    query(
      `SELECT id,title,description,author,world,mode,speed,c.category,c.slug AS pick,${capabilities},CASE WHEN EXISTS(SELECT 1 FROM releases WHERE game=g.id AND kind LIKE 'jam-%') THEN 1 ELSE 0 END jam,CASE WHEN html!='' AND COALESCE(l.link,'')='' THEN 1 ELSE 0 END uploaded,
 (SELECT mobile FROM game_devices WHERE game=g.id) AS mobile,
 COALESCE(l.link,'') AS link, CASE WHEN l.cover<>'' THEN 1 ELSE 0 END AS "customCover",
 CAST((SELECT count(*) FROM plays WHERE game=g.id AND played>?) AS INTEGER) players,
 CAST((SELECT count(*) FROM likes WHERE game=g.id) AS INTEGER) likes,
 CASE WHEN EXISTS(SELECT 1 FROM likes WHERE game=g.id AND name=?) THEN 1 ELSE 0 END liked,
 CAST((SELECT count(*) FROM posts p WHERE game=g.id AND ${visiblePost}) AS INTEGER) comments FROM games g LEFT JOIN game_categories c ON c.game=g.id LEFT JOIN listings l ON l.game=g.id WHERE ${visible} ORDER BY id DESC`,
      Date.now() - 604800000,
      user,
    );
  const games = (
    await (user ? catalog() : shareRead("catalog", catalog))
  ).rows.map((g): typeof g => {
    // Reuse an existing entry's ID, owner, plays, posts and moderation. A
    // credited card always displays the reviewed destination and description.
    if (g.pick && typeof g.link === "string") {
      const item = pickForLink(g.link);
      if (item && item.slug === g.pick)
        return {
          ...g,
          link: item.link,
          title: item.title,
          description: item.description + " By " + item.maker + ".",
          customCover: 0,
          mobile: Number(item.mobile),
        };
    }
    // Studio always has touch controls. Only the known launch upload
    // predates this setting and has confirmed phone support.
    const studio = !g.uploaded && !g.link;
    const orbit =
      g.id === 7 &&
      g.author === "bitcade_jam" &&
      g.title === "Orbit Skip" &&
      !!g.jam &&
      !!g.uploaded;
    return { ...g, mobile: studio ? 1 : (g.mobile ?? Number(orbit)) };
  });
  const selected = games.find((g) => g.id === id);
  if (!selected) id = 0;
  const xp = games.reduce(
    (n, g) => n + (g.author === user ? 100 + Number(g.likes) * 10 : 0),
    0,
  );
  const posts = id
    ? (
        await shareRead("posts:" + id, () =>
          query(
            `WITH recent AS (SELECT * FROM posts p WHERE game=? AND ${visiblePost} ORDER BY id DESC LIMIT 500)
             SELECT * FROM recent UNION ALL
             SELECT * FROM posts p WHERE game=? AND ${visiblePost} AND id IN (SELECT parent FROM recent)
             AND id NOT IN (SELECT id FROM recent) ORDER BY id DESC`,
            id,
            id,
          ),
        )
      ).rows
    : [];
  const html =
    uploads && id && b?.action === "play" && b?.separateFile !== true
      ? (await first("SELECT html FROM games WHERE id=?", id))?.html
      : undefined;
  const verified =
    !!user && !!(await first("SELECT name FROM mailboxes WHERE name=?", user));
  const res = NextResponse.json(
    {
      user,
      games,
      xp,
      id,
      beta,
      paused,
      rehearsal,
      uploads,
      ai: !!model,
      posts,
      html:
        typeof html === "string" && selected
          ? playableHTML(html, {
              id,
              author: String(selected.author),
              title: String(selected.title),
            })
          : html,
      mailEnabled,
      verified,
      mailMessage,
      mailError,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
  if (cookie || b?.action === "logout")
    res.cookies.set("arcade", cookie, {
      httpOnly: true,
      sameSite: "lax",
      secure:
        !!process.env.VERCEL ||
        process.env.BITCADE_ORIGIN?.startsWith("https://"),
      maxAge: cookie ? 2592000 : 0,
      path: "/",
    });
  return res;
}
