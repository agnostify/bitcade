import { LegalPage } from "../LegalPage";
export const metadata = { title: "Privacy | Slopcade" };

export default function Privacy() {
  return (
    <LegalPage title="Arcade privacy">
      <p>
        You can play without an account. Case Media Company LLC operates this
        arcade under the Agnostify brand. This notice explains how we handle
        arcade data alongside the{" "}
        <a href="https://agnostify.com/privacy">Agnostify privacy policy</a>.
      </p>
      <h2>What we use</h2>
      <p>
        Our hosting provider Vercel processes network and device information to
        serve the site. We use a hash of your network address to limit repeated
        account requests. A login cookie called arcade lasts up to 30 days.
      </p>
      <p>
        Accounts use a handle and a password hash. We store signup source,
        optional recovery email, login sessions and verification records. Resend
        delivers account emails. Joining the newsletter is a separate choice for
        adults.
      </p>
      <p>
        We store plays, link visits, likes, scores and duel records to run games
        and rankings. Reports and removal requests help us review abuse. We
        record acceptance of the terms when you agree to submit work.
      </p>
      <h2>Who can see your data</h2>
      <p>
        Anyone can see handles, published games, covers, posts and leaderboard
        scores. Keep personal details out of public content. Hosting, database
        and email providers process data for us. We may share notice details to
        resolve claims or comply with law.
      </p>
      <p>
        We don’t use cross-site advertising trackers in the arcade or change its
        behavior for Do Not Track signals. External games and sites can track
        visits under their own policies when you open them.
      </p>
      <h2>Your choices</h2>
      <p>
        Account data, scores and submissions can remain after a weekly ranking
        resets. Hiding a post leaves a moderation record. Email us to request
        access, correction or deletion. We sometimes need to verify a request or
        keep limited records for legal or safety reasons.
      </p>
      <p>
        The arcade is for ages 13 and up. Children under 13 should not submit
        information. If you think a child has shared personal details,{" "}
        <a href="/remove">contact us for removal</a>. We post changes here with
        a new date.
      </p>
    </LegalPage>
  );
}
