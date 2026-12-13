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

// Only operator-created rows have a pick slug. A pasted URL or a matching
// game title alone must never claim another person's credit or artwork.
const bySlug = new Map(picks.map((item) => [item.slug, item]));
export function credit(g: Game) {
  const item =
    g.pick && g.author === "bitcade" ? bySlug.get(g.pick) : undefined;
  return item && g.link === item.link ? item : undefined;
}
export const byline = (game: Game) => {
  const pick = credit(game);
  return pick ? "By " + pick.maker : "@" + game.author;
};
export const isToppleverse = (game: Pick<Game, "id" | "author" | "title">) =>
  game.id === 8 &&
  game.author === "toppleverse" &&
  game.title === "Toppleverse";

export function categoryOf(g: Game): Category | "" {
  if (isCategory(g.category)) return g.category;
  if (isToppleverse(g)) return "immersive";
  if (
    (!g.uploaded && !g.link) ||
    (g.author === "bitcade_jam" && g.title === "Orbit Skip")
  )
    return "arcade";
  return "";
}
export const categoryName = (g: Game) => {
  const value = categoryOf(g);
  return value ? categories[value] : "";
};
