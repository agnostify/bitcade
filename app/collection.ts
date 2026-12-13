import type { Game } from "./games";
import picks from "./picks.json";

export const categories = {
  arcade: "Retro arcade",
  immersive: "Immersive",
  worlds: "3D worlds",
};
export type Category = keyof typeof categories;
export function isCategory(value: unknown): value is Category {
  return typeof value === "string" && Object.hasOwn(categories, value);
}

// Only the curated migration can bind a credit. Ignore a bookmark and a
// trailing slash on these specific game pages, but keep distinct query strings.
const destination = (url: string) => url.split("#", 1)[0].replace(/\/+$/, "");
const byLink = new Map(picks.map((p) => [destination(p.link), p]));
export const pickForLink = (link: string) => byLink.get(destination(link));
export function credit(g: Game) {
  const item = g.pick && g.link ? pickForLink(g.link) : undefined;
  return item?.slug === g.pick ? item : undefined;
}
export const byline = (game: Game) => {
  const pick = credit(game);
  if (pick) return "By " + pick.maker;
  // Public credits only. Stored handles determine ownership and XP.
  if (game.author === "bitcade") return "Slopcade";
  if (
    game.id === 7 &&
    game.author === "bitcade_jam" &&
    game.title === "Orbit Skip" &&
    game.jam &&
    game.uploaded
  )
    return "Slopcade Jam";
  return "@" + game.author;
};
export const isToppleverse = (game: Pick<Game, "id" | "author" | "title">) =>
  game.id === 8 &&
  game.author === "toppleverse" &&
  game.title === "Toppleverse";

export function categoryOf(g: Game): Category | "" {
  if (isCategory(g.category)) return g.category;
  if (isToppleverse(g)) return "immersive";
  if (
    (g.author === "bitcade" && g.id <= 6 && !g.uploaded && !g.link) ||
    (g.author === "bitcade_jam" && g.title === "Orbit Skip")
  )
    return "arcade";
  return "";
}
export const categoryName = (g: Game) => {
  const value = categoryOf(g);
  return value ? categories[value] : "";
};
