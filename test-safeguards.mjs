// Exercise both server policies with isolated databases and no external mail.
import { chromium, expect } from "@playwright/test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, mkdirSync } from "node:fs";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

mkdirSync("test-results", { recursive: true });
const dir = mkdtempSync("test-results/safety-");
const root = "http://127.0.0.1:3293";
const pg = await PGlite.create();
const socket = new PGLiteSocketServer({
  db: pg,
  host: "127.0.0.1",
  port: 5467,
});
const db = new DatabaseSync(dir + "/arcade.sqlite");
let server, browser;
async function stop() {
  if (server && server.exitCode === null && !server.signalCode) {
    const done = once(server, "exit");
    server.kill("SIGTERM");
    await done;
  }
}
async function start(postgres, paused) {
  await stop();
  server = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      "3293",
    ],
    {
      stdio: "inherit",
      env: {
        HOME: process.env.HOME,
        PATH: process.env.PATH,
        VERCEL: "",
        BITCADE_ORIGIN: root,
        BITCADE_DATA: dir,
        BITCADE_POSTGRES: postgres ? "1" : "0",
        DATABASE_URL: postgres
          ? "postgres://postgres@127.0.0.1:5467/postgres"
          : "",
        SLOPCADE_PAUSED: paused ? "1" : "0",
        SLOPCADE_REHEARSAL: "1",
        RESEND_API_KEY: "",
        BITCADE_TEST_MAIL: "",
      },
    },
  );
  await expect
    .poll(
      async () => {
        if (server.exitCode !== null) throw Error("Server stopped");
        return (await fetch(root).catch(() => null))?.status;
      },
      { timeout: 20000 },
    )
    .toBe(200);
  const state = await (await fetch(root + "/api")).json();
  assert.equal(state.paused, paused);
  assert.equal(state.rehearsal, !paused);
  assert.ok(
    !state.games.some(
      (g) => g.pick === "drive" || g.title === "Overdrive City",
    ),
  );
  return state;
}
try {
  await socket.start();
  browser = await chromium.launch();
  for (const postgres of [false, true]) {
    const state = await start(postgres, false);
    const p = await browser.newPage();
    p.setDefaultTimeout(9000);
    const errs = [];
    p.on("pageerror", (e) => errs.push(e.name));
    const post = async (data) =>
      p.request.post(root + "/api", { headers: { origin: root }, data });
    const account = { name: "maker", password: randomUUID() };
    const signup = { action: "signup", ...account };
    const publish = {
      action: "publish",
      world: 1,
      mode: 0,
      speed: 2,
      title: "Original",
      description: "Tap to jump.",
    };
    const accepted = "2026-12-22-loopbadger";
    assert.equal((await post(signup)).status(), 403);
    assert.equal(
      (await post({ ...signup, accepted: "2026-12-22" })).status(),
      403,
    );
    for (const name of ["LoopBadger", "LOOPBADGER_Jam"]) {
      const reserved = await post({ ...signup, name, accepted });
      assert.equal(reserved.status(), 400);
      assert.match((await reserved.json()).error, /reserved/);
    }
    await p.goto(root + "/#Browse");
    await p.getByRole("button", { name: "Sign up", exact: true }).click();
    const dialog = p.locator("dialog");
    await dialog.getByLabel("Handle").fill(account.name);
    await dialog.getByLabel("Password", { exact: true }).fill(account.password);
    await dialog.getByRole("button", { name: "Create account" }).click();
    await expect(dialog).toBeVisible();
    await dialog.locator("[name=accepted]").check();
    await dialog.getByRole("button", { name: "Create account" }).click();
    await expect(dialog).toBeHidden();
    assert.equal((await post(publish)).status(), 403);
    const made = await post({ ...publish, accepted });
    assert.equal(made.status(), 200);
    const game = (await made.json()).id;
    const comment = { action: "post", id: game, body: "Test" };
    assert.equal((await post({ ...comment, accepted: true })).status(), 403);
    assert.equal((await post({ ...comment, accepted })).status(), 200);
    const sql =
      "SELECT kind,account,version,item FROM arcade_acceptance ORDER BY kind";
    const receipts = postgres
      ? (await pg.query(sql)).rows
      : db.prepare(sql).all();
    assert.deepEqual(
      receipts.map((r) => r.kind),
      ["game", "post", "signup"],
    );
    assert.ok(
      receipts.every((r) => r.account === "maker" && r.version === accepted),
    );
    assert.equal(receipts[0].item, String(game));
    const prior = `INSERT INTO games VALUES(911,'Overdrive City','old','bitcade',1,0,2,'old');
    INSERT INTO game_categories VALUES(911,'worlds','drive');
    INSERT INTO listings VALUES(911,'https://appleweiping.github.io/overdrive-city/','');`;
    if (postgres) await pg.exec(prior);
    else db.exec(prior);
    if (postgres)
      await pg.exec(
        "ALTER TABLE arcade_acceptance ADD CONSTRAINT blockreceipt CHECK (false) NOT VALID",
      );
    else
      db.exec(
        "CREATE TRIGGER blockreceipt BEFORE INSERT ON arcade_acceptance BEGIN SELECT RAISE(ABORT, 'test'); END;",
      );
    for (const body of [
      { ...publish, title: "Rollback" },
      { ...comment, body: "Rollback" },
      { ...signup, name: "rollback" },
    ]) {
      assert.equal((await post({ ...body, accepted })).status(), 503);
    }
    for (const check of [
      "SELECT id FROM games WHERE title='Rollback'",
      "SELECT id FROM posts WHERE body='Rollback'",
      "SELECT name FROM users WHERE name='rollback'",
    ]) {
      const rows = postgres
        ? (await pg.query(check)).rows
        : db.prepare(check).all();
      assert.equal(rows.length, 0);
    }
    if (postgres)
      await pg.exec(
        "ALTER TABLE arcade_acceptance DROP CONSTRAINT blockreceipt",
      );
    else db.exec("DROP TRIGGER blockreceipt");
    const next = await start(postgres, true);
    assert.equal(next.games.length, state.games.length + 1);
    assert.ok(next.games.some((g) => g.id === game));
    if (!postgres) assert.ok(next.games.some((g) => g.link));
    for (const body of [
      signup,
      publish,
      comment,
      { ...comment, parent: 1 },
      { ...publish, html: "hello" },
      { ...publish, link: "https://example.org" },
    ]) {
      assert.equal((await post({ ...body, accepted })).status(), 403);
    }
    assert.equal((await post({ action: "logout" })).status(), 200);
    assert.equal((await post({ action: "login", ...account })).status(), 200);
    assert.equal((await post({ action: "report", id: game })).status(), 200);
    assert.equal((await post({ action: "play", id: game })).status(), 200);
    await post({ action: "logout" });
    await p.setViewportSize({ width: 320, height: 568 });
    for (const path of ["privacy", "remove", "terms", "dmca"]) {
      const resp = await p.goto(root + "/" + path);
      assert.equal(resp.status(), 200);
      await expect(p).toHaveTitle(/LoopBadger$/);
      await expect(p.locator("main")).not.toContainText(/Slopcade/i);
      await expect(
        p.getByRole("link", { name: "← LoopBadger" }),
      ).toHaveAttribute("href", "/#Browse");
      if (path === "terms")
        await expect(
          p.getByRole("link", { name: "appeal a decision" }),
        ).toHaveAttribute("href", /^mailto:.+\?subject=LoopBadger%20appeal$/);
      if (path === "remove")
        await expect(
          p.locator("a[href*='subject=Urgent%20LoopBadger%20removal']"),
        ).toBeVisible();
      await expect(p.locator("main h1")).toBeVisible();
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      if (!postgres)
        await p.screenshot({ path: dir + "/" + path + ".png", fullPage: true });
      await expect(p.locator("a[href^='mailto:']").first()).toBeVisible();
    }
    assert.equal((await fetch(root + "/picks/drive.jpg")).status, 404);
    await p.goto(root + "/#Jam");
    await expect(p.getByText("Submissions are paused")).toBeVisible();
    await p.goto(root + "/#Discover");
    await expect(p.locator(".reels")).toBeVisible();
    await expect(p.locator("nav .brand")).toHaveText("LoopBadger");
    for (const [rel, asset] of [
      ["icon", "/loopbadger.svg"],
      ["apple-touch-icon", "/loopbadger-apple.png"],
    ]) {
      await expect(p.locator(`link[rel="${rel}"]`)).toHaveAttribute(
        "href",
        asset,
      );
      assert.equal((await fetch(root + asset)).status, 200);
    }
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [568, 320],
      [1280, 900],
    ]) {
      await p.setViewportSize({ width, height });
      await expect(p.locator("footer [href='/privacy']")).toBeInViewport({
        ratio: 0.99,
      });
      await expect(p.locator("nav [href='/remove']")).toBeInViewport({
        ratio: 0.99,
      });
      await expect(
        p.getByRole("button", { name: "Log in", exact: true }),
      ).toBeInViewport();
      assert.ok(
        await p.evaluate(
          () =>
            document.documentElement.scrollWidth <= innerWidth &&
            document.documentElement.scrollHeight <= innerHeight,
        ),
      );
      if (height < 400)
        assert.ok(
          await p.evaluate(
            () =>
              document.querySelector(".upNext").getBoundingClientRect().right <=
              document.querySelector("footer").getBoundingClientRect().left,
          ),
        );
      if (!postgres)
        await p.screenshot({ path: dir + "/paused" + width + ".png" });
    }
    await p.goto(root + "/#game/" + game);
    await expect(p.locator("#discussion")).toBeVisible();
    await expect(p.locator("textarea")).toHaveCount(0);
    await p.getByRole("button", { name: "Report game", exact: true }).click();
    await expect(p).toHaveURL(root + "/remove");
    await p.goBack();
    await p
      .getByRole("button", { name: "Report comment", exact: true })
      .click();
    await expect(p).toHaveURL(root + "/remove");
    assert.deepEqual(errs, []);
    await p.close();
    console.log(
      "Passed",
      postgres ? "PostgreSQL" : "SQLite",
      "rehearsal and pause",
      dir,
    );
  }
} finally {
  await browser?.close();
  await stop();
  db.close();
  await socket.stop();
  await pg.close();
}
