import { chromium, expect } from "@playwright/test";
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync } from "node:fs";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
mkdirSync("test-results", { recursive: true });
const url = "http://127.0.0.1:3237";
const beta = process.env.BITCADE_BETA === "1";
const pg = process.env.BITCADE_TEST_PG === "1";
delete process.env.VERCEL;
process.env.BITCADE_POSTGRES = pg ? "1" : "0";
process.env.DATABASE_URL = pg
  ? "postgres://postgres@127.0.0.1:5459/postgres"
  : "";
const data = mkdtempSync("test-results/db-");
const moderate = (...args) =>
  execFileSync(process.execPath, ["moderate.mjs", ...args], {
    env: { ...process.env, BITCADE_DATA: data },
  }).toString();
const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3237"],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      BITCADE_TEST_STARTERS: "1",
      BITCADE_DATA: data,
      BITCADE_ORIGIN: url,
    },
  },
);
let browser;
try {
  for (let i = 0; i < 60; i++) {
    if (await fetch(url).catch(() => null)) break;
    await new Promise((r) => setTimeout(r, 300));
  }
  browser = await chromium.launch();
  const password = randomUUID();
  async function account(name) {
    const p = await browser.newPage();
    p.setDefaultTimeout(15000);
    p.on("pageerror", console.error);
    await p.goto(url, { waitUntil: "networkidle" });
    await p.getByText("Sign up", { exact: true }).first().click();
    await p.getByLabel("Handle").fill(name);
    await p.getByLabel("Password").fill(password);
    await p.getByText("Create account").click();
    await p.getByText("Lv.", { exact: false }).waitFor();
    return p;
  }
  const a = await account("maker");
  await a.getByText("Play now").click();
  await a.locator("canvas").click();
  await a.locator(".create").click();
  if (!beta)
    await a.getByRole("button", { name: "Studio", exact: true }).click();
  if (!beta && process.env.BITCADE_MODEL) {
    await a.getByLabel("Game idea").fill("Catch gold in the forest");
    await a.getByText("Generate with AI").click();
    await a.locator("canvas").waitFor({ timeout: 96000 });
    console.log("AI generated a playable preview");
  }
  await a.getByText("Import or export a LoopBadger game").click();
  await a.getByLabel("Import LoopBadger game").setInputFiles({
    name: "forest.bitcade.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        format: "bitcade/1",
        title: "Forest Dash",
        description: "Tap to start",
        world: 2,
        mode: 0,
        speed: 2,
      }),
    ),
  });
  await expect(a.getByLabel("Game title")).toHaveValue("Forest Dash");
  const exported = a.waitForEvent("download");
  await a.getByText("Export game", { exact: true }).click();
  const file = await exported;
  expect(file.suggestedFilename()).toBe("Forest-Dash.loopbadger.json");
  const buffer = readFileSync(await file.path());
  expect(JSON.parse(buffer).format).toBe("bitcade/1");
  // Files created with the alternate format identifier still open.
  await a.getByLabel("Import LoopBadger game").setInputFiles({
    name: "another.slopcade.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        ...JSON.parse(buffer),
        format: "slopcade/1",
        title: "Another game",
      }),
    ),
  });
  await expect(a.getByLabel("Game title")).toHaveValue("Another game");
  await a.getByLabel("Import LoopBadger game").setInputFiles({
    name: file.suggestedFilename(),
    mimeType: "application/json",
    buffer,
  });
  await expect(a.getByLabel("Game title")).toHaveValue("Forest Dash");
  await a.getByLabel("Description and controls").fill("Tap to start");
  await a.getByText("Publish game").click();
  await a.getByRole("heading", { name: "Forest Dash" }).waitFor();
  await a.locator(".create").click();
  if (beta) {
    await expect(
      a.getByRole("button", { name: "Upload", exact: true }),
    ).toHaveCount(0);
    await expect(a.getByText("Generate with AI")).toHaveCount(0);
    const r = await a.request.post(url + "/api", {
      headers: { origin: url },
      data: {
        action: "publish",
        title: "Demo",
        description: "Click",
        world: 1,
        speed: 2,
        mode: 0,
        html: "<p>sample</p>",
      },
    });
    expect(r.status()).toEqual(400);
    const coverAttempt = await a.request.post(url + "/api", {
      headers: { origin: url },
      data: {
        action: "publish",
        title: "No upload",
        description: "Click",
        world: 1,
        speed: 2,
        mode: 0,
        cover: await a.evaluate(() =>
          document.createElement("canvas").toDataURL("image/jpeg"),
        ),
      },
    });
    expect(coverAttempt.status()).toEqual(400);
  } else {
    await a.getByRole("button", { name: "Upload", exact: true }).click();
    await a.getByLabel("Game file", { exact: true }).setInputFiles({
      name: "Demo.html",
      mimeType: "text/html",
      buffer: Buffer.from(
        '<button onclick="this.textContent=42">Play demo</button>',
      ),
    });
    await a.getByLabel("Description and controls").fill("Click for 42");
    await a.getByText("Preview", { exact: true }).click();
    await a.frameLocator("iframe").getByText("Play demo").click();
    await a.frameLocator("iframe").getByText("42").waitFor();
    await a.getByText("Publish game").click();
    await a
      .getByRole("heading", { name: "Demo" })
      .waitFor()
      .catch(async (e) => {
        console.log(await a.locator("body").innerText());
        throw e;
      });
  }
  const b = await account("player");
  await b.route("**/api/popular", (route) =>
    route.fulfill({
      json: [
        { path: "kodub.itch.io/polytrack", rank: 1 },
        { path: "unreviewed.invalid", rank: 2 },
        { path: "srpelo.itch.io/the-high-house", rank: 3 },
      ],
    }),
  );
  await b.getByRole("link", { name: "Browse", exact: true }).click();
  const chart = b.locator(".chartGrid a");
  await expect(chart).toHaveCount(2);
  await expect(chart.last()).toContainText("#3");
  await expect(chart.first()).toHaveAttribute(
    "href",
    "https://kodub.itch.io/polytrack",
  );
  await expect(chart.first()).toHaveAttribute("rel", "noopener noreferrer");
  await b.getByLabel("Touch controls only").check();
  await expect(chart).toHaveCount(1);
  await b.getByRole("button", { name: "Newest", exact: true }).click();
  await expect(chart).toHaveCount(0);
  await b.route("**/api/popular", (route) => route.fulfill({ status: 503 }));
  await b.getByRole("button", { name: "Most popular" }).click();
  await expect(b.getByText(/chart is unavailable/)).toBeVisible();
  await b.getByRole("button", { name: "Newest", exact: true }).click();
  await b.locator(".card").first().click();
  await b.getByText("Play now").click();
  if (beta) await b.locator("canvas").click();
  else await b.frameLocator("iframe").getByText("Play demo").click();
  await b.getByText("0 likes").click();
  await b.getByText("1 likes").waitFor();
  await b.getByText("New thread").click();
  await b.getByPlaceholder("Thread title").fill("Tips");
  await b.getByPlaceholder("Start the discussion…").fill("Any hints?");
  await b.getByText("Post thread").click();
  await b.getByText("Any hints?").waitFor();
  if (beta) await a.goto(b.url());
  else await a.reload();
  await a.getByText("Reply").click();
  await a.getByPlaceholder("Write a reply…").fill("Click once");
  await a.locator("form").getByText("Reply").click();
  await a.locator("blockquote").getByText("Click once").waitFor();
  await a.getByText(beta ? "110 XP" : "210 XP", { exact: false }).click();
  await a.getByText("Log out").click();
  await a.locator("nav .login").click();
  await a.getByLabel("Handle").fill("maker");
  await a.getByLabel("Password").fill(password);
  await a.locator("dialog button.primary").click();
  await a.getByText(beta ? "110 XP" : "210 XP", { exact: false }).waitFor();
  await b.reload();
  await b.getByText("Click once").waitFor();
  await b.getByText("Play now").click();
  if (beta) await b.locator("canvas").waitFor();
  else await b.frameLocator("iframe").getByText("Play demo").waitFor();
  if (beta) {
    await b.getByText("Report comment").click();
    await b.getByText("Report received.", { exact: false }).waitFor();
    await b.route(
      "**/api?*",
      (route) => route.fulfill({ status: 429, json: { error: "Slow down." } }),
      { times: 1 },
    );
    await b.getByText("Report comment").click();
    await expect(b.locator("main p[role=alert]")).toHaveText("Slow down.");
    await expect(b.getByText("Report received.", { exact: false })).toHaveCount(
      0,
    );
    expect(moderate("list")).toContain("Any hints?");
    moderate("hide", "7", "1");
    await b.reload();
    await b.getByText("Discussion (0)").waitFor();
    await expect(b.getByText("Click once")).toHaveCount(0);
    moderate("restore", "7", "1");
    await b.reload();
    await b.getByText("Click once").waitFor();
    moderate("hide", "7", "0");
    await b.reload();
    await b.getByText("Game unavailable.").waitFor();
    await b.goto(url + "/#game/7/play");
    await b.getByText("Game unavailable.").waitFor();
    await a.reload({ waitUntil: "networkidle" });
    await expect(a.locator("nav")).toContainText("0 XP");
    const hidden = await (await b.request.get(url + "/api")).json();
    expect(hidden.games.some((g) => g.id === 7)).toBeFalsy();
    moderate("restore", "7", "0");
    await b.goto(url + "/#game/7");
    await a.reload({ waitUntil: "networkidle" });
    await expect(a.locator("nav")).toContainText("110 XP");
    await b.reload();
    await b.getByText("Click once").waitFor();
    console.log(
      "Beta passed: Studio only, report queue, reversible thread and game moderation",
    );
  }
  await b.locator(".links").getByText("Leaderboard").click();
  await expect(b.locator(".rank").first()).toContainText(
    beta ? "Forest Dash" : "Demo",
  );
  await expect(b.locator(".rank").first()).toHaveText(/maker1$/);
  console.log(
    "Passed: accounts, login, play, creation, XP, likes, thread, reply, weekly ranking and repeat play",
  );
} finally {
  await browser?.close();
  server.kill();
}
