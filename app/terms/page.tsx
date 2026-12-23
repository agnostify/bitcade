import { LegalPage } from "../LegalPage";
import { contact } from "../policy";
export const metadata = { title: "Terms | LoopBadger" };

export default function Terms() {
  return (
    <LegalPage title="Arcade terms">
      <p>
        You can play as a guest. The arcade is for a general audience ages 13
        and up. New accounts and submissions, when available, are for adults 18
        and older.
      </p>
      <h2>Sharing your work</h2>
      <p>
        You keep your rights. Share only material you own or have permission to
        publish, including code, art, fonts, audio and people’s likenesses. Your
        handle, game, cover, scores and public posts can be visible to anyone.
      </p>
      <p>
        When you accept these terms and submit work, you give us a nonexclusive,
        worldwide, royalty-free license to copy, host, cache, resize covers,
        convert files for playback, distribute, display and perform the work
        through the arcade and its service providers. This excludes use in
        separate ads.
      </p>
      <p>
        The license ends when we remove the submission, except for technical
        copies pending deletion and records we must retain by law. You can{" "}
        <a href="/remove">request removal</a> or{" "}
        <a href={`mailto:${contact}?subject=LoopBadger%20appeal`}>
          appeal a decision
        </a>
        .
      </p>
      <h2>Play and community</h2>
      <p>
        Keep personal details private. Do not post harassment, sexual
        exploitation, intimate images without consent, unlawful material,
        malicious files or deceptive links. We may restrict accounts and remove
        content. See <a href="/dmca">copyright and repeat infringement</a>.
      </p>
      <p>
        XP and scores have no cash value. External games open on other sites
        with their own rules. A listing does not imply sponsorship. The arcade’s
        open-source license covers its original code and starter art. It does
        not grant rights to other people’s games.
      </p>
      <p>
        <a href="/picks/credits.txt">Cover credits</a> ·{" "}
        <a href="/notices.txt">Software and font notices</a>
      </p>
    </LegalPage>
  );
}
