const site = "https://agnostify.com/";
const newsletter = site + "newsletter";
const subject = "Your LoopBadger verification code";
const expiry = "It expires in 10 minutes.";
const notice = "Didn’t request a code? You can ignore this email.";
const signup = "Join the newsletter";

export function verificationEmail(name: string, code: string) {
  const instruction = `Enter this code in LoopBadger for @${name}.`;
  const text = `Verify your email

${code}

${instruction}
${expiry}

${notice}

LoopBadger by Agnostify
${site}

${signup}
${newsletter}`;

  const safeInstruction = instruction
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
  const html = `<!doctype html>
<html lang="en" dir="ltr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="format-detection" content="telephone=no">
  <title>${subject}</title>
</head>
<body style="margin:0;padding:0;background:#0c0d12">
  <div lang="en" dir="ltr" style="background:#0c0d12;padding:32px 16px 16px;text-align:center;font-family:Arial,Helvetica,sans-serif;color:#f6f6fa">
    <div style="max-width:420px;margin:0 auto">
      <img src="https://slopcade.agnostify.com/loopbadger.png" width="64" height="64" alt="LoopBadger" style="display:block;margin:0 auto;border:0">
      <h1 style="margin:18px 0 20px;font-size:26px;line-height:32px;letter-spacing:-0.6px">Verify your email</h1>
      <div style="border:1px solid #363743;border-radius:14px;background:#1b1c25;padding:18px 0;color:#bdff60;font:bold 34px/42px 'Courier New',monospace;letter-spacing:4px;white-space:nowrap;-webkit-user-select:all;user-select:all">${code}</div>
      <p style="margin:20px 0 0;font-size:16px;line-height:24px;overflow-wrap:anywhere">${safeInstruction}<br>${expiry}</p>
      <p style="margin:16px 0 24px;color:#b6b6c4;font-size:14px;line-height:21px">${notice}</p>
      <div style="border-top:1px solid #32333e;padding-top:12px;color:#b6b6c4;font-size:14px;line-height:22px">
        LoopBadger by <a href="${site}" style="display:inline-block;padding:11px 0;color:#f6f6fa;text-decoration:underline">Agnostify</a><br>
        <a href="${newsletter}" style="display:inline-block;padding:11px 0;color:#bdff60;text-decoration:underline">${signup}</a>
      </div>
    </div>
  </div>
</body>
</html>`;
  return { subject, text, html };
}
