import { useEffect, useRef, useState } from "react";
import { ChevronDown, Trophy, Users, RefreshCw, Check } from "lucide-react";
import {
  hasScoring,
  scoreExample,
  type Board,
  type Options,
} from "./competition";
import type { Game } from "./games";
import { Player } from "./Player";

export async function requestArena<T>(
  id: number,
  op: string,
  fields: object = {},
): Promise<T> {
  const res = await fetch("/api", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "arena", id, op, ...fields }),
    signal: AbortSignal.timeout(8000),
    keepalive: op === "score",
  });
  const data = await res.json();
  if (!res.ok)
    throw Object.assign(new Error(data.error || "Try again."), {
      status: res.status,
    });
  return data;
}

export function PlayOptions({
  options,
  onChange,
  upload,
}: {
  options: Options;
  onChange: (next: Options) => void;
  upload: boolean;
}) {
  const [copied, copy] = useState(false);
  return (
    <fieldset className="playOptions">
      <legend>Competition</legend>
      <label>
        <Trophy />
        <span>
          Leaderboards<small>Save weekly and all-time high scores.</small>
        </span>
        <input
          type="checkbox"
          checked={options.boards}
          onChange={(e) => onChange({ ...options, boards: e.target.checked })}
        />
      </label>
      <label>
        <Users />
        <span>
          Live duels<small>Two players compete for 60 seconds.</small>
        </span>
        <input
          type="checkbox"
          checked={options.duels}
          onChange={(e) => onChange({ ...options, duels: e.target.checked })}
        />
      </label>
      {upload && (
        <details open={options.boards || options.duels}>
          <summary>Connect your HTML score</summary>
          <p>
            For either option, add this line after your game changes its score.
            Replace the last <code>score</code> with your points variable if
            needed.
          </p>
          <pre>{scoreExample}</pre>
          <button
            type="button"
            className="active"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(scoreExample);
                copy(true);
              } catch {
                window.prompt("Copy this scoring line", scoreExample);
              }
            }}
          >
            {copied ? "Copied" : "Copy scoring line"}
          </button>
          <p>
            Send whole numbers from 0 to 999,999,999. Check the preview before
            publishing.
          </p>
        </details>
      )}
    </fieldset>
  );
}

export function Preview({
  game,
}: {
  game: Pick<Game, "world" | "mode" | "speed"> & { html: string };
}) {
  const [points, setPoints] = useState<number>();
  return (
    <>
      <Player {...game} onScore={setPoints} />
      <p role="status" className="fine">
        {points !== undefined
          ? "Score received · " + points
          : game.html
            ? hasScoring(game.html)
              ? "Waiting for a score from your game…"
              : "Try your game before publishing."
            : "Play to test scoring."}
      </p>
    </>
  );
}

export function Settings({
  game,
  save,
  busy,
}: {
  game: Game;
  save: (value: Options) => Promise<unknown>;
  busy: boolean;
}) {
  const [options, change] = useState({
    boards: !!game.boards,
    duels: !!game.duels,
  });
  const [saved, done] = useState(false);
  return (
    <details className="competitionSettings">
      <summary>Competition settings</summary>
      <PlayOptions
        upload={!!game.uploaded}
        options={options}
        onChange={(v) => {
          done(false);
          change(v);
        }}
      />
      <p className="fine">
        Turning off duels closes open rooms. Turning off leaderboards hides
        saved scores.
      </p>
      <button
        disabled={busy}
        className="secondary"
        onClick={async () => {
          if (await save(options)) done(true);
        }}
      >
        Save settings
      </button>
      {saved && (
        <span className="saved" role="status">
          <Check /> Saved
        </span>
      )}
    </details>
  );
}

