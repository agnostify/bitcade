import { createHash } from "node:crypto";

// The launch copy predates the score hook. Match only that exact file,
// without changing stored submissions or relying on any particular game ID.
export function isOriginalOrbit(html: string) {
  return (
    html.length === 3017 &&
    createHash("sha256").update(html).digest("hex") ===
      "d8bd347519a327c74391a446fb20c098faccff3feeab71af708272e6828d892a"
  );
}

export function playableHTML(html: string) {
  return isOriginalOrbit(html)
    ? html.replace(
        "score++;g.a",
        'score++;parent.postMessage({type:"bitcade:score",score},"*");g.a',
      )
    : html;
}
