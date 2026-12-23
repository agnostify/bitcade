import { revision } from "../policy";

export const paused =
  !!process.env.VERCEL || process.env.SLOPCADE_PAUSED === "1";
export const rehearsal = !paused && process.env.SLOPCADE_REHEARSAL === "1";

export function contributionError(action: unknown, accepted: unknown) {
  if (action !== "signup" && action !== "publish" && action !== "post") return;
  if (paused) return "New accounts and posts are paused. You can still play.";
  if (rehearsal && accepted !== revision)
    return "Read and accept the current terms before continuing.";
}
