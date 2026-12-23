import { LegalPage } from "../LegalPage";
import { contact } from "../policy";
export const metadata = { title: "Report abuse or request removal | Slopcade" };

export default function Removal() {
  return (
    <LegalPage title="Report abuse or request removal">
      <p>
        Email{" "}
        <a href={`mailto:${contact}?subject=Slopcade%20removal`}>{contact}</a>{" "}
        with the page link, game title or comment location and what happened.
        Anyone can report a problem without an account. Never send the image,
        video, password or a copy of the game.
      </p>
      <h2>Intimate images shared without consent</h2>
      <p>
        If the image shows you, you or your authorized representative can
        request removal. This includes altered and AI-generated images. Put
        “Urgent Slopcade removal” in the subject if you can.
      </p>
      <ul>
        <li>
          Identify the image and where it appears. Include any other locations
          you know about.
        </li>
        <li>
          Explain briefly why you believe in good faith that it was shared
          without your consent.
        </li>
        <li>
          Give a way to reach you and include your physical or electronic
          signature. An authorized representative can sign for you.
        </li>
      </ul>
      <p>
        The federal TAKE IT DOWN Act requires covered services to remove the
        image as soon as possible, within 48 hours of a valid request, and make
        reasonable efforts to find and remove known identical copies.
      </p>
      <h2>Other requests</h2>
      <p>
        To remove your own submission, including one you posted as a minor, send
        your handle and the page link. We may ask you to verify ownership.
        Removing a post here cannot erase copies other people saved or reposted.
      </p>
      <p>
        For copied games, art or music, see{" "}
        <a href="/dmca">copyright notices</a>. For account requests, see{" "}
        <a href="/privacy">privacy</a>.
      </p>
    </LegalPage>
  );
}
