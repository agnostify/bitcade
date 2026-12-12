// Run after npm run build. Optional argument: the previous Sprint file for
// a byte-for-byte release check against an isolated local listing.
import { chromium, expect } from "@playwright/test";
import { DatabaseSync } from "node:sqlite";
import { spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";

mkdirSync("test-results", { recursive: true });
const dir = mkdtempSync("test-results/discovery-");
const port = "3278";
const root = "http://127.0.0.1:" + port;
const release = readFileSync("app/api/releases/toppleverse.html", "utf8");
const sha = (html) => createHash("sha256").update(html).digest("hex");
assert.equal(
  sha(release),
  "7f844e3f5cbde3f764511b70680d7559c10c4a93c4b33ea433e67c50504f2a91",
);
const previous =
  process.argv[2] && readFileSync(process.argv[2], "utf8").trim();
if (previous)
  assert.equal(
    sha(previous),
    "8332f781fcd1de096bbe1959af9aba502c7ca23df3a0048a49beac5939872853",
  );
const plain = "<title>Plain</title><button>Test</button>";
const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", port],
  {
    stdio: "inherit",
    env: {
      PATH: process.env.PATH,
      HOME: process.env.HOME,
      BITCADE_ORIGIN: root,
      BITCADE_DATA: dir,
      BITCADE_POSTGRES: "0",
      BITCADE_BETA: "0",
      VERCEL: "",
      DATABASE_URL: "",
      RESEND_API_KEY: "",
      BITCADE_TEST_MAIL: "",
    },
  },
);
let db, b;
try {
  const catalog = async () => (await (await fetch(root + "/api")).json()).games;
  const file = async (id) =>
    (await (await fetch(root + "/api/game?id=" + id)).json()).html;
  await expect
    .poll(async () => (await catalog().catch(() => [])).length, {
      timeout: 15000,
    })
    .toBe(6);
  db = new DatabaseSync(dir + "/arcade.sqlite");
  const add = db.prepare("INSERT INTO games VALUES(?,?,?,?,1,0,2,?)");
  add.run(7, "Earlier", "Go", "maker", previous || plain);
  add.run(8, "Toppleverse", "Test controls", "toppleverse", previous || plain);
  db.exec(
    "INSERT INTO game_options VALUES(8,1,1); INSERT INTO likes VALUES(8,'fan'); INSERT INTO scores VALUES(8,'fan',57,1,57);",
  );
  const expected = previous ? release : plain;
  assert.equal(sha(await file(8)), sha(expected));
  assert.equal(sha(await file(7)), sha(previous || plain));
  const legacy = await (
    await fetch(root + "/api?id=8", {
      method: "POST",
      headers: { origin: root, "content-type": "application/json" },
      body: JSON.stringify({ action: "play", id: 8 }),
    })
  ).json();
  assert.equal(sha(legacy.html), sha(expected));
  assert.equal(legacy.games.find((g) => g.id === 8).likes, 1);
  assert.equal(
    db.prepare("SELECT best FROM scores WHERE game=8").get().best,
    57,
  );
  assert.equal(
    sha(db.prepare("SELECT html FROM games WHERE id=8").get().html),
    sha(previous || plain),
  );
  db.exec("UPDATE games SET author='another' WHERE id=8");
  assert.equal(sha(await file(8)), sha(previous || plain));
  db.exec(
    "UPDATE games SET author='toppleverse',html='future version' WHERE id=8",
  );
  assert.equal(await file(8), "future version");
  db.prepare("UPDATE games SET html=? WHERE id=8").run(previous || plain);
  db.exec("INSERT INTO hidden VALUES(8,0)");
  assert.equal((await fetch(root + "/api/game?id=8")).status, 404);
  assert(!(await catalog()).some((g) => g.id === 8));
  db.exec("DELETE FROM hidden WHERE game=8");
  console.log(
    "Passed file identity, visibility, both play paths, preserved scores and original file",
    previous ? "with previous Sprint" : "with stand-in",
  );
  b = await chromium.launch({ channel: "chromium", args: ["--enable-gpu"] });
  const p = await b.newPage();
  const errors = [];
  await p.addInitScript(() =>
    window.addEventListener("message", (e) => {
      if (e.data?.type === "bitcade:score") window.receivedScore = e.data.score;
    }),
  );
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(12000);
  const button = (name) => p.getByRole("button", { name, exact: true });
  const home = async () => {
    await p.goto(root + "/#Discover");
    await p.locator(".invite").waitFor();
  };
  await home();
  const headline = p.locator(".hero h1");
  await expect(headline).toHaveText("Toppleverse");
  await expect(p.locator(".hero .badge")).toContainText("@toppleverse");
  await expect(p.locator(".hero")).toHaveCSS(
    "background-image",
    /toppleverse\.webp/,
  );
  assert.equal((await fetch(root + "/toppleverse.webp")).status, 200);
  for (const width of [1440, 1024, 780, 390, 320]) {
    await p.setViewportSize({ width, height: width >= 1024 ? 900 : 844 });
    await p.evaluate(() => document.fonts.ready);
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "overflow at " + width,
    );
    await expect(button("Upload your game")).toBeInViewport();
    if (width === 1440 || width === 390)
      await p.screenshot({ path: "test-results/discovery-" + width + ".png" });
  }
  await p.setViewportSize({ width: 1280, height: 840 });
  await button("Next game").click();
  await expect(headline).toHaveText("Earlier");
  await button("Next game").click();
  await expect(headline).toHaveText("Skybound");
  await button("Previous game").click();
  await button("Previous game").click();
  await button("Play now").click();
  await p.waitForURL("**/#game/8/play");
  if (previous) {
    const frame = p.frameLocator("iframe").first();
    await frame.locator("#play").waitFor();
    await frame.locator("#play").click();
    await p.keyboard.down("f");
    await p.keyboard.down("Shift");
    await p.keyboard.down("w");
    await expect
      .poll(() => p.evaluate(() => window.receivedScore || 0), {
        timeout: 8000,
      })
      .toBeGreaterThan(0);
    await p.keyboard.up("w");
    await p.keyboard.up("Shift");
    await p.keyboard.up("f");
  }
  await home();
  await p.getByText("Link a game", { exact: true }).click();
  await p.getByLabel("Game or store page").waitFor();
  await home();
  await p.getByText("Build in Studio", { exact: true }).click();
  await p.locator(".studio").waitFor();
  await home();
  await p.getByText("Enter the jam", { exact: true }).click();
  await p.locator(".challenge").waitFor();
  await home();
  const pick = async (name, html) => {
    const chosen = p.waitForEvent("filechooser");
    await button("Upload your game").focus();
    await p.keyboard.press("Enter");
    await (
      await chosen
    ).setFiles({ name, mimeType: "text/html", buffer: Buffer.from(html) });
  };
  await pick("sample.html", "<title>Sample</title><button>Jump</button>");
  await expect(p.getByLabel("Game title", { exact: true })).toHaveValue(
    "Sample",
  );
  await expect(p.locator("iframe")).toHaveCount(0);
  await button("Preview").click();
  await p.frameLocator("iframe").first().getByText("Jump").waitFor();
  await home();
  await pick("empty.html", "");
  await p.locator(".dropzone [role=alert]").waitFor();
  await home();
  const drag = await p.evaluateHandle(() => {
    const d = new DataTransfer();
    d.items.add(
      new File(
        ["<title>Jump Fest</title><button>Try it</button>"],
        "jump.html",
        { type: "text/html" },
      ),
    );
    return d;
  });
  await p.locator(".invite").dispatchEvent("drop", { dataTransfer: drag });
  await expect(p.getByLabel("Game title", { exact: true })).toHaveValue(
    "Jump Fest",
  );
  await p.getByLabel("Description and controls").fill("Tap once.");
  assert.equal((await catalog()).length, 8);
  await button("Sign up to publish").click();
  const dialog = p.locator("dialog");
  await dialog.getByLabel("Handle").fill("gamefan");
  await dialog.getByLabel("Password").fill(randomUUID());
  await dialog.getByText("Create account").click();
  await button("Publish game").click();
  await p.waitForURL("**/#game/9");
  await button("Copy game link").waitFor();
  await home();
  await expect(headline).toHaveText("Jump Fest");
  await expect(p.locator(".badge")).toContainText("@gamefan");
  await expect(p.locator('nav a[href="#Profile"]')).toContainText("100 XP");
  add.run(10, "A".repeat(40), "B".repeat(200), "longcreatorname", plain);
  await p.reload();
  await expect(headline).toHaveText("A".repeat(40));
  await expect(p.locator(".slides .dot")).toHaveCount(9);
  await p.setViewportSize({ width: 320, height: 730 });
  assert(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  await p.getByLabel("Search games").fill("Earlier");
  await expect(p.locator(".invite")).toHaveCount(0);
  await expect(p.locator(".card")).toHaveCount(1);
  assert.deepEqual(errors, []);
  console.log(
    "Passed responsive discovery, carousel, play, shortcuts, preview, retry, guest signup, first feature, 100 XP and search",
  );
} finally {
  await b?.close();
  db?.close();
  server.kill();
}
