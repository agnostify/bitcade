import { Assent } from "./Assent";
import { useRef, useState, useEffect } from "react";
import {
  ArrowUpRight,
  Check,
  FileArchive,
  ImagePlus,
  Play,
  Rocket,
  Shuffle,
  Upload,
  X,
} from "lucide-react";
import { hasScoring } from "./competition";
import { DeviceChoice } from "./DeviceSupport";
import { CategoryField } from "./Categories";
import type { Category } from "./collection";
import { gameLink } from "./listing";
import { readCover, readGame } from "./gameFile";
import { worlds } from "./games";
import { PlayOptions, Preview } from "./Scoreboards";

export function Cartridge() {
  return (
    <svg
      viewBox="0 0 144 84"
      className="cartridge"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <g fill="currentColor">
        <path d="M15 27h4v6h6v4h-6v6h-4v-6H9v-4h6zm108-14h3v5h5v3h-5v5h-3v-5h-5v-3h5zM31 60h4v4h-4zm73-56h4v4h-4z" />
        <path
          fill="#84a169"
          d="M31 10h4v4h-4zm81 50h4v5h5v4h-5v5h-4v-5h-5v-4h5zM4 53h3v3H4zm132-7h4v4h-4z"
        />
      </g>
      <g className="cartBody">
        <path fill="#506c32" d="M47 14h56v4h4v54h-4v4H47v-4h-4V18h4z" />
        <path fill="currentColor" d="M43 8h48v4h6v6h4v48h-4v4H43v-4h-4V12h4z" />
        <path fill="#e2ffb4" d="M43 8h48v4H43zm-4 4h4v48h-4z" />
        <path fill="#8dc94b" d="M43 56h54v3H43zm0 6h54v3H43z" />
        <path fill="#1c2820" d="M49 16h42v35H49z" />
        <image href="/loopbadger.svg" x="54" y="18" width="32" height="32" />
        <path fill="currentColor" d="M64 52h12v12H64z" />
        <path fill="#476d20" d="M64 57h12v3h-3v3h-6v-3h-3z" />
      </g>
    </svg>
  );
}

type Props = {
  rehearsal?: boolean;
  source: "upload" | "link" | "studio";
  user: string;
  busy: boolean;
  error: string;
  clearError: () => void;
  publish: (data: object) => void;
};

