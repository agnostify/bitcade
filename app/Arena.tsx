import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowRight,
  Check,
  Copy,
  Gamepad2,
  Play,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { codePattern, type Match, type Options } from "./competition";
import { coverURL, type Game } from "./games";
import { Player } from "./Player";
import { requestArena, Scores, Settings, Solo } from "./Scoreboards";

type Props = {
  game: Game;
  user: string;
  html?: string;
  playing: boolean;
  busy: boolean;
  invite: string;
  launch: () => Promise<unknown>;
  loadFile: () => Promise<string>;
  stop: () => void;
  member: () => boolean;
  save: (options: Options) => Promise<unknown>;
  more?: ReactNode;
  reactions?: ReactNode;
  children?: ReactNode;
};

/** Setup replaces the game above the button that opened it, so the keyboard goes there. */
const focusOn = (el: HTMLElement | null) => el?.focus();

export function Arena({
  game,
  user,
  html,
  playing,
  busy,
  invite,
  launch,
  loadFile,
  stop,
  member,
  save,
  more,
  reactions,
  children,
}: Props) {
  const [panel, show] = useState(!!invite),
    [code, enter] = useState(invite),
    [issue, warn] = useState(""),
    [pending, wait] = useState(false),
    [match, connect] = useState<{ room: Match; file?: string }>(),
    [revision, update] = useState(0);
  const refresh = () => update((v) => v + 1);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  async function begin(op: "join" | "create") {
    if (pending || busy || !member()) return;
    wait(true);
    warn("");
    try {
      const file = game.uploaded ? await loadFile() : undefined;
      if (!mounted.current) return;
      const m = await requestArena<Match>(game.id, op, { code });
      if (!mounted.current) return;
      connect({ room: m, file });
      history.replaceState(null, "", "#game/" + game.id + "/duel/" + m.code);
    } catch (e) {
      if (!mounted.current) return;
      warn((e as Error).message);
      stop();
    } finally {
      wait(false);
    }
  }
  function close() {
    stop();
    show(false);
    connect(undefined);
    enter("");
    warn("");
    history.replaceState(null, "", "#game/" + game.id);
    refresh();
  }
  // While someone plays or sets up a duel, the game takes the full width.
  const resting = !match && !playing && !(panel && !!game.duels);
  return (
    <div className={resting ? "gameLead" : undefined}>
      <div>
        {match ? (
          <Duel
            game={game}
            html={match.file}
            user={user}
            initial={match.room}
            onClose={close}
            refresh={refresh}
          />
        ) : panel && !!game.duels ? (
          <div className="roomPanel">
            <h3 tabIndex={-1} ref={invite ? undefined : focusOn}>
              60-second duel
            </h3>
            <p>Take as many runs as you like. Highest single score wins.</p>
            {!user && <small>Both players need a free account.</small>}
            <form
              className="join"
              onSubmit={(e) => {
                e.preventDefault();
                void begin("join");
              }}
            >
              <input
                aria-label="Room code"
                placeholder="Room code"
                autoCapitalize="characters"
                spellCheck={false}
                maxLength={8}
                value={code}
                onChange={(e) => enter(e.target.value.trim().toUpperCase())}
              />
              <button
                className={invite ? "primary" : "secondary"}
                disabled={pending || busy || !codePattern.test(code)}
              >
                Join room <ArrowRight />
              </button>
            </form>
            <button
              className={invite ? "secondary" : "primary"}
              disabled={pending || busy}
              onClick={() => begin("create")}
            >
              <Gamepad2 /> Create room
            </button>
            {issue && <p role="alert">{issue}</p>}
          </div>
        ) : playing ? (
          <>
            <Solo
              game={game}
              user={user}
              html={html}
              refresh={refresh}
              signIn={() => {
                stop();
                member();
              }}
            />
            <button onClick={stop}>Stop game</button>
          </>
        ) : (
          <button className="launch" disabled={busy} onClick={launch}>
            <img className="cover" src={coverURL(game)} alt="" />
            <span className="primary">
              <Play fill="currentColor" /> Play now
            </span>
          </button>
        )}
        {reactions}
      </div>
      <div className="gameAbout">
        {!match && (
          <>
            {children}
            {!!game.duels && (
              <div className="duelMenu">
                <button
                  aria-expanded={panel}
                  className={panel ? "active" : ""}
                  onClick={() => {
                    if (panel) close();
                    else {
                      stop();
                      show(true);
                    }
                  }}
                  disabled={pending || busy}
                >
                  {panel ? (
                    <>
                      <X /> Cancel duel
                    </>
                  ) : (
                    <>
                      <Users /> Play a friend <span>1v1</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </>
        )}
        {!!game.boards && (
          <Scores id={game.id} user={user} revision={revision} />
        )}
        {!match && !playing && user === game.author && (
          <Settings game={game} save={save} busy={busy} />
        )}
        {resting && more}
      </div>
    </div>
  );
}

function Duel({
  game,
  html,
  user,
  initial,
  onClose,
  refresh,
}: {
  game: Game;
  html?: string;
  user: string;
  initial: Match;
  onClose: () => void;
  refresh: () => void;
}) {
  const [room, set] = useState(initial),
    [now, tick] = useState(initial.now),
    [notice, warn] = useState(""),
    [closed, end] = useState(false),
    [copied, copy] = useState(false),
    [best, display] = useState(0),
    [starting, ready] = useState(false);
  const clock = useRef(initial.now - performance.now()),
    peak = useRef(0),
    generation = useRef(0);
  const { code, host, guest, start, until } = room;
  const isHost = user === host;
  const mine = isHost ? room.hostBest : room.guestBest;
  const theirs = isHost ? room.guestBest : room.hostBest;
  const rival = isHost ? guest : host;
  const finished = room.phase === "finished";
  const active =
    start > 0 && now >= start && now < until && !finished && !closed;
  const waiting = !start;
  const countdown = start > now;
  async function copyInvite() {
    const url =
      location.origin + "/?src=share#game/" + game.id + "/duel/" + code;
    try {
      await navigator.clipboard.writeText(url);
      copy(true);
    } catch {
      window.prompt("Copy this duel link", url);
    }
  }
  useEffect(() => {
    if (!start || finished || closed) return;
    const id = setInterval(() => tick(performance.now() + clock.current), 100);
    return () => clearInterval(id);
  }, [start, finished, closed]);
  // One short request per tick, never per frame. Finish on the server's
  // locked result, including after reconnects and backgrounded tabs.
  useEffect(() => {
    if (closed || finished) return;
    const token = ++generation.current;
    // Acknowledging a new personal best must not restart this timer.
    let acknowledged = isHost ? initial.hostBest : initial.guestBest;
    let timer: ReturnType<typeof setTimeout>;
    async function sync() {
      const sent = performance.now();
      const points = peak.current;
      try {
        const m = await requestArena<Match>(
          game.id,
          starting ? "start" : "sync",
          {
            code,
            ...(!starting && points > acknowledged ? { score: points } : {}),
          },
        );
        if (generation.current !== token) return;
        const received = performance.now();
        clock.current = m.now - (sent + received) / 2;
        const time = received + clock.current;
        tick(time);
        acknowledged = isHost ? m.hostBest : m.guestBest;
        set(m);
        warn("");
        if (starting) ready(false);
        if (m.phase === "finished") {
          refresh();
          return;
        }
        const delay = m.start === 0 ? 2200 : m.until - time < 3000 ? 420 : 1800;
        timer = setTimeout(sync, delay);
      } catch (e) {
        if (generation.current !== token) return;
        if ([400, 401, 403, 404].includes((e as { status: number }).status)) {
          warn((e as Error).message);
          end(true);
          return;
        }
        warn("Reconnecting…");
        timer = setTimeout(sync, 1500);
      }
    }
    timer = setTimeout(sync, starting ? 0 : 300);
    return () => {
      generation.current++;
      clearTimeout(timer);
    };
  }, [game.id, code, starting, closed, finished, isHost, initial]);
  function report(value: number) {
    if (performance.now() + clock.current >= until || value <= peak.current)
      return;
    peak.current = value;
    display(value);
  }
  function leave() {
    if (waiting && !closed)
      void requestArena(game.id, "leave", { code }).catch(() => {});
    onClose();
  }
  const result =
    mine === theirs
      ? "It's a tie!"
      : mine > theirs
        ? "You win!"
        : "@" + rival + " wins!";
  return (
    <div className="duel">
      {!closed && (
        <>
          {waiting ? (
            <div className="roomPanel">
              <h3>{guest ? "Both players are here" : "Invite a friend"}</h3>
              <strong className="roomCode">{code}</strong>
              {!guest && (
                <>
                  <p>
                    Share the link or give your friend this code. The room
                    closes after 10 minutes.
                  </p>
                  <button className="primary" onClick={copyInvite}>
                    {copied ? (
                      <>
                        <Check />
                        Link copied
                      </>
                    ) : (
                      <>
                        <Copy />
                        Copy invite link
                      </>
                    )}
                  </button>
                </>
              )}
              <div className="seat">
                <span>@{host}</span>
                <b>vs</b>
                <span>{guest ? "@" + guest : "Waiting…"}</span>
              </div>
              {guest &&
                (isHost ? (
                  <button
                    disabled={starting}
                    className="primary"
                    onClick={() => ready(true)}
                  >
                    Start duel
                  </button>
                ) : (
                  <p>Waiting for @{host} to start.</p>
                ))}
            </div>
          ) : (
            <>
              <div className="scoreLine">
                <div>
                  <span>You</span>
                  <strong>{active ? Math.max(best, mine) : mine}</strong>
                </div>
                <div className="clock">
                  {finished ? (
                    <Trophy />
                  ) : countdown ? (
                    "Ready"
                  ) : active ? (
                    Math.ceil((until - now) / 1000) + "s"
                  ) : (
                    "Time!"
                  )}
                </div>
                <div>
                  <span>@{rival}</span>
                  <strong>{theirs}</strong>
                </div>
              </div>
              {active ? (
                <Player {...game} html={html} seed={start} onScore={report} />
              ) : (
                <div
                  className="outcome"
                  style={{
                    backgroundImage:
                      "linear-gradient(#100e20bc,#100e20ed),url(" +
                      coverURL(game) +
                      ")",
                  }}
                >
                  <h3 aria-live="polite">
                    {finished
                      ? result
                      : countdown
                        ? Math.ceil((start - now) / 1000)
                        : "Checking scores…"}
                  </h3>
                  <p>
                    {finished
                      ? "Final score · " + mine + " to " + theirs
                      : countdown
                        ? "Best run in 60 seconds wins"
                        : "Waiting for both scores"}
                  </p>
                </div>
              )}
            </>
          )}
        </>
      )}
      {notice && <p role="status">{notice}</p>}
      <button onClick={leave}>
        {finished || closed ? "Back to game" : "Leave duel"}
      </button>
    </div>
  );
}
