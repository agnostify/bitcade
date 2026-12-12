import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isToppleverse } from "../games";
import { playableHTML as withOrbitScore } from "./orbit";

// The arcade only accepts new submissions. Serve the publisher's replacement
// for the original Sprint in place, keeping the existing game ID and scores.
// An edited file or another copy of the game must always win over this release.
let sprint: string | undefined;
export function playableHTML(
  html: string,
  game: { id: number; author: string; title: string },
) {
  if (
    isToppleverse(game) &&
    createHash("sha256").update(html).digest("hex") ===
      "8332f781fcd1de096bbe1959af9aba502c7ca23df3a0048a49beac5939872853"
  ) {
    return (sprint ??= readFileSync(
      join(process.cwd(), "app/api/releases/toppleverse.html"),
      "utf8",
    ));
  }
  return withOrbitScore(html);
}
