import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  ArrowUpRight,
  ChevronUp,
  ChevronDown,
  CircleAlert,
  Heart,
  Link2,
  MessageCircle,
  Play,
  X,
  Check,
  LoaderCircle,
  Info,
} from "lucide-react";
import { Game, coverURL, worlds } from "./games";
import { byline, credit } from "./collection";
import { Solo } from "./Scoreboards";

type Props = {
  games: Game[];
  user: string;
  busy: boolean;
  paused?: boolean;
  launch: (game: Game) => Promise<string>;
  visit: (game: Game) => void;
  like: (game: Game) => void;
  details: (game: Game, discussion?: boolean) => void;
  copy: (game: Game) => Promise<boolean>;
  signup: () => void;
};

function GameCaption({
  game,
  details,
  playing,
  error,
}: {
  game: Game;
  details?: Props["details"];
  playing?: boolean;
  error?: string;
}) {
  const pick = credit(game);
  const host = game.link ? new URL(game.link).host : null;
  const Title = details ? "h1" : "span";
  return (
    <div className={pick ? "gameCaption picked" : "gameCaption"}>
      <div>
        <Title className="cardTitle" title={game.title}>
          {game.title}
        </Title>
        {pick ? (
          <button className="maker" onClick={() => details?.(game)}>
            {byline(game)}
          </button>
        ) : (
          <span className="maker">{byline(game)}</span>
        )}
      </div>
      {pick && <p className="pickSummary">{pick.description}</p>}
      {!playing && (
        <p className={host ? "offsiteHost" : undefined}>
          {host ? (
            <>
              <b title={host}>{host}</b> Opens in a new tab
            </>
          ) : game.id <= worlds.length ? (
            [
              "Tap to jump over the blocks.",
              "Drag to dodge the blocks.",
              "Drag to catch the gold.",
            ][game.mode]
          ) : (
            game.description
          )}
        </p>
      )}
      {!playing && !!game.uploaded && (
        <small className="communityNotice">
          Community game. Never enter passwords or personal information in the
          player.
        </small>
      )}
      {error && (
        <span role="alert">
          <CircleAlert />
          {error}
        </span>
      )}
    </div>
  );
}

function GameStage({
  game,
  user,
  launch,
  visit,
  signup,
  like,
  details,
  copy,
  busy,
  paused,
}: Omit<Props, "games"> & { game: Game }) {
  const [file, setFile] = useState<string>();
  const [pending, wait] = useState(false);
  const [error, warn] = useState("");
  const [copied, confirm] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const external = game.link ? new URL(game.link) : null;
  const playing = file !== undefined;
  const host = external?.host;

  // The card unmounts when it leaves the feed. A late file belongs only
  // to that card, never the next game, even if the user swipes back.
  async function start() {
    if (pending || playing || external) return;
    wait(true);
    warn("");
    try {
      setFile(await launch(game));
    } catch (e) {
      warn(
        e instanceof Error ? e.message : "Game unavailable. Try the next game.",
      );
    } finally {
      wait(false);
    }
  }

  useEffect(() => {
    if (!copied) return;
    const timeout = window.setTimeout(() => confirm(false), 2200);
    return () => clearTimeout(timeout);
  }, [copied]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        e.repeat ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        document.querySelector("dialog[open]")
      )
        return;
      if (
        e.key === " " &&
        !external &&
        !playing &&
        (e.target === document.body ||
          e.target === button.current ||
          (e.target instanceof HTMLElement && e.target.matches(".reels")))
      ) {
        e.preventDefault();
        button.current?.click();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [playing, host]);

  function stop() {
    setFile(undefined);
    requestAnimationFrame(() => button.current?.focus({ preventScroll: true }));
  }
  return (
    <>
      <div className={"stage" + (playing ? " inPlay" : "")}>
        {!playing && !external && (
          <button
            className="startRun"
            onClick={start}
            ref={button}
            disabled={pending}
          >
            <span className="primary stageCta">
              {pending ? (
                <LoaderCircle className="spin" />
              ) : (
                <Play fill="currentColor" />
              )}
              {pending ? "Loading game…" : "Play now"}
            </span>
          </button>
        )}
        {external && (
          <a
            className="primary stageCta openOffsite"
            href={external.href}
            target="_blank"
            rel="noopener noreferrer nofollow ugc"
            onClick={() => visit(game)}
          >
            Open game <ArrowUpRight />
          </a>
        )}
        {playing && (
          <Solo
            game={game}
            html={file}
            user={user}
            refresh={() => {}}
            signIn={() => {
              stop();
              signup();
            }}
            autoStart
          />
        )}
        <GameCaption
          game={game}
          details={details}
          playing={playing}
          error={error}
        />
        {playing && (
          <button className="endRun" onClick={stop}>
            <X />
            Stop game
          </button>
        )}
      </div>
      <div className="feedActions">
        <button
          className={game.liked ? "active" : ""}
          aria-label={game.liked ? "Unlike" : "Like"}
          data-label={game.liked ? "Unlike" : "Like"}
          disabled={busy}
          onClick={() => like(game)}
        >
          <Heart fill={game.liked ? "currentColor" : "none"} />
          {game.likes || null}
        </button>
        {(!paused || !!game.comments) && (
          <button
            aria-label="Discuss"
            data-label="Discuss"
            onClick={() => details(game, true)}
          >
            <MessageCircle />
            {game.comments || null}
          </button>
        )}
        <button
          aria-label="Copy game link"
          data-label="Link"
          onClick={async () => confirm(await copy(game))}
        >
          {copied ? <Check className="active" /> : <Link2 />}
        </button>
        <button
          aria-label="Game details"
          data-label="Details"
          onClick={() => details(game)}
        >
          <Info />
        </button>
        <span className="copyNote" role="status">
          {copied ? "Link copied" : ""}
        </span>
      </div>
    </>
  );
}

