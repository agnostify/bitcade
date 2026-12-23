import { credit, isToppleverse, type Category } from "./collection";
export { isToppleverse };
export const worlds = [
  "Skybound",
  "Starfall",
  "Slime Grove",
  "Turbo Nights",
  "Bubble Reef",
  "Ember Keep",
];
export const modes = ["Jump", "Dodge", "Catch"];
export const starters = [
  "Leap over the ruins on a dash to the floating castle.",
  "Weave through a cosmic storm.",
  "Gather golden fruit in the grove.",
  "Switch lanes to dodge traffic.",
  "Catch pearls beneath the waves.",
  "Outrun the flames of the keep.",
];
export type Game = {
  id: number;
  title: string;
  author: string;
  description: string;
  world: number;
  mode: number;
  speed: number;
  players: number;
  likes: number;
  liked: number;
  comments: number;
  uploaded: number;
  mobile?: number;
  link?: string;
  pick?: string;
  category?: Category;
  customCover?: number;
  jam?: number;
  boards?: number;
  duels?: number;
};
export type Post = {
  id: number;
  author: string;
  subject: string;
  body: string;
  parent: number;
  created: number;
};
export type State = {
  games: Game[];
  user: string;
  xp: number;
  posts: Post[];
  html?: string;
  id?: number;
  paused?: boolean;
  rehearsal?: boolean;
  beta?: boolean;
  uploads?: boolean;
  ai: boolean;
  mailEnabled?: boolean;
  verified?: boolean;
  error?: string;
};

export function coverURL(game: Game) {
  const pick = credit(game);
  if (pick) return "/picks/" + pick.cover;
  return game.customCover
    ? "/api/cover?id=" + game.id
    : game.uploaded && isToppleverse(game)
      ? "/toppleverse.webp"
      : "/" + game.world + ".png";
}
export const gameLabel = (game: Game) =>
  game.link ? "External" : game.uploaded ? "Web game" : modes[game.mode];
