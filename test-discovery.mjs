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
      BITCADE_TEST_STARTERS: "1",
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
  const legacyCatalog = await catalog();
  assert.deepEqual(
    legacyCatalog.filter((g) => !g.mobile).map((g) => g.id),
    [8, 7],
  );
  // Simulate the two publishers confirming these test files support touch.
  db.exec("INSERT INTO game_devices VALUES(7,1),(8,1)");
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
  const memberContext = await b.newContext();
  const p = await memberContext.newPage();
  const errors = [];
  await p.addInitScript(() =>
    window.addEventListener("message", (e) => {
      if (e.data?.type === "bitcade:score") window.receivedScore = e.data.score;
    }),
  );
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(12000);
  const button = (name) => p.getByRole("button", { name, exact: true });
  const headline = p.locator(".feed h1");
  const home = async () => {
    // Playing in the feed no longer navigates away from #Discover.
    await p.goto("about:blank");
    await p.goto(root + "/#Discover");
    await expect(headline).toHaveText("Skybound");
    await expect(p.locator(".reel:not([inert]) .maker")).toHaveText(
      "SlopCrate",
    );
  };
  const next = async (name) => {
    await button("Next game").click();
    await expect(headline).toHaveText(name);
    await expect
      .poll(() =>
        p
          .locator(".reels")
          .evaluate((el) =>
            Math.abs(
              el.scrollTop / el.clientHeight -
                Math.round(el.scrollTop / el.clientHeight),
            ),
          ),
      )
      .toBeLessThan(0.005);
  };
  const addGame = async (method) => {
    await p.getByRole("link", { name: "Add game", exact: true }).click();
    if (method) await button(method).click();
  };
  // A centered falling block must visibly meet the player at the instant
  // the game ends or the first point is awarded, even on a tall phone.
  const gaps = [];
  for (const [id, name] of [
    [2, "Starfall"],
    [3, "Slime Grove"],
  ]) {
    const tall = await b.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    const start = new Date("2026-01-01T00:00:00Z");
    await tall.clock.install({ time: start });
    await tall.goto(root + "/?src=share#game/" + id + "/play");
    await expect(tall.locator(".feed h1")).toHaveText(name);
    await tall.clock.pauseAt(new Date(start.getTime() + 60000));
    await tall.evaluate(() => {
      Math.random = () => 0.5;
      const ctx = CanvasRenderingContext2D.prototype;
      const fill = ctx.fillRect;
      const label = ctx.fillText;
      let bottom = -Infinity;
      let top;
      ctx.fillRect = function (x, y, w, h) {
        if (w === 14 && this.fillStyle === "#150d2d")
          bottom = Math.max(bottom, y + h);
        if (w === 18 && this.fillStyle === "#111121") top = y;
        return fill.call(this, x, y, w, h);
      };
      ctx.fillText = function (text, ...args) {
        if (
          !window.contact &&
          (text.includes("Tap to retry") || text.endsWith("• 1"))
        )
          window.contact = { text, gap: top - bottom };
        return label.call(this, text, ...args);
      };
    });
    await tall.getByRole("button", { name: "Play now" }).click();
    await tall.locator("canvas").waitFor();
    await tall.clock.runFor(1650);
    const contact = await tall.evaluate(() => window.contact);
    assert.match(contact?.text ?? "", id === 2 ? /Tap to retry/ : /• 1$/);
    gaps.push(Math.round(contact.gap * 10) / 10);
    await tall.close();
  }
  console.log("Portrait gaps at contact, dodge and catch", gaps);
  assert(
    gaps.every((gap) => gap <= 0 && gap > -6),
    "Falling blocks should touch the player at contact",
  );
  await home();
  for (const width of [1440, 1024, 780, 390, 320]) {
    await p.setViewportSize({ width, height: width >= 1024 ? 900 : 844 });
    await p.evaluate(() => document.fonts.ready);
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "overflow at " + width,
    );
    await expect(button("Play now")).toBeInViewport();
    await expect(button("Next game")).toBeInViewport();
    if (width === 1440 || width === 390)
      await p.screenshot({ path: dir + "/discovery-" + width + ".png" });
  }
  await p.setViewportSize({ width: 1280, height: 840 });
  // One input starts the run, without a game-page detour or another tap.
  await p.keyboard.press("Space");
  await p.locator("canvas").waitFor();
  await expect
    .poll(() =>
      p.locator("canvas").evaluate((c) => {
        const data = c
          .getContext("2d")
          .getImageData(0, 0, c.width, c.height).data;
        for (let i = 0; i < data.length; i += 4)
          if (data[i] === 255 && data[i + 1] === 56 && data[i + 2] === 88)
            return true;
        return false;
      }),
    )
    .toBe(true);
  await p.keyboard.press("ArrowUp");
  await expect(p.locator("canvas")).toBeFocused();
  await p.keyboard.press("ArrowDown");
  await expect(headline).toHaveText("Toppleverse");
  await expect(p.locator("canvas,iframe")).toHaveCount(0);
  await expect(p.locator(".reel:not([inert]) .maker")).toContainText(
    "@toppleverse",
  );
  await expect(p.locator(".reel:not([inert]) .scene")).toHaveCSS(
    "background-image",
    /toppleverse\.webp/,
  );
  assert.equal((await fetch(root + "/toppleverse.webp")).status, 200);
  await next("Earlier");
  await button("Previous game").click();
  await expect(headline).toHaveText("Toppleverse");
  await button("Play now").click();
  await p.locator("iframe").waitFor();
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
  // A copied link should highlight this game without loading it or
  // recording a launch for the recipient.
  await p.evaluate(() => {
    navigator.clipboard.writeText = async (text) => {
      window.copiedLink = text;
    };
  });
  await button("Copy game link").click();
  await expect(p.locator(".copyNote")).toHaveText("Link copied");
  const shared = await p.evaluate(() => window.copiedLink);

  const recipient = await b.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  let starts = 0;
  recipient.on("request", (request) => {
    if (
      request.url().includes("/api/game?") ||
      request.postDataJSON?.()?.action === "play"
    )
      starts++;
  });
  const stripped = new URL(shared);
  stripped.search = "";
  for (const link of [shared, stripped.href, root + "/#game/8/play"]) {
    await recipient.goto("about:blank");
    await recipient.goto(link);
    await expect(recipient.locator(".feed h1")).toHaveText("Toppleverse");
    await expect(recipient.locator("iframe,canvas")).toHaveCount(0);
    assert.equal(starts, 0);
  }
  assert.equal(shared, root + "/?src=share#Discover/8");
  const touch = await recipient.context().newCDPSession(recipient);
  const swipe = async (from, to) => {
    const step = (to - from) / 8;
    for (let i = 0; i <= 8; i++) {
      await touch.send("Input.dispatchTouchEvent", {
        type: i ? "touchMove" : "touchStart",
        touchPoints: [{ x: 155, y: from + i * step }],
      });
    }
    await touch.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
  };
  const swipeUp = () => swipe(630, 140);
  await swipeUp();
  await expect(recipient.locator(".feed h1")).toHaveText("Earlier");
  assert.equal(starts, 0);
  db.exec("INSERT INTO hidden VALUES(7,0)");
  await recipient.getByRole("button", { name: "Play now" }).tap();
  await expect(recipient.locator(".feed [role=alert]")).toContainText(
    "Game unavailable",
  );
  await expect(recipient.locator("iframe,canvas")).toHaveCount(0);
  db.exec("DELETE FROM hidden WHERE game=7");
  await recipient.goto(root);
  await expect(recipient.locator(".feed h1")).toHaveText("Skybound");
  // Even a full-screen flick moves one game, in both directions.
  const settledOn = async (name) => {
    await expect(recipient.locator(".feed h1")).toHaveText(name);
    await expect(
      recipient.locator('.reel[style*="scroll-snap-align"]'),
    ).toHaveCount(0);
  };
  await swipe(640, 40);
  await settledOn("Toppleverse");
  await swipe(640, 40);
  await settledOn("Earlier");
  await swipe(130, 730);
  await settledOn("Toppleverse");
  await swipe(130, 730);
  await settledOn("Skybound");
  await recipient.getByRole("button", { name: "Play now" }).tap();
  const run = await recipient.locator("canvas").elementHandle();
  // Drag more than half a screen up, then move back without releasing.
  const dragTo = (y) =>
    touch.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: 155, y }],
    });
  await touch.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: 155, y: 650 }],
  });
  for (const y of [560, 470, 380, 290, 200, 140]) await dragTo(y);
  const offset = () =>
    recipient
      .locator(".reels")
      .evaluate((el) => el.scrollTop / el.clientHeight);
  await expect.poll(offset).toBeGreaterThan(0.5);
  for (const y of [200, 290, 380, 470, 560, 650]) await dragTo(y);
  await touch.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await expect.poll(offset).toBeLessThan(0.01);
  assert(
    await run.evaluate((c) => c.isConnected),
    "Reversing a swipe lost the running game",
  );
  await swipeUp();
  await expect(recipient.locator(".feed h1")).toHaveText("Toppleverse");
  await expect(recipient.locator("canvas,iframe")).toHaveCount(0);
  await recipient.close();
  await home();
  await addGame();
  const url = p.getByLabel("Game or store page");
  await expect(url).toBeFocused();
  await url.fill("https://storm-passage.pages.dev/");
  const title = p.getByLabel("Game title", { exact: true });
  await expect(title).toHaveValue("Storm Passage");
  const both = p.getByRole("radio", { name: "Desktop and mobile" });
  const desktop = p.getByRole("radio", { name: "Desktop only" });
  await expect(desktop).toBeChecked();
  await expect(p.locator(".deviceHint")).toContainText(
    "won’t appear in Discover (For You)",
  );
  await both.check();
  await url.fill("https://storm-passage.pages.dev");
  await expect(both).toBeChecked();
  await title.fill("Across the ocean");
  await url.fill("https://example.org/a-game");
  await expect(desktop).toBeChecked();
  await both.check();
  await expect(title).toHaveValue("Across the ocean");
  await expect(p.locator(".hostPreview")).toContainText("example.org");
  await button("Studio").click();
  await p.locator(".studio").waitFor();
  await button("Link").click();
  await expect(both).toBeChecked();
  await expect(title).toHaveValue("Across the ocean");
  await p.getByRole("link", { name: "Browse" }).click();
  await p.getByText("Enter the jam", { exact: true }).click();
  await p.locator(".challenge").waitFor();
  await home();
  const pick = async (name, html) => {
    await addGame("Upload");
    const chosen = p.waitForEvent("filechooser");
    await button("Choose game file").focus();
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
        [
          `<title>Jump Fest</title><button onclick="parent.postMessage({type:'bitcade:score',score:14},'*')">Try it</button>`,
        ],
        "jump.html",
        { type: "text/html" },
      ),
    );
    return d;
  });
  await addGame("Upload");
  await p.locator(".dropzone").dispatchEvent("drop", { dataTransfer: drag });
  await expect(p.getByLabel("Game title", { exact: true })).toHaveValue(
    "Jump Fest",
  );
  await expect(desktop).toBeChecked();
  await both.check();
  await button("Link").click();
  await url.fill("https://example.org/");
  await expect(desktop).toBeChecked();
  await button("Upload").click();
  await expect(both).toBeChecked();
  await p.getByLabel("Description and controls").fill("Tap once.");
  assert.equal((await catalog()).length, 8);
  await button("Sign up to publish").click();
  const dialog = p.locator("dialog");
  await dialog.getByLabel("Handle").fill("gamefan");
  await dialog.getByLabel("Password").fill(randomUUID());
  await dialog.getByText("Create account").click();
  await expect(both).toBeChecked();
  await button("Publish game").click();
  await p.waitForURL("**/#game/9");
  await button("Copy game link").waitFor();
  await home();
  await next("Jump Fest");
  await expect(p.locator(".reel:not([inert]) .maker")).toContainText(
    "@gamefan",
  );
  const players = async () => (await catalog()).find((g) => g.id === 9).players;
  assert.equal(await players(), 0);
  await button("Play now").click();
  await p.frameLocator("iframe").getByText("Try it").click();
  await expect(p.locator(".soloBest")).toContainText("Saved");
  assert.equal(
    db.prepare("SELECT best FROM scores WHERE game=9").get().best,
    14,
  );
  assert.equal(await players(), 1);
  await button("Stop game").click();
  await button("Discuss").click();
  await expect(p.locator("#discussion")).toBeFocused();
  await expect(p.locator('nav a[href="#Profile"]')).toContainText("100 XP");
  await p.goBack();
  await expect(headline).toHaveText("Jump Fest");
  await expect(p.locator("iframe,canvas")).toHaveCount(0);
  await button("Like").click();
  await expect(button("Unlike")).toBeVisible();
  await expect(headline).toHaveText("Jump Fest");
  add.run(10, "A".repeat(40), "B".repeat(200), "longcreatorname", plain);
  db.exec("INSERT INTO game_devices VALUES(10,1)");
  await home();
  await next("A".repeat(40));
  await p.setViewportSize({ width: 320, height: 730 });
  assert(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  await p.getByRole("link", { name: "Browse" }).click();
  await p.getByLabel("Search games").fill("Earlier");
  await expect(p.locator(".feed")).toHaveCount(0);
  await expect(p.locator(".card")).toHaveCount(1);
  // Hold a Like response across a swipe. Neither recording a visit nor
  // completing an already scheduled scroll should depend on that response.
  const delayLike = async (page) => {
    const request = Promise.withResolvers();
    const release = Promise.withResolvers();
    await page.route("**/api?*", async (route) => {
      if (route.request().postDataJSON()?.action !== "like")
        return route.continue();
      const response = await route.fetch();
      request.resolve();
      await release.promise;
      await route.fulfill({ response });
    });
    await page.getByRole("button", { name: "Like", exact: true }).click();
    await request.promise;
    return release.resolve;
  };

  // Simulate a browser without scrollend. Pause time inside the 120 ms
  // fallback window so the Like deterministically refreshes the catalog.
  const oldBrowser = await memberContext.newPage();
  await oldBrowser.addInitScript(() => {
    for (
      let proto = HTMLElement.prototype;
      proto;
      proto = Object.getPrototypeOf(proto)
    )
      Reflect.deleteProperty(proto, "onscrollend");
  });
  await oldBrowser.clock.install({ time: new Date("2026-01-01T00:00:00Z") });
  await oldBrowser.goto(root);
  await expect(oldBrowser.locator(".feed h1")).toHaveText("Skybound");
  const reels = oldBrowser.locator(".reels");
  assert(await reels.evaluate((el) => !("onscrollend" in el)));
  const finishLike = await delayLike(oldBrowser);
  await oldBrowser.clock.pauseAt(new Date("2026-01-01T00:01:00Z"));
  await reels.evaluate((el) => {
    el.scrollTop = el.clientHeight;
    el.dispatchEvent(new Event("scroll"));
  });
  await oldBrowser.clock.runFor(32);
  finishLike();
  await expect(
    oldBrowser.getByRole("button", { name: "Unlike" }),
  ).toBeEnabled();
  await oldBrowser.clock.runFor(200);
  await expect(oldBrowser.locator(".feed h1")).toHaveText("A".repeat(40));
  await expect(oldBrowser.locator(".startRun")).toBeInViewport();
  await oldBrowser.close();

  // Stopping points must come back after a tap, even once the feed has
  // grown, and must stay limited until the last finger lifts.
  const growing = await memberContext.newPage();
  await growing.route(root + "/api**", async (route) => {
    const grown = route.request().method() === "POST";
    const response = await route.fetch({ method: "GET", postData: "" });
    const state = await response.json();
    if (!grown) state.games = state.games.filter((g) => g.mobile).slice(0, 3);
    await route.fulfill({ response, json: state });
  });
  await growing.goto(root);
  const slides = growing.locator(".reel");
  await expect(slides).toHaveCount(3);
  await growing.getByRole("button", { name: /^(Unlike|Like)$/ }).click();
  await expect.poll(() => slides.count()).toBeGreaterThan(3);
  const total = await slides.count();
  await growing.locator(".reels").evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
  await expect(growing.locator(".counter")).toContainText(
    total + " / " + total,
  );
  const fingers = (type, touches) =>
    growing.locator(".reels").evaluate(
      (el, [type, touches]) => {
        const event = new Event(type);
        Object.defineProperty(event, "touches", { value: touches });
        el.dispatchEvent(event);
        return [...el.children].filter((r) => r.style.scrollSnapAlign).length;
      },
      [type, Array(touches).fill({})],
    );
  assert.equal(await fingers("touchstart", 1), total - 2);
  assert.equal(await fingers("touchstart", 2), total - 2);
  assert.equal(await fingers("touchend", 1), total - 2);
  assert.equal(await fingers("touchend", 0), 0);
  await growing.close();

  // Test a link in a fresh account and intercept its destination locally.
  const phone = await b.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  phone.on("pageerror", (e) => errors.push(e.message));
  const storm = "https://storm-passage.pages.dev/";
  let visits = 0;
  await phone.context().route(storm, (r) => {
    visits++;
    return r.fulfill({ body: "Local game stand-in", contentType: "text/html" });
  });
  await phone.goto(root);
  await phone.locator("nav .create").click();
  await phone.getByLabel("Game or store page").fill(storm);
  await phone.getByLabel("Description and controls").fill("Steer the boat.");
  await phone.getByLabel("Category (optional)").selectOption("immersive");
  await phone.getByText("Desktop and mobile", { exact: true }).tap();
  await phone.getByText("Sign up to publish").click();
  await phone.locator("dialog").getByLabel("Handle").fill("sailor");
  await phone.locator("dialog").getByLabel("Password").fill(randomUUID());
  await phone.locator("dialog").getByText("Create account").click();
  await expect(phone.getByLabel("Game title", { exact: true })).toHaveValue(
    "Storm Passage",
  );
  await expect(phone.getByLabel("Game or store page")).toHaveValue(storm);
  await expect(phone.getByLabel("Category (optional)")).toHaveValue(
    "immersive",
  );
  await expect(
    phone.getByRole("radio", { name: "Desktop and mobile" }),
  ).toBeChecked();
  await phone.getByText("Publish game", { exact: true }).click();
  await expect(phone.locator("#publishedGame")).toHaveText("Storm Passage");
  const listingId = Number(new URL(phone.url()).hash.split("/")[1]);
  assert.equal(
    (await catalog()).find((g) => g.id === listingId).category,
    "immersive",
  );
  await phone.locator(".brand").click();
  await expect(phone.locator(".feed h1")).toHaveText("Skybound");
  const finishPhoneLike = await delayLike(phone);
  let visitPosts = 0;
  phone.on("request", (request) => {
    if (
      request.url().includes("/api?") &&
      request.postDataJSON()?.action === "visit"
    )
      visitPosts++;
  });
  await phone.getByRole("button", { name: "Next game", exact: true }).tap();
  await expect(phone.locator(".feed h1")).toHaveText("Storm Passage");
  await expect(phone.locator(".reel:not([inert]) .offsiteHost")).toContainText(
    "storm-passage.pages.dev",
  );
  await expect(phone.locator("iframe,canvas")).toHaveCount(0);
  assert.equal(visits, 0);
  const [external] = await Promise.all([
    phone.waitForEvent("popup"),
    phone.getByRole("link", { name: "Open game", exact: true }).tap(),
  ]);
  await expect(external.getByText("Local game stand-in")).toBeVisible();
  await external.close();
  assert.equal(visits, 1);
  await expect
    .poll(async () => (await catalog()).find((g) => g.id === listingId).players)
    .toBe(1);
  assert.equal(visitPosts, 1);
  finishPhoneLike();
  await expect(
    phone.getByRole("button", { name: "Like", exact: true }),
  ).toBeEnabled();
  await expect(phone.locator(".feed h1")).toHaveText("Storm Passage");
  await phone.close();
  // Only the launch entry gets the Jam credit, even with a duplicate upload.
  db.exec(
    "UPDATE games SET title='Orbit Skip', author='bitcade_jam' WHERE id=7",
  );
  add.run(99, "Orbit Skip", "Go", "bitcade_jam", plain);
  db.exec(
    "INSERT OR REPLACE INTO releases VALUES(7,0,'jam-upload'),(99,0,'jam-upload')",
  );
  db.exec("DELETE FROM game_devices WHERE game=7");
  const jamCatalog = await catalog();
  assert.equal(jamCatalog.find((g) => g.id === 7).mobile, 1);
  assert.equal(jamCatalog.find((g) => g.id === 99).mobile, 0);
  const credits = await b.newPage();
  await credits.goto(root + "/#Browse", { waitUntil: "networkidle" });
  const search = credits.getByLabel("Search games");
  const cards = credits.locator(".card");
  await search.fill("bitcade_jam");
  await expect(cards).toHaveCount(2);
  await expect(
    cards.getByText("SlopCrate Jam", { exact: true }),
  ).toBeVisible();
  await expect(cards.getByText("@bitcade_jam", { exact: true })).toBeVisible();
  await search.fill("SlopCrate Jam");
  await expect(cards).toHaveCount(1);
  await expect(cards).toContainText("Orbit Skip");
  await search.fill("bitcade");
  await expect(cards.getByText("Skybound", { exact: true })).toBeVisible();
  db.exec("DELETE FROM releases WHERE game=7");
  assert.equal((await catalog()).find((g) => g.id === 7).mobile, 0);
  await credits.reload({ waitUntil: "networkidle" });
  await search.fill("bitcade_jam");
  await expect(cards).toHaveCount(2);
  await expect(cards.getByText("@bitcade_jam", { exact: true })).toHaveCount(2);
  await credits.close();
  console.log(
    "Passed original Jam credit and search by handle or display name",
  );
  assert.deepEqual(errors, []);
  console.log(
    "Passed responsive feed, active-only play, clicks, keyboard, links, preview, retry, guest signup, newest upload, counting, 100 XP and search",
  );
} finally {
  await b?.close();
  db?.close();
  server.kill();
}
