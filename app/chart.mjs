// The chart supplies positions only. Never import its HTML, images or links.
// These paths lead to the creators' pages, including the browser demos.
export const source = "https://itch.io/games/free/platform-web/tag-arcade";
// Touch capability is listed on these creators’ pages. An Android
// download alone doesn't tell us whether the browser build supports it.
const touch = new Set([
  "kodub.itch.io/polytrack",
  "nusan.itch.io/combo-pool",
  "studio-19.itch.io/swordfight",
  "poncle.itch.io/vampire-survivors",
]);
export const games = [
  ["kodub.itch.io/polytrack", "PolyTrack", "Time trial", "worlds"],
  ["srpelo.itch.io/the-high-house", "THE HIGH HOUSE", "Platformer", "arcade"],
  [
    "astrobardgames.itch.io/generic-fighter-maybe",
    "Generic Fighter Maybe",
    "Fighting demo",
    "arcade",
  ],
  [
    "m-iden.itch.io/electric-trains",
    "Electric Trains",
    "Train simulator",
    "worlds",
  ],
  ["nusan.itch.io/combo-pool", "Combo Pool", "Pool puzzle", "arcade"],
  [
    "plasmastarfish.itch.io/my-keyboard-is-full-of-ants",
    "My Keyboard is Full of Ants!",
    "Keyboard action",
    "arcade",
  ],
  ["studio-19.itch.io/swordfight", "Swordfight!!", "Duels", "arcade"],
  [
    "poncle.itch.io/vampire-survivors",
    "Vampire Survivors",
    "Survival demo",
    "arcade",
  ],
  ["pak-9.itch.io/pico-world-race", "Pico World Race", "Racing", "arcade"],
  [
    "edgarmendoza.itch.io/help-no-brake",
    "HELP! NO BRAKE",
    "Stunt driving",
    "arcade",
  ],
  [
    "flanne.itch.io/10-minutes-till-dawn",
    "10 Minutes Till Dawn",
    "Survival demo",
    "arcade",
  ],
  ["kultisti.itch.io/curseball", "Curseball", "Trick shots", "arcade"],
  [
    "rewindgames.itch.io/tanuki-sunset",
    "Tanuki Sunset Classic",
    "Downhill skating",
    "worlds",
  ],
].map(([path, title, genre, category]) => ({
  path,
  title,
  genre,
  category,
  touch: touch.has(path),
}));
