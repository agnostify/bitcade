// No network or real accounts. Exercise the production player URL and its
// deployed headers, including on HTTPS parents unavailable on localhost.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { chromium, expect } from "@playwright/test";

const player = "https://bitcade-cartridge.vercel.app/";
const sites = [
  "https://bitcade-six.vercel.app",
  "https://bitcade.agnostify.com",
  "https://slopcade.agnostify.com",
];
const config = JSON.parse(readFileSync("cartridge/vercel.json", "utf8"));
const headers = Object.fromEntries(
  config.headers
    .find((rule) => rule.source === "/(.*)")
    .headers.map(({ key, value }) => [key, value]),
);
const directives = headers["Content-Security-Policy"]
  .split(";")
  .map((s) => s.trim());
const ancestors = directives.find((s) => s.startsWith("frame-ancestors "));
assert.deepEqual(ancestors.split(/\s+/).slice(1).sort(), [...sites].sort());
assert(directives.includes("sandbox allow-scripts"));
const cartridge = readFileSync("cartridge/index.html", "utf8");
const game = readFileSync("public/orbit-skip.html", "utf8");

const browser = await chromium.launch();
try {
  for (const site of sites) {
    const page = await browser.newPage();
    await page.route("**/*", (route) => {
      const url = route.request().url();
      if (url === player)
        return route.fulfill({
          contentType: "text/html",
          headers,
          body: cartridge,
        });
      if (url !== site + "/") return route.abort();
      return route.fulfill({
        contentType: "text/html",
        body: `<iframe sandbox="allow-scripts" src="${player}"></iframe>
          <output></output>
          <script>
          const frame = document.querySelector("iframe")
          addEventListener("message", e => {
            if (e.source === frame.contentWindow && e.data.type === "bitcade:score")
              document.querySelector("output").textContent = e.data.score
          })
          </script>`,
      });
    });
    await page.goto(site);
    await page
      .locator("iframe")
      .evaluate(
        (frame, html) => frame.contentWindow.postMessage(html, "*"),
        game,
      );
    const canvas = page.frameLocator("iframe").locator("canvas");
    await expect(canvas).toBeVisible();
    await canvas.click();
    await canvas.click();
    await expect(page.locator("output")).toHaveText("1", { timeout: 10000 });
    console.log("Passed uploaded game and score on", site);
    await page.close();
  }
} finally {
  await browser.close();
}
