import { useRef, useState } from "react";
import { Link2, Upload, Wand2 } from "lucide-react";
import { Cartridge } from "./UploadGame";

export function UploadInvite({
  guest,
  onFile,
}: {
  guest: boolean;
  onFile: (file: File) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, drag] = useState(false);
  const [error, warn] = useState("");

  return (
    <section
      className={"invite" + (dragging ? " dragging" : "")}
      aria-labelledby="invite-title"
      onDragOver={(event) => {
        event.preventDefault();
        drag(true);
      }}
      onDragLeave={(event) => {
        if (
          !(event.relatedTarget instanceof Node) ||
          !event.currentTarget.contains(event.relatedTarget)
        )
          drag(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        drag(false);
        const files = event.dataTransfer.files;
        if (files.length === 1) onFile(files[0]);
        else warn("Drop one HTML file or put all your game files in one ZIP.");
      }}
    >
      <Cartridge />
      <div className="pitch">
        <h2 id="invite-title">Get your game live</h2>
        <p>
          The three newest games appear here. Publish yours to earn{" "}
          <strong>100 XP.</strong>
        </p>
      </div>
      <input
        hidden
        type="file"
        ref={input}
        accept=".html,.htm,.zip"
        aria-label="Game file"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) onFile(file);
        }}
      />
      <button className="primary" onClick={() => input.current?.click()}>
        <Upload />
        Upload your game
      </button>
      <div className="inviteHint">
        {error ? (
          <span role="alert">{error}</span>
        ) : dragging ? (
          "Drop to load your game"
        ) : (
          <>
            <span className="dropHint">Drop an HTML or ZIP file here</span>
            <span className="tapHint">HTML or ZIP · 1 MB max</span>
            {guest && <span>Preview before you sign up.</span>}
          </>
        )}
      </div>
      <div className="alternatives">
        <a href="#Create/link">
          <Link2 />
          Link a game
        </a>
        <a href="#Create/studio">
          <Wand2 />
          Build in Studio
        </a>
      </div>
    </section>
  );
}
