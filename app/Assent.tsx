import { revision } from "./policy";

export function PolicyLinks({ compact = false }: { compact?: boolean }) {
  return (
    <span className="policyLinks">
      <a href="/privacy" target="_blank" rel="noopener">
        Privacy
      </a>
      <a href="/terms" target="_blank" rel="noopener">
        Terms
      </a>
      {!compact && (
        <>
          <a href="/remove" target="_blank" rel="noopener">
            Report abuse
          </a>
          <a href="/dmca" target="_blank" rel="noopener">
            Copyright
          </a>
        </>
      )}
    </span>
  );
}

export function Assent({ contribution = false }: { contribution?: boolean }) {
  return (
    <div className="assent">
      <label>
        <input type="checkbox" required name="accepted" value={revision} />
        <span>
          I’m at least 18 and accept the{" "}
          <a href="/terms" target="_blank" rel="noopener">
            Terms
          </a>
          .
          {contribution &&
            " I have the rights to share this work and allow the arcade to host and display it."}
        </span>
      </label>
    </div>
  );
}