export function UploadGame({
  rehearsal,
  source,
  user,
  busy,
  error,
  clearError,
  publish,
}: Props) {
  const linked = source === "link";
  const picker = useRef<HTMLInputElement>(null),
    coverPicker = useRef<HTMLInputElement>(null);
  const fileVersion = useRef(0);
  const [game, setGame] = useState<Awaited<ReturnType<typeof readGame>>>();
  const [url, setUrl] = useState(""),
    [touched, touch] = useState(false);
  const [reading, setReading] = useState(false),
    [coverBusy, setCoverBusy] = useState(false);
  const [fileError, setFileError] = useState(""),
    [coverError, setCoverError] = useState("");
  const [dragging, drag] = useState(false),
    [preview, show] = useState(false);
  const [fileDetails, editFile] = useState({
    title: "",
    description: "",
    cover: "",
    world: 1,
    mobile: false,
    category: "" as Category | "",
  });
  const [linkDetails, editLink] = useState({
    title: "",
    description: "",
    cover: "",
    world: 1,
    mobile: false,
    category: "" as Category | "",
  });
  const details = linked ? linkDetails : fileDetails;
  const edit = linked ? editLink : editFile;
  const [options, change] = useState({ boards: false, duels: false });
  const link = gameLink(url);
  const ready = linked ? !!link : !!game && !reading;
  const { title, description, world, cover } = details;
  const locked = busy || reading || coverBusy;
  const sourceTitle = useRef("");
  const suggested = useRef("");
  const loaded = useRef<HTMLDivElement>(null);
  useEffect(() => {
    show(false);
  }, [source]);
  useEffect(() => {
    if (game && loaded.current) loaded.current.focus({ preventScroll: true });
  }, [game]);
  function updateUrl(value: string) {
    setUrl(value);
    touch(false);
    clearError();
    const safe = gameLink(value);
    if (safe !== link) editLink((prev) => ({ ...prev, mobile: false }));
    if (!safe) return;
    const destination = new URL(safe);
    const path = destination.pathname.split("/").filter(Boolean).pop();
    const host = destination.hostname.replace(/^www\./, "").split(".")[0];
    const slug =
      path &&
      /^[a-z0-9_-]+$/i.test(path) &&
      !/^(index|game|play|app|\d+)$/i.test(path)
        ? path
        : host;
    const title = slug
      .replace(/[-_]+/g, " ")
      .trim()
      .replace(/\b[a-z]/g, (letter) => letter.toUpperCase())
      .slice(0, 40);
    if (!linkDetails.title || linkDetails.title === suggested.current) {
      editLink((prev) => ({ ...prev, title }));
    }
    suggested.current = title;
  }
  async function receive(file: File) {
    const key = ++fileVersion.current;
    show(false);
    clearError();
    setFileError("");
    setReading(true);
    setGame(undefined);
    try {
      const incoming = await readGame(file);
      if (key !== fileVersion.current) return;
      const scores = hasScoring(incoming.html);
      change({ boards: scores, duels: scores });
      setGame(incoming);
      const oldTitle = sourceTitle.current;
      sourceTitle.current = incoming.title;
      editFile((prev) => ({
        ...prev,
        mobile: false,
        title:
          !prev.title || prev.title === oldTitle ? incoming.title : prev.title,
      }));
    } catch (e) {
      if (key === fileVersion.current) setFileError((e as Error).message);
    } finally {
      if (key === fileVersion.current) setReading(false);
    }
  }
  async function chooseCover(file: File) {
    setCoverBusy(true);
    setCoverError("");
    clearError();
    try {
      const cover = await readCover(file);
      edit((prev) => ({ ...prev, cover }));
    } catch (e) {
      setCoverError(
        e instanceof DOMException
          ? "We couldn’t open that picture. Try another JPG, PNG or WebP."
          : (e as Error).message,
      );
    } finally {
      setCoverBusy(false);
    }
  }
  if (source === "studio") return null;
  return (
    <div className="uploader">
      <input
        ref={picker}
        hidden
        type="file"
        aria-label="Game file"
        accept=".html,.htm,.zip"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void receive(f);
        }}
      />
      {linked ? (
        <div className="urlEntry">
          <label>
            Game or store page
            <input
              autoFocus
              type="url"
              inputMode="url"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="https://…"
              value={url}
              maxLength={2048}
              disabled={busy}
              onChange={(e) => updateUrl(e.target.value)}
              onBlur={() => touch(true)}
              aria-invalid={!!url && touched && !link}
              aria-describedby="urlHint"
            />
          </label>
          <p id="urlHint" className="helper">
            Players open your link in a new tab. Linked games don’t have
            LoopBadger scores or duels.
          </p>
          {url && !link && (touched || !url.startsWith("https://")) && (
            <p role="alert">Paste a full link starting with https://</p>
          )}
          {link && (
            <a
              target="_blank"
              href={link}
              rel="noopener noreferrer"
              className="destination"
            >
              Preview on {new URL(link).host} <ArrowUpRight />
            </a>
          )}
        </div>
      ) : game ? (
        <div className="loadedFile" ref={loaded} tabIndex={-1}>
          <span role="status">
            <Check />
            {game.name}
          </span>
          <button
            type="button"
            disabled={locked}
            onClick={() => picker.current?.click()}
          >
            Change file
          </button>
          <button
            type="button"
            className="secondary"
            onClick={() => show(!preview)}
          >
            {preview ? <X /> : <Play />}
            {preview ? "Close preview" : "Preview"}
          </button>
        </div>
      ) : (
        <div
          className={"dropzone" + (dragging ? " dragging" : "")}
          onDragOver={(e) => {
            e.preventDefault();
            drag(true);
          }}
          onDragLeave={(e) => {
            if (
              !(e.relatedTarget instanceof Node) ||
              !e.currentTarget.contains(e.relatedTarget)
            )
              drag(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            drag(false);
            const files = e.dataTransfer.files;
            if (files.length === 1) void receive(files[0]);
            else
              setFileError(
                "Drop one HTML file or put all your game files in one ZIP.",
              );
          }}
        >
          <Cartridge />
          <h3>
            {dragging ? (
              "Drop to load your game"
            ) : (
              <>
                <span className="desktopDrop">Drop your game here</span>
                <span className="touchDrop">Pick a game to share</span>
              </>
            )}
          </h3>
          <p>
            One HTML file or a ZIP with <b>index.html</b>
          </p>
          <button
            type="button"
            className="primary"
            disabled={reading}
            onClick={() => picker.current?.click()}
          >
            <Upload />
            {reading ? "Opening game…" : "Choose game file"}
          </button>
          <p className="helper">1 MB max, including art and sound</p>
          {fileError && <p role="alert">{fileError}</p>}
        </div>
      )}
      {!linked && !game && (
        <details className="fileTips">
          <summary>
            <FileArchive />
            How do I prepare my game?
          </summary>
          <p>
            Choose the web export from your game editor. For a ZIP, include
            index.html and the scripts, styles, pictures and sounds it uses.
          </p>
          <p>
            For larger games or games that need an internet connection, choose
            Link and paste the game page.
          </p>
          <a href="/orbit-skip.html" download>
            Download a sample HTML game
          </a>
        </details>
      )}
      {!linked && preview && game && (
        <div className="playtest">
          <Preview game={{ world, mode: 0, speed: 2, html: game.html }} />
        </div>
      )}
      {ready && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!ready || locked || !title.trim() || !description.trim())
              return;
            publish({
              ...details,
              accepted: new FormData(e.currentTarget).get("accepted"),
              mode: 0,
              speed: 2,
              ...(linked
                ? { link, kind: "link" }
                : { ...options, html: game!.html, kind: game!.kind }),
            });
          }}
        >
          <div className="listingGrid">
            <div className="fields">
              <label>
                Game title
                <input
                  required
                  maxLength={40}
                  placeholder="Name your game"
                  value={title}
                  onChange={(e) => edit({ ...details, title: e.target.value })}
                />
              </label>
              <label>
                Description and controls
                <textarea
                  required
                  maxLength={200}
                  placeholder={
                    linked
                      ? "What makes it fun? Where can people play?"
                      : "What’s the goal? Which keys or taps do I use?"
                  }
                  value={description}
                  onChange={(e) =>
                    edit({ ...details, description: e.target.value })
                  }
                />
              </label>
              <small>{200 - description.length} characters left</small>
              <CategoryField
                value={details.category}
                change={(category) => edit({ ...details, category })}
              />
            </div>
            <div className="cardEditor">
              <h3>Game cover</h3>
              <p className="helper">
                This is how players will see it in the arcade.
              </p>
              <div className="card">
                <div className="pic">
                  <img
                    alt="Cover preview"
                    className="cover"
                    src={cover || "/" + world + ".png"}
                  />
                  <span>
                    {linked ? "External" : "Web game"}
                    {!linked && options.duels ? " · 1v1" : ""}
                  </span>
                </div>
                <div className="info">
                  <strong>{title.trim() || "Your game"}</strong>
                  <small>@{user || "you"}</small>
                  {linked && link && (
                    <small className="hostPreview">
                      <ArrowUpRight />
                      {new URL(link).host}
                    </small>
                  )}
                </div>
              </div>
              <div className="imageTools">
                <input
                  hidden
                  type="file"
                  aria-label="Cover image"
                  ref={coverPicker}
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (f) void chooseCover(f);
                  }}
                />
                <button
                  type="button"
                  disabled={locked}
                  onClick={() => coverPicker.current?.click()}
                >
                  <ImagePlus />
                  {coverBusy
                    ? "Loading…"
                    : cover
                      ? "Change image"
                      : "Add image"}
                </button>
                <button
                  type="button"
                  disabled={locked}
                  onClick={() => {
                    setCoverError("");
                    edit({
                      ...details,
                      cover: "",
                      world: cover ? world : (world + 1) % worlds.length,
                    });
                  }}
                >
                  {cover ? <X /> : <Shuffle />}
                  {cover ? "Remove" : "Shuffle"}
                </button>
              </div>
              {coverError && <p role="alert">{coverError}</p>}
            </div>
          </div>
          {!linked && (
            <details className="options">
              <summary>
                Leaderboards and duels{" "}
                <span>
                  {options.boards && options.duels
                    ? "Both on"
                    : options.boards || options.duels
                      ? "1 on"
                      : "Off"}
                </span>
              </summary>
              <PlayOptions upload options={options} onChange={change} />
            </details>
          )}
          <DeviceChoice
            mobile={details.mobile}
            busy={locked}
            change={(mobile) => edit({ ...details, mobile })}
          />
          {rehearsal && user && <Assent contribution />}
          <div className="publishRow">
            <p className="helper">
              Only share work you can publish. Your handle and anything you add
              will be public.
            </p>
            <button
              className="primary"
              disabled={locked || !title.trim() || !description.trim()}
            >
              <Rocket />
              {busy
                ? "Publishing…"
                : user
                  ? "Publish game"
                  : "Sign up to publish"}
            </button>
          </div>
          {error && <p role="alert">{error}</p>}
        </form>
      )}
    </div>
  );
}
