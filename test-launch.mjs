// Never contacts production or an email provider. Run against a local build.
import { arcadeFetch } from "./app/load.mjs";
let retries = 0;
const request = (url, options) =>
  arcadeFetch(url, options, () => {
    retries++;
  });
import { DatabaseSync } from "node:sqlite";
import { chromium, expect } from "@playwright/test";
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { once } from "node:events";
import { strict as assert } from "node:assert";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

const pg = process.argv.includes("--postgres");
const base = "http://127.0.0.1:3240";
const delivered = [];
const inbox = createServer(async (req, res) => {
  let body = "";
  for await (const chunk of req) body += chunk;
  const msg = JSON.parse(body);
  assert.equal(req.url, "/mail");
  assert.equal(msg.from, "LoopBadger <slopcade@agnostify.com>");
  assert.equal(req.headers.authorization, undefined);
  if (msg.to[0] === "full@example.test") {
    res.writeHead(429).end();
    return;
  }
  delivered.push(msg);
  res.writeHead(200).end("{}");
});
mkdirSync("test-results", { recursive: true });
const dir = mkdtempSync("test-results/launch-");
let browser, server, socket, db;
try {
  inbox.listen(3241, "127.0.0.1");
  await once(inbox, "listening");
  if (pg) {
    db = await PGlite.create();
    socket = new PGLiteSocketServer({
      db,
      port: 5460,
      host: "127.0.0.1",
      maxConnections: 8,
    });
    await socket.start();
  }
  server = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      "3240",
    ],
    {
      stdio: "inherit",
      env: {
        PATH: process.env.PATH,
        HOME: process.env.HOME,
        NODE_ENV: "production",
        BITCADE_ORIGIN: base,
        BITCADE_TEST_STARTERS: "1",
        BITCADE_DATA: dir,
        BITCADE_TEST_MAIL: "1",
        RESEND_API_KEY: "",
        VERCEL: "",
        BITCADE_POSTGRES: pg ? "1" : "0",
        DATABASE_URL: pg ? "postgres://postgres@127.0.0.1:5460/postgres" : "",
      },
    },
  );
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) throw Error("Test port in use.");
    if (await fetch(base).catch(() => null)) break;
    await new Promise((r) => setTimeout(r, 250));
  }
  const url = base + "/api";
  const send = (body) =>
    request(url, {
      method: "POST",
      headers: { origin: base, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  const state = await (await fetch(url)).json();
  assert.equal(state.mailEnabled, true);
  for (const name of ["SlopCade", "bitcade", "Bitcade_Jam"]) {
    const result = await send({
      action: "signup",
      name,
      password: randomUUID(),
    });
    assert.equal(result.status, 400);
    assert.match((await result.json()).error, /reserved/);
  }
  browser = await chromium.launch();
  const phone = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  phone.setDefaultTimeout(20000);
  const email = "maker@example.test",
    password = randomUUID(),
    newPassword = randomUUID();
  await phone.goto(base + "/#Jam?src=github", { waitUntil: "networkidle" });
  await expect(
    phone.getByRole("heading", { name: "One Button Jam" }),
  ).toBeVisible();
  await expect(phone).toHaveTitle(/LoopBadger/);
  await expect(phone.locator("nav .brand")).toHaveText("LoopBadger");
  const signup = phone.getByRole("button", { name: "Sign up", exact: true });
  await phone.evaluate(() => document.fonts.ready);
  for (const width of [320, 366, 381, 401, 431, 451, 390]) {
    await phone.setViewportSize({ width, height: 844 });
    const brand = await phone.locator("nav .brand").boundingBox();
    const button = await signup.boundingBox();
    assert.equal(
      button.y,
      brand.y,
      "Sign up must stay next to the logo at " + width,
    );
    assert.ok(button.x + button.width <= width);
  }
  await signup.click();
  const form = phone.locator("dialog");
  await expect(form.locator(".accountTitle")).toContainText("LoopBadger");
  await expect(form.locator(".mascot")).toHaveAttribute(
    "src",
    "/loopbadger.svg",
  );
  await expect(form.getByLabel("Email (optional)")).toBeVisible();
  await phone.screenshot({ path: "test-results/registration.png" });
  await form.getByLabel("Handle").fill("tester");
  await form.getByLabel("Email (optional)").fill(email);
  await form.getByLabel("Password").fill(password);
  await form.getByRole("button", { name: "Create account" }).click();
  const codeField = form.getByLabel("Eight-digit code");
  await codeField.waitFor();
  const code = () => delivered.at(-1).text.match(/\b\d{8}\b/)[0];
  assert.equal(delivered.length, 1);
  const verification = delivered[0];
  assert.deepEqual(verification.to, [email]);
  assert.equal(typeof verification.html, "string");
  assert.equal(verification.subject, "Your LoopBadger verification code");
  const links = ["https://agnostify.com/", "https://agnostify.com/newsletter"];
  assert.ok(verification.text.split("\n").includes(code()));
  for (const link of links)
    assert.ok(verification.text.split("\n").includes(link));
  for (const body of [verification.text, verification.html]) {
    assert.match(body, /Enter this code in LoopBadger for @tester/);
    assert.doesNotMatch(
      body.replaceAll("https://slopcade.agnostify.com/", ""),
      /Bitcade|Slopcade/i,
    );
    assert.match(body, /10 minutes/);
    assert.ok(!body.includes(email));
  }
  const message = await browser.newPage({
    viewport: { width: 320, height: 600 },
  });
  await message.route("**/*", (route) =>
    route.request().url() === "https://slopcade.agnostify.com/loopbadger.png"
      ? route.fulfill({
          path: "public/loopbadger.png",
          contentType: "image/png",
        })
      : route.abort(),
  );
  await message.setContent(verification.html);
  assert.ok(
    await message
      .getByAltText("LoopBadger")
      .evaluate((img) => img.naturalWidth > 0),
  );
  const digits = message.getByText(code(), { exact: true });
  await expect(digits).toBeVisible();
  await digits.click();
  assert.equal(
    await message.evaluate(() => window.getSelection().toString()),
    code(),
  );
  const logo = await message.locator("img").getAttribute("src");
  assert.equal(logo, "https://slopcade.agnostify.com/loopbadger.png");
  assert.equal((await fetch(base + new URL(logo).pathname)).status, 200);
  assert.deepEqual(
    await message
      .locator("a")
      .evaluateAll((items) => items.map((item) => item.href)),
    links,
  );
  assert.ok(
    await message.evaluate(() => document.body.scrollWidth <= innerWidth),
  );
  await message.close();
  await codeField.fill("00000000");
  await form.locator(".primary").click();
  await expect(form.getByRole("alert")).toContainText("Invalid");
  await form.getByRole("button", { name: "Request a new code" }).click();
  await form.locator(".primary").click();
  await expect(form.getByRole("alert")).toContainText("Wait a minute");
  const existing = { name: "I already have a code" };
  await expect(form.getByRole("button", existing)).toBeVisible();
  await form.getByRole("button", existing).click();
  await expect(form.getByRole("alert")).not.toBeVisible();
  await codeField.fill(code());
  assert.equal(delivered.length, 1);
  await form.locator(".primary").click();
  await expect(form).not.toBeVisible();
  const session = await (await phone.request.get(url)).json();
  assert.equal(session.verified, true);
  assert.equal(JSON.stringify(session).includes(email), false);
  // Check the widest creation label with an established creator's XP.
  await phone.route("**/api?id=*", (route) =>
    route.fulfill({ json: { ...session, uploads: false, xp: 2450 } }),
  );
  for (const tab of ["Discover", "Browse", "Jam"]) {
    await phone.goto(base + "/#" + tab);
    await expect(phone.locator("nav .navXP")).toHaveText("2450 XP");
    await expect(phone.locator("nav .create")).toHaveText("Create game");
    for (const width of [320, 366, 368, 461, 472, 481, 520]) {
      await phone.setViewportSize({ width, height: 844 });
      const brand = await phone.locator("nav .brand").boundingBox();
      const profile = await phone.locator("nav a.primary").boundingBox();
      assert.equal(profile.y, brand.y, tab + " profile wrapped at " + width);
      assert.ok(
        profile.x + profile.width <= width,
        tab + " profile clipped at " + width,
      );
    }
  }
  await phone.unroute("**/api?id=*");
  const other = await browser.newPage();
  await other.goto(base, { waitUntil: "networkidle" });
  await other.locator("nav .login").click();
  const login = other.locator("dialog");
  await login.getByText("Forgot password?").click();
  await login.getByLabel("Email").fill(email);
  await login.locator(".primary").click();
  await login.getByLabel("Eight-digit code").waitFor();
  assert.equal(delivered.length, 2);
  assert.equal(delivered.at(-1).subject, "Reset your LoopBadger password");
  assert.match(delivered.at(-1).text, /Your LoopBadger code/);
  assert.equal(delivered.at(-1).html, undefined);
  assert.doesNotMatch(delivered.at(-1).text, /agnostify|newsletter/i);
  await login.getByRole("button", { name: "Close" }).click();
  await other.locator("nav .login").click();
  await login.getByText("Forgot password?").click();
  await login.getByRole("button", existing).click();
  await expect(login.getByLabel("Email")).toBeVisible();
  await login.getByLabel("Email").fill(email);
  await login.getByRole("button", existing).click();
  await login.getByLabel("Eight-digit code").fill(code());
  assert.equal(delivered.length, 2);
  await login.getByLabel("New password").fill(newPassword);
  await login.locator(".primary").click();
  await expect(login.getByRole("status")).toContainText("Password changed");
  assert.equal((await (await phone.request.get(url)).json()).user, "");
  assert.equal(
    (await send({ action: "reset", email, code: code(), password })).status,
    400,
  );
  assert.equal(
    (await send({ action: "login", name: "tester", password })).status,
    400,
  );
  await login.getByLabel("Handle or verified email").fill(email);
  await login.getByLabel("Password").fill(newPassword);
  await login.locator(".primary").click();
  await expect(login).not.toBeVisible();
  assert.equal((await (await other.request.get(url)).json()).user, "tester");
  const failedResponse = await phone.request.post(url, {
    headers: { origin: base },
    data: {
      action: "signup",
      name: "failed_mail",
      password,
      email: "full@example.test",
    },
  });
  const failed = await failedResponse.json();
  assert.equal(failed.mailError, true);
  assert.equal(failed.user, "failed_mail");
  for (let i = 0; i < 3; i++) {
    const result = await phone.request.post(url, {
      headers: { origin: base },
      data: { action: "sendCode", email: "second" + i + "@example.test" },
    });
    assert.equal(result.status(), i === 2 ? 400 : 200);
  }
  assert.equal(delivered.length, 4);
  const local = pg ? null : new DatabaseSync(dir + "/arcade.sqlite");
  const exec = async (sql) => (pg ? db.exec(sql) : local.exec(sql));
  // The last allowed delivery remains valid after a denied resend.
  const lastAddress = "second1@example.test";
  const lastCode = code();
  await exec(
    "UPDATE challenges SET created=created-65000 WHERE email='second1@example.test'",
  );
  const refused = await phone.request.post(url, {
    headers: { origin: base },
    data: { action: "sendCode", email: lastAddress },
  });
  assert.equal(refused.status(), 400);
  assert.equal(delivered.length, 4);
  const confirmed = await phone.request.post(url, {
    headers: { origin: base },
    data: { action: "verify", email: lastAddress, code: lastCode },
  });
  assert.equal(
    confirmed.status(),
    200,
    "A denied resend must preserve the delivered code",
  );
  assert.equal((await confirmed.json()).verified, true);
  console.log("Passed verification after a quota-denied resend");
  await exec("INSERT INTO releases VALUES(7,0,'fixture')");
  const create = {
    action: "publish",
    title: "Rollback check",
    description: "Tap",
    world: 1,
    mode: 0,
    speed: 1,
  };
  const rejected = await other.request.post(url, {
    headers: { origin: base },
    data: create,
  });
  assert.equal(rejected.status(), 503);
  assert.equal(
    (await (await fetch(url)).json()).games.some(
      (g) => g.title === create.title,
    ),
    false,
  );
  await exec("DELETE FROM releases WHERE game=7");
  await exec(
    "INSERT INTO posts(game,author,body,subject,parent,created) VALUES " +
      Array.from(
        { length: 502 },
        (_, n) =>
          "(1,'tester','message " + n + "',''," + (n === 501 ? 1 : 0) + ",0)",
      ).join(","),
  );
  const thread = await (await fetch(url + "?id=1")).json();
  assert.ok(thread.posts.some((post) => post.parent === 1));
  assert.ok(thread.posts.some((post) => post.id === 1));
  await exec("INSERT INTO hidden VALUES(1,0)");
  assert.equal((await fetch(url + "/game?id=1")).status, 404);
  await exec("DELETE FROM hidden WHERE game=1");
  assert.equal((await fetch(url + "/game?id=1")).status, 200);
  // Reservations apply only to new signups.
  for (const name of [
    "slopcade",
    "bitcade_jam",
    "loopbadger",
    "loopbadger_jam",
  ]) {
    await exec(
      `INSERT INTO users SELECT '${name}',salt,hash FROM users WHERE name='tester'`,
    );
    const legacy = await send({ action: "login", name, password: newPassword });
    assert.equal((await legacy.json()).user, name);
  }
  local?.close();
  console.log(
    "Passed send budget, publish rollback, old thread parent and guest visibility",
  );
  assert.equal((await (await fetch(url)).json()).user, "");
  console.log(
    "Passed signup, private verified email, incorrect code, forgot, reset, session revocation, single-use code, email login and unavailable provider",
    pg ? "Postgres" : "SQLite",
  );
  if (process.argv.includes("--load")) {
    const file = readFileSync("public/orbit-skip.html", "utf8");
    const data = {
      action: "publish",
      title: "Load sample",
      description: "Tap",
      world: 1,
      mode: 0,
      speed: 1,
      html: state.uploads ? file : "",
    };
    const pub = await other.request.post(url, {
      data,
      headers: { origin: base },
    });
    assert.equal(pub.status(), 200);
    const id = (await pub.json()).id;
    await browser.close();
    browser = null;
    const durations = [];
    const failures = {};
    const cold = process.argv.includes("--cold");
    const initial = await (await request(url + "?id=" + id)).json();
    assert.equal(initial.id, id);
    assert.equal(initial.user, "");
    const start = performance.now();
    await Promise.all(
      Array.from({ length: 1000 }, async () => {
        const t = performance.now();
        try {
          if (cold || !state.uploads) {
            const info = await (await request(url + "?id=" + id)).json();
            assert.equal(info.id, id);
            assert.equal(info.user, "");
            assert.equal(info.html, undefined);
          }
          {
            const game = await request(url + "/game?id=" + id);
            assert.equal(game.headers.get("set-cookie"), null);
            assert.equal(
              (await game.json()).html,
              state.uploads ? file.trim() : "",
            );
          }
          durations.push(performance.now() - t);
        } catch (error) {
          const name = error.cause?.code || error.name;
          failures[name] = (failures[name] || 0) + 1;
        }
      }),
    );
    durations.sort((a, b) => a - b);
    console.log(
      JSON.stringify({
        mode: pg ? "postgres" : "sqlite",
        cold,
        game: state.uploads ? "HTML" : "studio",
        players: durations.length,
        failures,
        retries,
        elapsedMs: Math.round(performance.now() - start),
        medianMs: Math.round(durations[Math.floor(durations.length * 0.5)]),
        p95Ms: Math.round(durations[Math.floor(durations.length * 0.95)]),
      }),
    );
    assert.equal(durations.length, 1000);
  }
} finally {
  await browser?.close();
  if (server && server.exitCode === null) {
    server.kill();
    await once(server, "exit");
  }
  inbox.close();
  await socket?.stop();
  await db?.close();
}
