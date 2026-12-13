import { useState } from "react";
import { Check, Monitor, Smartphone } from "lucide-react";

const both = "Desktop and mobile";
const desktop = "Desktop only";

export function DeviceLabel({ mobile }: { mobile: boolean }) {
  return (
    <small className="deviceLabel">
      <Monitor aria-hidden />
      {mobile && <Smartphone aria-hidden />}
      {mobile ? both : desktop}
    </small>
  );
}

export function DeviceChoice({
  mobile,
  change,
  busy,
}: {
  mobile: boolean;
  change: (value: boolean) => void;
  busy: boolean;
}) {
  return (
    <fieldset className="deviceChoice" disabled={busy}>
      <legend>Where can people play?</legend>
      <p className="helper">
        Choose Desktop and mobile only after testing touch controls on a phone.
      </p>
      <div className="deviceOptions">
        {[true, false].map((value) => (
          <label key={String(value)}>
            <input
              type="radio"
              name="devices"
              checked={mobile === value}
              onChange={() => change(value)}
            />
            {value ? both : desktop}
          </label>
        ))}
      </div>
      <p className="deviceHint" role="status">
        {mobile
          ? "Your game can appear in Discover."
          : "You can publish to Browse and share a link. Desktop-only games won’t appear in Discover (For You)."}
      </p>
    </fieldset>
  );
}

export function DeviceSettings({
  mobile,
  busy,
  save,
}: {
  mobile: boolean;
  busy: boolean;
  save: (value: boolean) => Promise<boolean | undefined>;
}) {
  const [choice, choose] = useState<boolean | null>(null);
  return choice === null ? (
    <button disabled={busy} onClick={() => choose(mobile)}>
      Change devices
    </button>
  ) : (
    <div className="deviceSettings">
      <DeviceChoice mobile={choice} change={choose} busy={busy} />
      <div className="actions">
        <button
          type="button"
          className="primary"
          disabled={busy || choice === mobile}
          onClick={async () => {
            if (await save(choice)) choose(null);
          }}
        >
          <Check aria-hidden /> Save changes
        </button>
        <button type="button" disabled={busy} onClick={() => choose(null)}>
          Cancel
        </button>
      </div>
    </div>
  );
}
