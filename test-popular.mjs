import assert from "node:assert/strict";
import { games, source } from "./app/chart.mjs";
import { ranks } from "./app/api/popular/rank.mjs";
import { test } from "node:test";

const feed = (...items) =>
  "<rss><channel><link>" +
  source +
  "</link>" +
  items.join("") +
  "</channel></rss>";
const entry = (path, desc = "") =>
  "<item><guid>https://" +
  path +
  "</guid><link>https://" +
  path +
  "</link><description><![CDATA[" +
  desc +
  "]]></description><platforms><html>yes</html></platforms></item>";
const [first, second] = games;

test("preserves source rank and returns only reviewed browser games", () => {
  const fake = entry(
    "unknown.itch.io/surprise",
    "<item><guid>https://" + first.path + "</guid></item>",
  );
  const xml = feed(fake, entry(second.path), entry(first.path));
  assert.deepEqual(ranks(xml), [
    { path: second.path, rank: 2 },
    { path: first.path, rank: 3 },
  ]);
  assert.deepEqual(
    ranks(
      feed(
        entry(first.path + "-copy"),
        entry(first.path).replace("<html>yes", "<html>no"),
      ),
    ),
    [],
  );
  assert.deepEqual(
    ranks(
      feed(
        entry(first.path).replace(
          "<link>https://",
          "<link>https://example.org/",
        ),
      ),
    ),
    [],
  );
  assert.equal(new Set(games.map((game) => game.path)).size, games.length);
  for (const game of games)
    assert.match(game.path, /^[a-z0-9-]+\.itch\.io\/[a-z0-9-]+$/);
});

test("drops malformed, duplicate and unrelated rankings", () => {
  const row = entry(first.path);
  assert.equal(ranks(feed(row).replace("</rss>", "\n</rss>")).length, 1);
  for (const xml of [
    "",
    feed(row, row),
    feed(row).slice(0, -8),
    feed(row).replace(source, "another chart"),
    feed("<item></item>", row),
  ])
    assert.deepEqual(ranks(xml), []);
});
