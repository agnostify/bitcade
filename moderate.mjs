import { DatabaseSync } from "node:sqlite";
import { existsSync } from "node:fs";
import postgres from "postgres";
const remote = process.env.BITCADE_POSTGRES === "1";
const path = (process.env.BITCADE_DATA || "data") + "/arcade.sqlite";
if (remote ? !process.env.DATABASE_URL : !existsSync(path))
  throw Error("Select an existing database.");
const db = remote ? null : new DatabaseSync(path);
const pg = remote
  ? postgres(process.env.DATABASE_URL, { max: 1, prepare: false })
  : null;
async function run(q, ...params) {
  if (pg) {
    let i = 0;
    return pg.unsafe(
      q.replace(/\?/g, () => "$" + ++i),
      params,
    );
  }
  const st = db.prepare(q);
  if (st.columns().length) return st.all(...params);
  return { count: st.run(...params).changes };
}
const [, , action = "list", g, p] = process.argv;
try {
  if (action === "list")
    console.table(
      await run(
        "SELECT r.game,r.post,count(*) reports,g.title,p.subject,p.body FROM reports r JOIN games g ON g.id=r.game LEFT JOIN posts p ON p.id=r.post GROUP BY r.game,r.post,g.title,p.subject,p.body",
      ),
    );
  else if (action === "metrics")
    console.table(
      await run(`
 WITH published AS (
 SELECT g.author,r.kind,g.id,EXISTS(SELECT 1 FROM plays v WHERE v.game=g.id AND v.name<>g.author AND v.name NOT IN ('bitcade_jam','bitcade_mail_qa')) AS played
 FROM games g JOIN releases r ON g.id=r.game WHERE NOT EXISTS (SELECT 1 FROM hidden h WHERE h.game=g.id AND h.post=0)
 )
 SELECT c.source,COUNT(DISTINCT c.name) signups,COUNT(DISTINCT p.author) creators,
 COUNT(DISTINCT CASE WHEN p.kind IN ('html','zip','cartridge','jam-html','jam-zip','jam-cartridge') THEN p.author END) uploaders,
 COUNT(p.id) games,COUNT(DISTINCT CASE WHEN p.played THEN p.author END) creators_with_players
 FROM creators c LEFT JOIN published p ON p.author=c.name WHERE c.name NOT IN ('bitcade_jam','bitcade_mail_qa') GROUP BY c.source`),
    );
  else {
    const game = Number(g),
      post = Number(p);
    if (
      !["hide", "restore", "dismiss"].includes(action) ||
      !Number.isSafeInteger(game) ||
      !Number.isSafeInteger(post) ||
      post < 0 ||
      (!post && game <= 6) ||
      !(await run("SELECT id FROM games WHERE id=?", game)).length ||
      (post &&
        !(await run("SELECT id FROM posts WHERE game=? AND id=?", game, post))
          .length)
    )
      throw Error(
        "Choose a game and a post. Post 0 represents a creator game.",
      );
    const q = {
      hide: "INSERT INTO hidden VALUES(?,?) ON CONFLICT DO NOTHING",
      restore: "DELETE FROM hidden WHERE game=? AND post=?",
      dismiss: "DELETE FROM reports WHERE game=? AND post=?",
    };
    console.log((await run(q[action], game, post)).count, "changed");
  }
} finally {
  db?.close();
  await pg?.end();
}