// With no index, every game is a place to stop.
function stopNear(el: HTMLElement, at?: number) {
  for (const [i, reel] of [...el.children].entries())
    (reel as HTMLElement).style.scrollSnapAlign =
      at !== undefined && Math.abs(i - at) > 1 ? "none" : "";
}

export function GameFeed(props: Props) {
  const { games } = props;
  const scroller = useRef<HTMLDivElement>(null);
  const [activeId, select] = useState<number>(
    () =>
      games.find((game) => game.id === history.state?.feedGame)?.id ??
      games[0]?.id,
  );
  const current = Math.max(
    0,
    games.findIndex((game) => game.id === activeId),
  );
  // Follow the swipe for artwork and titles only. The player stays put
  // until scrollend so a cancelled drag never restarts the game.
  const [visible, setVisible] = useState(current);
  function indexAt(el: HTMLDivElement) {
    return Math.max(
      0,
      Math.min(games.length - 1, Math.round(el.scrollTop / el.clientHeight)),
    );
  }
  // Snap to the saved game when returning, or when a catalog refresh
  // inserts a new upload ahead of the current game.
  const positioned = useRef<{ id: number; index: number } | null>(null);
  useLayoutEffect(() => {
    const el = scroller.current;
    const last = positioned.current;
    if (el && (!last || (last.id === activeId && last.index !== current))) {
      el.scrollTop = current * el.clientHeight;
      setVisible(current);
    }
    positioned.current = { id: activeId, index: current };
  }, [current, activeId]);
  // Read the latest catalog without cancelling a pending swipe when
  // a Like updates the list between the last scroll and its idle timer.
  const settleAt = useEffectEvent((el: HTMLDivElement) => {
    if (!el.clientHeight) return;
    const next = games[indexAt(el)];
    if (next) select(next.id);
  });
  // A long, fast swipe can carry past the next game before the browser
  // picks where to stop, which skips it. While a swipe is moving, leave
  // only the games on either side of it as places to stop. Settling, or a
  // change in the number of games, restores them all.
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const nearest = () => Math.round(el.scrollTop / el.clientHeight);
    const touch = (e: TouchEvent) => {
      if (e.touches.length === 1 && el.clientHeight) stopNear(el, nearest());
    };
    // A tap never scrolls, so nothing settles after it.
    const lift = (e: TouchEvent) => {
      if (e.touches.length) return;
      if (Math.abs(el.scrollTop - nearest() * el.clientHeight) < 1)
        stopNear(el);
    };
    el.addEventListener("touchstart", touch, { passive: true });
    el.addEventListener("touchend", lift);
    el.addEventListener("touchcancel", lift);
    return () => {
      stopNear(el);
      el.removeEventListener("touchstart", touch);
      el.removeEventListener("touchend", lift);
      el.removeEventListener("touchcancel", lift);
    };
  }, [games.length]);
  const hasGames = games.length > 0;
  // A drag can cross the midpoint and reverse. Keep the original player
  // mounted until the browser has settled on a different game.
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const settle = () => {
      stopNear(el);
      settleAt(el);
    };
    if ("onscrollend" in el) {
      el.addEventListener("scrollend", settle);
      return () => el.removeEventListener("scrollend", settle);
    }
    // Older browsers can pause partway through a drag. Wait until the
    // finger is lifted and momentum scrolling stops.
    const target: HTMLDivElement = el;
    let timer: number;
    let held = false;
    const idle = () => {
      clearTimeout(timer);
      if (!held) timer = window.setTimeout(settle, 120);
    };
    const hold = () => {
      held = true;
      clearTimeout(timer);
    };
    const release = (e: TouchEvent) => {
      held = e.touches.length > 0;
      idle();
    };
    target.addEventListener("scroll", idle);
    target.addEventListener("touchstart", hold, { passive: true });
    target.addEventListener("touchend", release);
    target.addEventListener("touchcancel", release);
    return () => {
      clearTimeout(timer);
      target.removeEventListener("scroll", idle);
      target.removeEventListener("touchstart", hold);
      target.removeEventListener("touchend", release);
      target.removeEventListener("touchcancel", release);
    };
  }, [hasGames]);
  const count = games.length;
  const next = games[(current + 1) % count];
  function move(by: number) {
    const target = scroller.current;
    if (!target || count < 2) return;
    const n = (current + by + count) % count;
    const animate =
      Math.abs(n - current) === 1 &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollTo({
      top: n * target.clientHeight,
      behavior: animate ? "smooth" : "instant",
    });
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        document.querySelector("dialog[open]") ||
        (e.target instanceof HTMLElement &&
          e.target.closest("input,textarea,select,[contenteditable]"))
      )
        return;
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      if (e.key === "ArrowUp" && e.target instanceof HTMLCanvasElement) return;
      e.preventDefault();
      if (!e.repeat) move(e.key === "ArrowDown" ? 1 : -1);
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [current, count]);
  if (!count) return <p>Game unavailable.</p>;
  return (
    <section className="feed" aria-label="Discover games">
      <div
        ref={scroller}
        onScroll={({ currentTarget }) => {
          if (currentTarget.clientHeight) setVisible(indexAt(currentTarget));
        }}
        className="reels"
        tabIndex={0}
        aria-label="Games"
      >
        {games.map((game, i) => (
          <div className="reel" key={game.id} inert={i !== current}>
            {(i === current || Math.abs(i - visible) <= 3) && (
              <div
                data-art={
                  game.uploaded || game.customCover || game.pick
                    ? "cover"
                    : "world"
                }
                className={"scene world" + game.world}
                style={{ backgroundImage: "url(" + coverURL(game) + ")" }}
              >
                {i === current ? (
                  <GameStage key={props.user} {...props} game={game} />
                ) : (
                  <div className="stage">
                    <GameCaption game={game} />
                    <span
                      className="primary stageCta"
                      data-label={game.link ? "Open game" : "Play now"}
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
      {count > 1 && (
        <div className="feedSteps">
          <button aria-label="Previous game" onClick={() => move(-1)}>
            <ChevronUp />
          </button>
          <span className="counter" aria-live="polite">
            <span className="sr-only">{games[current].title} </span>
            {current + 1} / {count}
          </span>
          <button aria-label="Next game" onClick={() => move(1)}>
            <ChevronDown />
          </button>
        </div>
      )}
      {count > 1 && (
        <button className="upNext" onClick={() => move(1)}>
          <img src={coverURL(next)} alt="" />
          <span>
            <small>
              {current === count - 1 ? (
                "Back to the first game"
              ) : (
                <>
                  <span className="swipeHint">Swipe up</span>
                  <span className="scrollHint">Scroll</span> for the next game
                </>
              )}
            </small>
            <strong>{next.title}</strong>
          </span>
          {current === count - 1 ? <ChevronUp /> : <ChevronDown />}
        </button>
      )}
    </section>
  );
}