export function Scores({
  id,
  user,
  revision,
}: {
  id: number;
  user: string;
  revision: number;
}) {
  const [open, setOpen] = useState(false),
    [view, select] = useState<keyof Board>("week"),
    [data, set] = useState<Board>(),
    [error, warn] = useState(""),
    [refresh, reload] = useState(0);
  useEffect(() => {
    if (!open) return;
    let live = true;
    warn("");
    requestArena<Board>(id, "board")
      .then((x) => {
        if (live) set(x);
      })
      .catch((e) => {
        if (live) {
          set(undefined);
          warn(e.message);
        }
      });
    return () => {
      live = false;
    };
  }, [id, open, refresh, revision]);
  const rows = data?.[view];
  return (
    <div className="scoreBox">
      <button
        className="scoreHeading"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
      >
        <Trophy />
        High scores
        <ChevronDown />
      </button>
      {open && (
        <>
          <div className="scoreFilters">
            <button
              aria-pressed={view === "week"}
              onClick={() => select("week")}
            >
              This week
            </button>
            <button aria-pressed={view === "all"} onClick={() => select("all")}>
              All time
            </button>
            <button
              onClick={() => reload((n) => n + 1)}
              aria-label="Refresh high scores"
            >
              <RefreshCw />
            </button>
          </div>
          {error ? (
            <p role="alert">{error}</p>
          ) : !rows ? (
            <p>Loading scores…</p>
          ) : !rows.length ? (
            <p>No scores yet. Set the first record!</p>
          ) : (
            <ol className="standings">
              {rows.map(({ name, points }) => (
                <li key={name} className={name === user ? "mine" : ""}>
                  <b>#{1 + rows.findIndex((r) => r.points === points)}</b>
                  <span>@{name}</span>
                  <strong>{points.toLocaleString("en-US")}</strong>
                </li>
              ))}
            </ol>
          )}
          <small>
            Top 10 ·{" "}
            {view === "week"
              ? "Resets Monday at 00:00 UTC"
              : "Best score per player"}
          </small>
        </>
      )}
    </div>
  );
}

// A run can restart within one play session. Only send an improved high
// score. Coalesce bursts from an HTML game, including repeated frame events.
export function Solo({
  game,
  html,
  user,
  refresh,
  signIn,
  autoStart,
}: {
  game: Game;
  html?: string;
  user: string;
  refresh: () => void;
  signIn: () => void;
  autoStart?: boolean;
}) {
  const [best, setBest] = useState(0),
    [saved, confirm] = useState(0),
    [issue, warn] = useState("");
  const peak = useRef(0),
    sent = useRef(0),
    next = useRef(0);
  const timer = useRef<number | undefined>(undefined);
  function send() {
    window.clearTimeout(timer.current);
    timer.current = undefined;
    const score = peak.current;
    if (!user || !game.boards || score <= sent.current) return;
    sent.current = score;
    next.current = Date.now() + 1200;
    requestArena(game.id, "score", { score })
      .then(() => {
        confirm((prev) => Math.max(prev, score));
        refresh();
      })
      .catch((e) => {
        if (sent.current === score) {
          sent.current = 0;
          warn(e.message);
        }
      });
  }
  function score(points: number) {
    if (!game.boards || points <= peak.current) return;
    peak.current = points;
    setBest(points);
    if (!user || timer.current !== undefined || issue) return;
    timer.current = window.setTimeout(
      send,
      Math.max(0, next.current - Date.now()),
    );
  }
  // Flush a queued final point when a player immediately presses Stop.
  useEffect(() => {
    const flush = () => {
      if (timer.current !== undefined) send();
    };
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [user, game.id, game.boards]);
  return (
    <>
      <Player {...game} html={html} onScore={score} autoStart={autoStart} />
      {!!game.boards && (
        <div className="soloBest">
          <Trophy /> Best this session <b>{best.toLocaleString("en-US")}</b>
          {!user ? (
            <button onClick={signIn}>Sign up to rank</button>
          ) : issue ? (
            <>
              <small role="alert">{issue}</small>
              <button
                onClick={() => {
                  warn("");
                  send();
                }}
              >
                Retry score
              </button>
            </>
          ) : (
            best > 0 && (
              <small role="status">{saved >= best ? "Saved" : "Saving…"}</small>
            )
          )}
        </div>
      )}
    </>
  );
}
