import { LegalPage } from "../LegalPage";
import { contact } from "../policy";
export const metadata = { title: "Copyright | LoopBadger" };

export default function Copyright() {
  return (
    <LegalPage contactInBody title="Copyright and takedowns">
      <p>
        To report a game, cover, link or comment that infringes your copyright,
        email{" "}
        <a href={`mailto:${contact}?subject=LoopBadger%20copyright`}>
          {contact}
        </a>
        . You can write without signing in.
      </p>
      <h2>What to include</h2>
      <ul>
        <li>
          Identify your copyrighted work or provide a representative list.
        </li>
        <li>
          Identify the material or link to remove and give us enough detail to
          find it.
        </li>
        <li>
          Include your name, mailing address, phone number and email address.
        </li>
        <li>
          State that you believe in good faith that the owner, its agent and the
          law do not authorize the disputed use.
        </li>
        <li>
          State that the information is accurate and, under penalty of perjury,
          that you’re authorized to act for the owner.
        </li>
        <li>Sign the notice electronically or by hand.</li>
      </ul>
      <h2>If we removed your work by mistake</h2>
      <p>
        Send a signed counter-notice with your name, address, phone number and
        the material’s former location. State under penalty of perjury that you
        believe in good faith the removal resulted from a mistake or
        misidentification.
      </p>
      <p>
        Include consent to the appropriate federal court’s jurisdiction and
        acceptance of service from the claimant or their agent. Read the{" "}
        <a href="https://www.copyright.gov/512/">
          Copyright Office instructions
        </a>{" "}
        before filing. We may share your notice and contact details with the
        other party.
      </p>
      <p>
        We remove infringing material and, in appropriate circumstances,
        terminate the accounts of repeat infringers.
      </p>
    </LegalPage>
  );
}
