// All browser traffic is local. For --postgres build with the cartridge origin set.
// The extra build uses a loopback database and the real offline cartridge files.
import { chromium, expect } from "@playwright/test";
import { zipSync, strToU8 } from "fflate";
import { randomUUID } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import assert from "node:assert/strict";
import postgres from "postgres";

const pg = process.argv.includes("--postgres");
const port = pg ? 3263 : 3262;
const local = "http://127.0.0.1:" + port;
const origin = pg ? "https://slopcade.agnostify.com" : local;
const cartridge = "https://bitcade-cartridge.vercel.app";
mkdirSync("test-results", { recursive: true });
const dir = mkdtempSync("test-results/submission-");
let container,
  db,
  browser,
  server,
  databaseUrl = "";
const docker = (...args) =>
  execFileSync("docker", args, {
    encoding: "utf8",
    env: { ...process.env, POSTGRES_PASSWORD: password },
  }).trim();
const password = randomUUID();
const sql = async (text) => (pg ? db.unsafe(text).simple() : db.exec(text));
try {
  // PGlite multiplexes one connection and cannot reliably exercise parallel
  // writes. Use only an isolated local Postgres image already on this host.
  if (pg) {
    container = docker(
      "run",
      "--pull=never",
      "--rm",
      "-d",
      "--tmpfs",
      "/var/lib/postgresql/data",
      "-e",
      "POSTGRES_PASSWORD",
      "-p",
      "127.0.0.1::5432",
      "postgres:16-alpine",
    );
    const binding = docker("port", container, "5432/tcp");
    assert.match(binding, /^127\.0\.0\.1:\d+$/);
    databaseUrl =
      "postgres://postgres:" + password + "@" + binding + "/postgres";
    db = postgres(databaseUrl, { max: 1, onnotice: () => {} });
    for (let i = 0; i < 80; i++) {
      try {
        await db.unsafe("SELECT 1");
        break;
      } catch {
        await new Promise((r) => setTimeout(r, 200));
      }
    }
  } else db = new DatabaseSync(dir + "/arcade.sqlite");
  await sql("CREATE TABLE bitcade_v4(version INTEGER PRIMARY KEY)");
  server = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      String(port),
    ],
    {
      stdio: "inherit",
      env: {
        PATH: process.env.PATH,
        HOME: process.env.HOME,
        BITCADE_ORIGIN: origin,
        BITCADE_TEST_STARTERS: "1",
        BITCADE_DATA: dir,
        BITCADE_POSTGRES: pg ? "1" : "0",
        DATABASE_URL: databaseUrl,
        RESEND_API_KEY: "",
        BITCADE_TEST_MAIL: "",
        VERCEL: "",
      },
    },
  );
  for (let i = 0; i < 90; i++) {
    if (server.exitCode !== null) throw Error("Port unavailable");
    if (await fetch(local).catch(() => null)) break;
    await new Promise((r) => setTimeout(r, 300));
  }
  const state = async () => (await fetch(local + "/api")).json();
  assert.equal(
    (await state()).uploads,
    true,
    "Build with NEXT_PUBLIC_PLAYER_ORIGIN for --postgres",
  );
  browser = await chromium.launch();
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(12500);
  const button = (name) => p.getByRole("button", { name, exact: true });
  const game = p.getByLabel("Game file", { exact: true });
  const title = p.getByLabel("Game title", { exact: true });
  const controls = p.getByLabel("Description and controls");
  const alert = p.locator("main [role=alert]");
  const post = async (data, status = 200) => {
    const response = await p.evaluate(async (body) => {
      const r = await fetch("/api", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      return { status: r.status, body: await r.json() };
    }, data);
    assert.equal(response.status, status, response.body.error);
    return response.body;
  };
  const zip = (files) =>
    game.setInputFiles({
      name: "toy.zip",
      mimeType: "application/zip",
      buffer: Buffer.from(zipSync(files)),
    });
  const sendFile = (name, content) =>
    game.setInputFiles({
      name,
      mimeType: "text/html",
      buffer: Buffer.from(content),
    });
  const fit = async () =>
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  const headers = Object.fromEntries(
    JSON.parse(
      readFileSync("cartridge/vercel.json", "utf8"),
    ).headers[0].headers.map((h) => [h.key, h.value]),
  );
  let externalVisits = 0;
  await p.context().route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin === local) return route.continue();
    if (pg && url.origin === origin) {
      const response = await route.fetch({
        url: local + url.pathname + url.search,
        headers: { ...(await route.request().allHeaders()), origin },
        maxRedirects: 0,
      });
      return route.fulfill({ response });
    }
    if (url.origin === cartridge)
      return route.fulfill({
        headers,
        contentType: "text/html",
        body: readFileSync("cartridge/index.html", "utf8"),
      });
    if (url.origin === "https://example.org") {
      ++externalVisits;
      return route.fulfill({
        contentType: "text/html",
        body: "<h1>Sample store</h1>",
      });
    }
    return route.abort();
  });
  await p.goto(origin + "/#Create", { waitUntil: "networkidle" });
  await button("Upload").click();
  await expect(button("Choose game file")).toBeVisible();
  await expect(p.getByText("Cover world")).toHaveCount(0);
  await expect(title).toHaveCount(0);
  await sendFile("blank.html", "  ");
  await expect(alert).toContainText("empty");
  await sendFile("huge.html", " ".repeat(1000001));
  await expect(alert).toContainText("1 MB");
  await sendFile("broken.zip", "oops");
  await expect(alert).toContainText("ZIP");
  await zip({ "README.txt": strToU8("Missing game") });
  await expect(alert).toContainText("one index.html");
  await zip({ "index.html": strToU8('<script src="lost.js"></script>') });
  await expect(alert).toContainText("lost.js");
  await zip({
    "index.html": strToU8("<canvas></canvas>"),
    "large.png": new Uint8Array(1000001),
  });
  await expect(alert).toContainText("1 MB");
  await zip({
    "index.html": strToU8("<canvas></canvas>"),
    "code.wasm": new Uint8Array(64),
  });
  await expect(alert).toContainText("Link");
  for (const extra of ["levels.json", "extra.js"]) {
    await zip({
      "index.html": strToU8("<canvas></canvas>"),
      [extra]: strToU8("{}"),
    });
    await expect(alert).toContainText("Link");
  }
  for (const code of [
    "fetch('levels.json')",
    "window.fetch('levels.json')",
    "new XMLHttpRequest()",
    "import('./next.js')",
  ]) {
    await zip({ "index.html": strToU8("<script>" + code + "</script>") });
    await expect(alert).toContainText("Link");
  }
  const embedded =
    "data:image/png;base64," + readFileSync("public/1.png").toString("base64");
  await sendFile(
    "responsive.html",
    '<title>Responsive</title><img srcset="' +
      embedded +
      ", " +
      embedded +
      ' 2x">',
  );
  await expect(title).toHaveValue("Responsive");
  const both = p.getByRole("radio", { name: "Desktop and mobile" });
  const desktop = p.getByRole("radio", { name: "Desktop only" });
  await both.check();
  await sendFile(
    "replacement.html",
    "<title>Replacement</title><button>Play</button>",
  );
  await expect(title).toHaveValue("Replacement");
  await expect(desktop).toBeChecked();
  await sendFile(
    "responsive.html",
    '<title>Responsive</title><img srcset="' +
      embedded +
      ", " +
      embedded +
      ' 2x">',
  );
  await expect(title).toHaveValue("Responsive");
  await button("Preview").click();
  await expect
    .poll(() =>
      p
        .frameLocator("iframe")
        .locator("img")
        .evaluate((img) => img.naturalWidth),
    )
    .toBeGreaterThan(0);
  await button("Close preview").click();
  await sendFile(
    "missing.html",
    '<img srcset="' + embedded + ' 1x, missing.png 2x">',
  );
  await expect(alert).toContainText("ZIP");
  await zip({
    "dist/index.html": strToU8(
      '<picture><source srcset="/art/missing.png 2x"></picture>',
    ),
  });
  await expect(alert).toContainText("art/missing.png");
  const archive = zipSync({
    "__MACOSX/._index.html": strToU8("skip"),
    "demo/index.html": strToU8(
      '<title>Tap Toy</title><link rel="stylesheet" href="styles/main.css"><script defer src="/assets/play.js"></script><button>Tap here</button><img src="dot.png"><picture><source srcset="/art/hero\u00a0wide.png 1x, dot.png 2x"><img id="responsive"></picture>',
    ),
    "demo/assets/play.js": strToU8(
      'const cache={fetch:()=> "dot"}; const sprite=new Image();sprite.id="sprite";sprite.src="/art/"+"hero%C2%A0wide.png";document.body.append(sprite);const copy=new Image();copy.id="copy";copy.src=cache.fetch()+".png";document.body.append(copy);const music=new Audio("ding.wav");music.id="music";document.body.append(music);const b=document.querySelector("button");b.onclick=()=>{b.textContent="You win";parent.postMessage({type:"slopcade:score",score:7},"*")}',
    ),
    "demo/styles/main.css": strToU8(
      "button{color:rgb(12, 34, 56);background-image:url(../dot.png)}",
    ),
    "demo/favicon.png": readFileSync("public/0.png"),
    "demo/art/hero\u00a0wide.png": readFileSync("public/1.png"),
    "demo/ding.wav": strToU8("RIFF"),
    "demo/manifest.json": strToU8("{}"),
    "demo/service-worker.js": strToU8("// Optional offline support"),
    // A single 400 KB sprite fits once. Embedding it in both the page
    // and the runtime map would exceed the packed size limit.
    "demo/dot.png": Buffer.concat([
      readFileSync("public/2.png"),
      Buffer.alloc(375000),
    ]),
  });
  const drop = await p.evaluateHandle(
    (bytes) => {
      const dt = new DataTransfer();
      dt.items.add(
        new File([new Uint8Array(bytes)], "toy.zip", {
          type: "application/zip",
        }),
      );
      return dt;
    },
    [...archive],
  );
  await p.locator(".dropzone").dispatchEvent("drop", { dataTransfer: drop });
  await expect(title).toHaveValue("Tap Toy");
  await expect(alert).toHaveCount(0);
  await controls.fill("Tap the button to win.");
  await button("Preview").click();
  const frame = p.frameLocator("iframe");
  await expect(frame.locator("button")).toHaveCSS("color", "rgb(12, 34, 56)");
  const background = await frame
    .locator("button")
    .evaluate((el) =>
      getComputedStyle(el).backgroundImage.startsWith('url("data:image/png;'),
    );
  assert.equal(background, true);
  await expect
    .poll(() =>
      frame.locator("#responsive").evaluate((img) => img.naturalWidth),
    )
    .toBeGreaterThan(0);
  await expect(frame.locator("source")).toHaveAttribute(
    "srcset",
    /^data:image\/png;.* 1x, data:image\/png;.* 2x$/,
  );
  await expect
    .poll(() =>
      frame.locator("img:not([id])").evaluate((img) => img.naturalWidth),
    )
    .toBeGreaterThan(0);
  await expect
    .poll(() => frame.locator("#sprite").evaluate((img) => img.naturalWidth))
    .toBeGreaterThan(0);
  await expect
    .poll(() => frame.locator("#copy").evaluate((img) => img.naturalWidth))
    .toBeGreaterThan(0);
  await expect(frame.locator("#music")).toHaveAttribute(
    "src",
    /^data:audio\/wav/,
  );
  await frame.locator("button").click();
  await expect(p.getByText("Score received · 7")).toBeVisible();
  await button("Close preview").click();
  await button("Shuffle").click();
  await p
    .getByLabel("Cover image", { exact: true })
    .setInputFiles("public/0.png");
  await expect(p.getByAltText("Cover preview")).toHaveAttribute(
    "src",
    /^data:image\/jpeg/,
  );
  await button("Sign up to publish").click();
  const dialog = p.locator("dialog");
  await dialog.getByLabel("Handle").fill("quartz");
  await dialog.getByLabel("Password").fill(randomUUID());
  await dialog.getByText("Create account").click();
  await expect(title).toHaveValue("Tap Toy");
  await expect(controls).toHaveValue("Tap the button to win.");
  await p.route(
    "**/api?*",
    (r) => r.fulfill({ status: 503, json: { error: "Try once more" } }),
    { times: 1 },
  );
  await button("Publish game").click();
  await expect(alert).toHaveText("Try once more");
  assert.equal((await state()).games.length, 6);
  await button("Publish game").click();
  await p.getByRole("heading", { name: "Tap Toy" }).waitFor();
  const id = Number(new URL(p.url()).hash.split("/")[1]);
  const item = (await state()).games.find((g) => g.id === id);
  const packed = (await (await fetch(local + "/api/game?id=" + id)).json())
    .html;
  assert(
    Buffer.byteLength(packed) > 500000 && Buffer.byteLength(packed) < 700000,
  );
  assert.equal(item.mobile, 0);
  for (const hash of ["Discover/" + id, "game/" + id + "/play"]) {
    await p.goto(origin + "/#" + hash);
    await expect(p.locator("#publishedGame")).toHaveText("Tap Toy");
    await expect(p.locator(".deviceSummary .deviceLabel")).toContainText(
      "Desktop only",
    );
    await expect(p.locator("iframe,.feed")).toHaveCount(0);
    assert.equal((await state()).games.find((g) => g.id === id).players, 0);
  }
  await button("Change devices").click();
  await both.check();
  await button("Cancel").click();
  await expect(p.locator(".deviceSummary .deviceLabel")).toContainText(
    "Desktop only",
  );
  await button("Change devices").click();
  await both.check();
  await button("Save changes").click();
  await expect(p.getByText("Device support updated.")).toBeVisible();
  await expect(p.locator(".deviceSummary .deviceLabel")).toContainText(
    "Desktop and mobile",
  );
  assert.equal((await state()).games.find((g) => g.id === id).mobile, 1);
  assert.equal(item.customCover, 1);
  assert.equal(item.boards, 1);
  assert.equal(item.cover, undefined);
  const image = await fetch(local + "/api/cover?id=" + id);
  assert.equal(image.headers.get("content-type"), "image/jpeg");
  assert.ok((await image.arrayBuffer()).byteLength > 200);
  await button("Play now").click();
  await frame.getByText("Tap here").click();
  await expect(frame.getByText("You win")).toBeVisible();
  await expect(p.locator(".soloBest")).toContainText("Saved");
  await expect(p.locator(".soloBest b")).toHaveText("7");
  console.log(
    "Passed ZIP drop, assets, preview scoring, signup, retry, cover, public play and saved score",
  );
  await p.setViewportSize({ width: 390, height: 844 });
  await p.goto(origin + "/#Jam");
  await button("Link").focus();
  await p.keyboard.press("Enter");
  const link = p.getByLabel("Game or store page");
  await link.fill("invalid");
  await expect(alert).toContainText("https://");
  await link.fill("https://example.org/play?g=3");
  await expect(p.locator(".challenge")).toContainText(
    "find your game in Browse",
  );
  await expect(p.locator(".deviceHint")).toContainText(
    "won’t appear in Discover (For You)",
  );
  await title.fill("Another planet");
  await controls.fill("A puzzle game on desktop.");
  await fit();
  await p.screenshot({ path: dir + "/link.png", fullPage: true });
  await button("Publish game").focus();
  await p.keyboard.press("Enter");
  await p.getByRole("heading", { name: "Another planet" }).waitFor();
  const other = Number(new URL(p.url()).hash.split("/")[1]);
  const published = (await state()).games.find((g) => g.id === other);
  assert.equal(published.jam, 1);
  assert.equal(published.mobile, 0);
  const enable = { action: "devices", id: other, mobile: true };
  await post(enable);
  assert.equal((await state()).games.find((g) => g.id === other).mobile, 1);
  await post({ ...enable, mobile: false, boards: true, duels: true });
  const updated = (await state()).games.find((g) => g.id === other);
  assert.equal(updated.mobile + updated.duels + updated.boards, 0);
  assert.equal(published.link, "https://example.org/play?g=3");
  assert.equal(published.duels + published.boards, 0);
  await p.goto(origin + "/#game/" + other + "/play", {
    waitUntil: "networkidle",
  });
  await expect(p.locator("iframe,canvas")).toHaveCount(0);
  await expect(p.locator(".externalGame")).toContainText("example.org");
  await fit();
  assert.equal(externalVisits, 0);
  assert.equal((await state()).games.find((g) => g.id === other).players, 0);
  const [tab] = await Promise.all([
    p.waitForEvent("popup"),
    p.getByText("Open game page").click(),
  ]);
  await expect(tab.getByText("Sample store")).toBeVisible();
  await tab.close();
  await expect
    .poll(async () => (await state()).games.find((g) => g.id === other).players)
    .toBe(1);
  assert.equal((await fetch(local + "/api/game?id=" + other)).status, 404);
  await post({ action: "settings", id: other, boards: true, duels: true }, 403);
  await post({ action: "arena", id: other, op: "board" }, 404);
  assert.equal(
    (await post({ action: "post", id: other, body: "Nice!" })).posts[0].body,
    "Nice!",
  );
  if (!pg) {
    const details = {
      action: "publish",
      title: "Invalid",
      description: "Test",
      world: 2,
      mode: 1,
      speed: 3,
      kind: "link",
    };
    for (const link of [
      "",
      "http://example.org",
      "data:text/plain,bad",
      "https://user@example.org",
    ])
      await post({ ...details, link }, 400);
    await post(
      { ...details, link: "https://example.org/", html: "<canvas>" },
      400,
    );
    await post({ ...details, link: "https://example.org/", cover: "bad" }, 400);
  }
  await sql("INSERT INTO hidden VALUES(" + id + ",0)");
  await post({ action: "devices", id, mobile: false }, 404);
  assert.equal((await fetch(local + "/api/cover?id=" + id)).status, 404);
  assert.equal((await state()).games.length, 7);
  assert.deepEqual(errors, []);
  console.log(
    "Passed link, explicit visit, discussion, moderation and database upgrade",
    pg ? "Postgres" : "SQLite",
  );
} finally {
  await browser?.close();
  server?.kill();
  if (pg) await db?.end({ timeout: 1 });
  else db?.close();
  if (container) docker("stop", "-t", "2", container);
}
