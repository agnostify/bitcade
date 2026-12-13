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
  link?: string;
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
  beta?: boolean;
  uploads?: boolean;
  ai: boolean;
  mailEnabled?: boolean;
  verified?: boolean;
  error?: string;
};

// Only change public credits. Stored handles still determine ownership and XP.
export function gameCredit(game: Game) {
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
}

export const isToppleverse = (game: Pick<Game, "id" | "author" | "title">) =>
  game.id === 8 &&
  game.author === "toppleverse" &&
  game.title === "Toppleverse";

export const coverURL = (game: Game) =>
  game.customCover
    ? "/api/cover?id=" + game.id
    : game.uploaded && isToppleverse(game)
      ? "/toppleverse.webp"
      : "/" + game.world + ".png";
export const gameLabel = (game: Game) =>
  game.link ? "External" : game.uploaded ? "Web game" : modes[game.mode];
