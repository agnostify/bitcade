import { createHash, randomInt, randomBytes, scrypt } from "node:crypto";
import { promisify } from "node:util";
import { first, query, finishReset } from "./storage";
import { verificationEmail } from "./verificationEmail";

const test = !process.env.VERCEL && process.env.BITCADE_TEST_MAIL === "1";
export const mailEnabled =
  test ||
  !!(
    process.env.RESEND_API_KEY &&
    (process.env.VERCEL_ENV === "production" || !process.env.VERCEL)
  );
export const validEmail = (value: string) =>
  value.length <= 254 &&
  /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,63}$/.test(value);
const digest = (kind: string, email: string, name: string, code: string) =>
  createHash("sha256")
    .update(JSON.stringify([kind, email, name, code]))
    .digest("hex");
const generic =
  "If this address is verified, we’ll send a code. Check your inbox and spam folder.";
const retry =
  "We couldn’t send a code. Try again later. You can still log in with your handle.";
type Result = { message: string; error?: boolean };
export async function requestCode(
  kind: "verify" | "reset",
  email: string,
  user: string,
): Promise<Result> {
  if (!mailEnabled || !validEmail(email))
    return { message: "Enter a valid email address.", error: true };
  const reset = kind === "reset";
  const failed = reset ? { message: generic } : { message: retry, error: true };
  const owner = await first("SELECT name FROM mailboxes WHERE email=?", email);
  const name = reset ? String(owner?.name || "") : user;
  if (
    !name ||
    (!reset &&
      (owner || (await first("SELECT name FROM mailboxes WHERE name=?", user))))
  )
    return failed;
  const now = Date.now();
  const code = String(randomInt(10000000, 100000000));
  const proof = digest(kind, email, name, code);
  await query("DELETE FROM challenges WHERE created<=?", now - 600000);
  // The cooldown is separate from the usable code. Never replace a delivered
  // code until the quota checks pass and the provider accepts its successor.
  const inserted = await query(
    "INSERT INTO challenges(email,kind,name,proof,created,attempts) VALUES(?,?,?,?,?,0) ON CONFLICT(email,kind) DO UPDATE SET name=excluded.name,proof=excluded.proof,created=excluded.created,attempts=0 WHERE challenges.created<=?",
    email,
    "cooldown-" + kind,
    name,
    "",
    now,
    now - 60000,
  );
  if (!inserted.changes)
    return reset
      ? { message: generic }
      : {
          message: "Wait a minute before requesting another code.",
          error: true,
        };
  // Leave room for other Agnostify mail and reserve the last ten for recovery.
  const day = Math.floor(now / 86400000);
  try {
    await query("DELETE FROM mail_by_user WHERE day<?", day - 1);
    const personal = await query(
      "INSERT INTO mail_by_user VALUES(?,?,?,1) ON CONFLICT(day,name,kind) DO UPDATE SET sent=mail_by_user.sent+1 WHERE mail_by_user.sent<3",
      day,
      name,
      kind,
    );
    if (!personal.changes) throw Error();
    const allowed = await query(
      "INSERT INTO mail_usage VALUES(?,1) ON CONFLICT(day) DO UPDATE SET sent=mail_usage.sent+1 WHERE mail_usage.sent<?",
      day,
      reset ? 80 : 70,
    );
    if (!allowed.changes) throw Error();
    const message = reset
      ? {
          subject: "Reset your LoopBadger password",
          text: `Your LoopBadger code is ${code}. Enter it in LoopBadger within 10 minutes to reset the password for @${name}. If you didn’t request this, ignore this message.`,
        }
      : verificationEmail(name, code);
    const response = await fetch(
      test ? "http://127.0.0.1:3241/mail" : "https://api.resend.com/emails",
      {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(7000),
        headers: {
          "Content-Type": "application/json",
          ...(!test
            ? { Authorization: "Bearer " + process.env.RESEND_API_KEY }
            : {}),
        },
        body: JSON.stringify({
          from: "LoopBadger <slopcade@agnostify.com>",
          to: [email],
          ...message,
        }),
      },
    );
    if (!response.ok) throw Error();
    await query(
      "INSERT INTO challenges(email,kind,name,proof,created,attempts) VALUES(?,?,?,?,?,0) ON CONFLICT(email,kind) DO UPDATE SET name=excluded.name,proof=excluded.proof,created=excluded.created,attempts=0 WHERE challenges.created < excluded.created",
      email,
      kind,
      name,
      proof,
      now,
    );
  } catch {
    return failed;
  }
  return {
    message: reset ? generic : "Check your inbox for an eight-digit code.",
  };
}
export async function confirmCode(
  kind: "verify" | "reset",
  email: string,
  user: string,
  code: string,
  password: string,
) {
  if (!mailEnabled || !validEmail(email) || !/^\d{8}$/.test(code)) return false;
  const row = await first(
    "UPDATE challenges SET attempts=attempts+1 WHERE kind=? AND email=? AND created>? AND attempts<5 AND (kind='reset' OR name=?) RETURNING name,proof",
    kind,
    email,
    Date.now() - 600000,
    user,
  );
  if (!row) return false;
  const proof = digest(kind, email, String(row.name), code);
  if (proof !== row.proof) return false;
  if (kind === "reset") {
    const salt = randomBytes(32).toString("hex");
    const hash = (await promisify(scrypt)(password, salt, 64)) as Buffer;
    return finishReset(email, proof, salt, hash);
  }
  const used = await query(
    "DELETE FROM challenges WHERE kind='verify' AND email=? AND proof=? AND name=? AND created>?",
    email,
    proof,
    user,
    Date.now() - 600000,
  );
  return (
    !!used.changes &&
    !!(
      await query(
        "INSERT INTO mailboxes VALUES(?,?) ON CONFLICT DO NOTHING",
        user,
        email,
      )
    ).changes
  );
}
