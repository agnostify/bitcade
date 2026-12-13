export const roundMs = 60_000;
export const codePattern = /^[A-Z2-9]{8}$/;
const scoreType = "slopcade:score";
const legacyScoreType = "bitcade:score";
export const scoreExample = `parent.postMessage({ type: "${scoreType}", score: score }, "*")`;
export const hasScoring = (html: string) =>
  html.includes(scoreType) || html.includes(legacyScoreType);
export const isScoreType = (type: unknown) =>
  type === scoreType || type === legacyScoreType;
export const validScore = (points: unknown): points is number =>
  typeof points === "number" &&
  Number.isSafeInteger(points) &&
  points >= 0 &&
  points <= 999_999_999;

export type Options = { boards: boolean; duels: boolean };
export type Standing = { name: string; points: number };
export type Board = { week: Standing[]; all: Standing[] };
export type Match = {
  code: string;
  host: string;
  guest: string;
  hostBest: number;
  guestBest: number;
  start: number;
  until: number;
  now: number;
  phase: "waiting" | "countdown" | "playing" | "settling" | "finished";
};
