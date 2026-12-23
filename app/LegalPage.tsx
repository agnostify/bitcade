import { PolicyLinks } from "./Assent";
import { contact, revision } from "./policy";

export function LegalPage({
  title,
  contactInBody = false,
  children,
}: {
  title: string;
  contactInBody?: boolean;
  children: React.ReactNode;
}) {
  return (
    <main className="legalPage">
      <a href="/#Browse">← Slopcade</a>
      <h1>{title}</h1>
      <p className="fine">
        Operated by Case Media Company LLC · Agnostify · Updated {revision}
      </p>
      {children}
      {!contactInBody && (
        <p>
          Contact <a href={`mailto:${contact}`}>{contact}</a>.
        </p>
      )}
      <PolicyLinks />
    </main>
  );
}
