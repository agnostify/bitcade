"use client";
import { useState, useEffect, useRef, FormEvent } from "react";
import {
  Gamepad2,
  Trophy,
  Plus,
  Search,
  Play,
  LayoutGrid,
  ChevronRight,
  Heart,
  MessageSquare,
  Users,
  X,
  Upload,
  ArrowUpRight,
  Star,
  Wand2,
  ArrowLeft,
  Check,
  CodeXml,
  Shuffle,
  Compass,
  Send,
  Link2,
  Download,
} from "lucide-react";
import {
  Game,
  State,
  modes,
  worlds,
  starters,
  coverURL,
  gameLabel,
} from "./games";
import { arcadeFetch } from "./load.mjs";
import { Assent, PolicyLinks } from "./Assent";
import { Popular } from "./Popular";
import { GameFeed } from "./GameFeed";
import { UploadGame } from "./UploadGame";
import { Arena } from "./Arena";
import { PlayOptions, Preview } from "./Scoreboards";
import { codePattern } from "./competition";
import { Categories, CategoryField } from "./Categories";
import {
  byline,
  credit,
  categoryOf,
  categoryName,
  isCategory,
  type Category,
} from "./collection";
import { DeviceLabel, DeviceSettings } from "./DeviceSupport";

function GameCredit({ game }: { game: Game }) {
  const item = credit(game);
  if (!item) return null;
  const repo = item.repo && "https://github.com/" + item.repo;
  const ownCover = !item.cover.endsWith(".svg");
  return (
    <div className="credit">
      {item.madeWith && <small>Made with {item.madeWith}</small>}
      {game.author !== "bitcade" && <small>Listed by @{game.author}</small>}
      {(repo || ownCover) && (
        <div>
          {repo && (
            <>
              <a href={repo} target="_blank" rel="noopener noreferrer">
                <CodeXml /> Source code
              </a>
              <a
                href={repo + "/blob/HEAD/" + item.licenseFile}
                target="_blank"
                rel="noopener noreferrer"
              >
                {item.license} code license
              </a>
            </>
          )}
          {ownCover && (
            <a
              href="/picks/credits.txt"
              target="_blank"
              rel="noopener noreferrer"
            >
              Cover credits
            </a>
          )}
        </div>
      )}
    </div>
  );
}

/** The maker's name, linked to their own page when we know it. */
function MadeBy({ game }: { game: Game }) {
  const item = credit(game);
  if (!item) return <p className="madeBy">{byline(game)}</p>;
  return (
    <p className="madeBy">
      <a
        href={
          item.site ||
          (item.repo
            ? "https://github.com/" + item.repo.split("/")[0]
            : item.link)
        }
        target="_blank"
        rel="noopener noreferrer"
      >
        {byline(game)} <ArrowUpRight />
      </a>
    </p>
  );
}

const initial: State = {
  paused: true,
  games: worlds.map((title, i) => ({
    id: i + 1,
    title,
    description: starters[i],
    author: "bitcade",
    world: i,
    mode: [0, 1, 2, 1, 2, 0][i],
    speed: 2,
    likes: 0,
    players: 0,
    comments: 0,
    liked: 0,
    uploaded: 0,
    mobile: 1,
  })),
  posts: [],
  xp: 0,
  user: "",
  ai: false,
};
const sorts = ["Most popular", "Newest", "Most liked"];
const draft = {
  title: "",
  description: "",
  world: 2,
  speed: 2,
  mode: 0,
  html: "",
};
function Logo() {
  return (
    <img
      className="mascot"
      src="/slopcrate.svg"
      width="40"
      height="40"
      alt=""
    />
  );
}
async function publicGame(id: number) {
  const file = await arcadeFetch("/api/game?id=" + id, {
    credentials: "omit",
  });
  if (!file.ok)
    throw Error(
      file.status === 404
        ? "Game unavailable."
        : "Could not load the game. Try again.",
    );
  return (await file.json()).html as string;
}
async function call(id = 0, data?: object) {
  const r = await arcadeFetch(
    "/api?id=" + id,
    data
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...data, separateFile: true }),
        }
      : { cache: "no-store" },
  );
  const d = await r.json();
  if (!r.ok)
    throw Error(
      r.status === 404 ? "Game unavailable." : d.error || "Please try again.",
    );
  if (
    data &&
    "action" in data &&
    data.action === "play" &&
    d.id &&
    d.games.find((game: Game) => game.id === d.id)?.uploaded
  ) {
    d.html = await publicGame(d.id);
  }
  return d;
}
export default function Arcade() {
  const [s, set] = useState(initial),
    [page, go] = useState("Discover"),
    [q, search] = useState(""),
    [filter, selectFilter] = useState<Category | "">(""),
    [studioCategory, setStudioCategory] = useState<Category | "">(""),
    [startAt, focusGame] = useState(0),
    [sort, sortBy] = useState(0),
    [auth, sign] = useState(""),
    [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [playing, play] = useState(false),
    [reply, to] = useState(0),
    [thread, topic] = useState(false),
    [d, edit] = useState(draft),
    [preview, test] = useState(false),
    [prompt, idea] = useState(""),
    [notice, tell] = useState(""),
    [method, choose] = useState<"upload" | "link" | "studio">("upload");
  const creation = s.uploads ? method : "studio";
  const [studioFeatures, setStudioFeatures] = useState({
    boards: true,
    duels: true,
  });
  const [address, addressTo] = useState("");
  const [mailNotice, mailTell] = useState("");
  const [loading, loadingGame] = useState(true);
  const [imported, importGame] = useState(false);
  const [copyLabel, setCopy] = useState("Copy game link");
  const requested = useRef(0);
  const source = useRef("direct");
  async function copyGame(g: Game) {
    const link =
      location.origin +
      "/?src=share#" +
      (g.link || !g.mobile ? "game/" : "Discover/") +
      g.id;
    try {
      await navigator.clipboard.writeText(link);
      setCopy("Link copied");
      return true;
    } catch {
      window.prompt("Copy your game link", link);
      return false;
    }
  }
  function saveDraft() {
    const { title, description, mode, world, speed } = d;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(
        [
          JSON.stringify(
            {
              // Keep new exports readable by earlier Studio versions.
              format: "bitcade/1",
              category: studioCategory,
              title,
              description,
              mode,
              world,
              speed,
              ...studioFeatures,
            },
            null,
            2,
          ),
        ],
        { type: "application/json" },
      ),
    );
    a.download =
      (title.trim().replace(/[^a-z0-9_-]/gi, "-") || "my-game") +
      ".slopcrate.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  async function openDraft(f?: File) {
    if (!f) return;
    try {
      if (f.size > 16000) throw Error();
      const {
        format,
        title,
        description,
        mode,
        world,
        speed,
        boards,
        duels,
        category,
      } = JSON.parse(await f.text());
      if (
        (format !== "slopcade/1" && format !== "bitcade/1") ||
        typeof title !== "string" ||
        title.length > 40 ||
        typeof description !== "string" ||
        description.length > 200 ||
        ![world, mode, speed].every(Number.isInteger) ||
        mode < 0 ||
        mode > 2 ||
        world < 0 ||
        world > 5 ||
        speed < 1 ||
        speed > 5
      )
        throw Error();
      edit({ title, description, mode, world, speed, html: "" });
      setStudioCategory(isCategory(category) ? category : "");
      setStudioFeatures({ boards: boards !== false, duels: duels !== false });
      importGame(true);
      choose("studio");
      test(true);
      warn("");
    } catch {
      warn("Choose a game file exported from Studio.");
    }
  }
  const dialog = useRef<HTMLDialogElement>(null);
  const game = s.games.find(
      (g) => g.id === s.id && g.id === Number(page.split("/")[1]),
    ),
    filtered = s.games.filter((g) => !filter || categoryOf(g) === filter),
    eligible = filtered.filter((g) => g.mobile),
    startersFirst = eligible
      .filter((g) => g.id <= worlds.length)
      .sort((a, b) => a.id - b.id),
    community = eligible.filter((g) => g.id > worlds.length && !g.pick),
    featured = eligible.filter((g) => g.pick),
    first =
      eligible.find((g) => g.id === startAt) ||
      // Open on a game that plays right here, not one that leaves the site.
      startersFirst[0] ||
      featured[0] ||
      community[0],
    feed = first
      ? [
          first,
          ...[...community, ...featured, ...startersFirst].filter(
            (g) => g !== first,
          ),
        ]
      : [];
  const categoryPath = (base: string, value = filter) =>
    "#" + base + (value ? "/" + value : "");
  function filterGames(next: Category | "") {
    // Changing a filter is local. Keep the search text and don't re-fetch games.
    if (loading || filter === next) return;
    history.replaceState(
      { ...history.state, feedGame: undefined },
      "",
      categoryPath(page, next),
    );
    focusGame(0);
    selectFilter(next);
  }
  const discover = page === "Discover" && !q;
  const ranked = [...(page === "Browse" ? filtered : s.games)].sort(
    (a, b) => b.players - a.players || b.likes - a.likes || a.id - b.id,
  );
  const list = (
    sort === 0
      ? ranked
      : [...filtered].sort((a, b) =>
          sort === 1 ? b.id - a.id : b.likes - a.likes || b.id - a.id,
        )
  ).filter((g) =>
    (
      g.title +
      " " +
      byline(g) +
      " " +
      (credit(g)?.repo || "") +
      " " +
      (credit(g)?.madeWith || "") +
      " " +
      categoryName(g) +
      " " +
      g.author +
      " " +
      (gameLabel(g) + (g.uploaded ? " HTML ZIP" : ""))
    )
      .toLowerCase()
      .includes(q.toLowerCase()),
  );
  useEffect(() => {
    if (auth) dialog.current?.showModal();
    else {
      dialog.current?.close();
      mailTell("");
      addressTo("");
    }
    warn("");
  }, [auth]);
  useEffect(() => {
    // Redirect services sometimes append campaign parameters after the hash.
    if (location.hash.startsWith("#Jam?")) {
      const url = new URL(location.href);
      url.search = url.hash.slice(4);
      url.hash = "Jam";
      history.replaceState(null, "", url);
    }
    function sync() {
      source.current =
        new URLSearchParams(location.search).get("src") || "direct";
      const request = ++requested.current;
      loadingGame(true);
      setCopy("Copy game link");
      const route = location.hash.slice(1) || "Discover";
      // New shares and saved /play links both land on a ready card.
      // Attribution can be removed by a messenger and must never start a game.
      const shared =
        route.match(/^Discover\/(\d+)$/) ?? route.match(/^game\/(\d+)\/play$/);
      const sharedId = shared ? Number(shared[1]) : 0;
      const method =
        route === "Create/studio"
          ? "studio"
          : route === "Create" || route === "Create/link"
            ? "link"
            : "upload";
      const group = route.match(/^(Discover|Browse)\/([a-z]+)$/);
      const pick = route.match(/^pick\/([a-z0-9-]+)$/);
      const rawCategory = group?.[2];
      selectFilter(isCategory(rawCategory) ? rawCategory : "");
      const path = group
        ? group[1]
        : pick || shared
          ? "Discover"
          : route.startsWith("Create/")
            ? "Create"
            : route;
      go(path);
      focusGame(sharedId);
      if (path === "Jam" || path === "Create") choose(method);
      search("");
      play(false);
      to(0);
      topic(false);
      warn("");
      tell("");
      test(false);
      window.scrollTo(0, 0);
      const current = sharedId || Number(path.split("/")[1]) || 0;
      call(current)
        .then((v) => {
          if (
            request === requested.current &&
            (location.hash.slice(1) || "Discover") === route
          ) {
            if (pick) {
              const target = v.games.find(
                (g: Game) => credit(g)?.slug === pick[1],
              );
              if (target) {
                location.replace("#game/" + target.id);
                return;
              }
              go("Unavailable");
            }
            if (shared) {
              const target = v.games.find((g: Game) => g.id === sharedId);
              if (!target) go("Unavailable");
              else if (target.link || !target.mobile) go("game/" + sharedId);
            }
            set(v);
          }
        })
        .catch((e) => {
          if (request === requested.current) {
            set((prev) => ({ ...prev, id: 0, html: undefined, posts: [] }));
            if (e.message !== "Game unavailable.")
              warn("Could not load games. Refresh to retry.");
          }
        })
        .finally(() => {
          if (request === requested.current) loadingGame(false);
        });
    }
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  useEffect(() => {
    if (page.endsWith("/discussion") && !loading)
      document.getElementById("discussion")?.focus();
    if (notice.startsWith("Published") && !loading)
      document.getElementById("publishedGame")?.focus({ preventScroll: true });
  }, [notice, loading, page]);
  function open(g: Game) {
    location.hash = "game/" + g.id;
  }
  // Opening a new tab is independent of an in-flight Like. Never replace
  // the feed or its pending edits with the catalog returned by this request.
  async function visit(g: Game) {
    if (!s.user || !g.link) return;
    const request = requested.current;
    try {
      const v = await call(g.id, { action: "visit", id: g.id });
      if (request !== requested.current || page === "Discover") return;
      const updated = v.games.find((item: Game) => item.id === g.id);
      if (updated)
        set((prev) => ({
          ...prev,
          games: prev.games.map((item) =>
            item.id === g.id ? { ...item, players: updated.players } : item,
          ),
        }));
    } catch {
      if (request === requested.current) warn("Could not count this visit.");
    }
  }
  function member() {
    if (s.user) return true;
    sign(s.paused ? "login" : "signup");
    return false;
  }
  function report(post?: number) {
    if (s.paused && !s.user) {
      window.location.assign("/remove");
      return;
    }
    if (member()) void run("report", { post });
  }
  async function run(
    action: string,
    values: object = {},
    form?: HTMLFormElement,
  ) {
    if (busy) return;
    const request = ++requested.current;
    wait(true);
    if (action === "report") tell("");
    warn("");
    try {
      // Guest starts only need the public file. The game page already has
      // the catalog and discussion, and only members affect rankings.
      if (action === "play" && !s.user && s.id) {
        const html = await publicGame(s.id);
        if (request === requested.current) {
          set({ ...s, html });
          play(true);
        }
        return;
      }
      const v = await call(s.id, {
        action,
        id: s.id,
        source: source.current,
        ...values,
      });
      if (request !== requested.current) return;
      if (v.id === s.id && action !== "play" && playing) v.html = s.html;
      if (action === "generate") {
        edit({ ...d, ...v });
        test(true);
        return;
      }
      if (action === "sendCode" || action === "forgot") {
        addressTo(String((values as { email: string }).email));
        mailTell(v.message);
        sign(action === "sendCode" ? "verify" : "reset");
        return;
      }
      if (action === "reset") {
        mailTell(v.message);
        sign("login");
        return;
      }
      set(v);
      if (action === "signup" || action === "login") play(false);
      if (action === "signup" && v.mailMessage) {
        addressTo(String((values as { email: string }).email));
        mailTell(v.mailMessage);
        sign(v.mailError ? "ready" : "verify");
        return;
      }
      if (action === "verify") mailTell("");
      sign("");
      form?.reset();
      if (action === "report") tell("Report received. Thank you.");
      if (action === "play") {
        play(true);
        return true;
      }
      if (action === "devices") {
        tell("Device support updated.");
        return true;
      }
      if (action === "settings") return true;
      if (action === "post") {
        to(0);
        topic(false);
      }
      if (action === "publish") {
        edit(draft);
        setStudioCategory("");
        setStudioFeatures({ boards: true, duels: true });
        importGame(false);
        idea("");
        choose("upload");
        location.hash = "game/" + v.id;
        setTimeout(() => {
          if (location.hash === "#game/" + v.id)
            tell("Published! You earned 100 XP.");
        }, 180);
      }
      if (action === "logout") location.hash = "Discover";
    } catch (e) {
      warn((e as Error).message);
    } finally {
      wait(false);
      if (request === requested.current) loadingGame(false);
    }
  }
  function submit(e: FormEvent<HTMLFormElement>, action: string, parent = 0) {
    e.preventDefault();
    if (action === "post" && !member()) return;
    run(
      action,
      { ...Object.fromEntries(new FormData(e.currentTarget)), parent },
      e.currentTarget,
    );
  }
  const cover = (g: Game) => (
    <img className="cover" alt="" src={coverURL(g)} loading="lazy" />
  );
  const stats = (g: Game) => (
    <span className="stats">
      <Users />
      {g.players}
      <Heart />
      {g.likes}
      <MessageSquare />
      {g.comments}
    </span>
  );
  const card = (g: Game) => (
    <button className="card" key={g.id} onClick={() => open(g)}>
      <div className="pic">
        {cover(g)}
        <span>
          {gameLabel(g)}
          {!!g.duels && " · 1v1"}
        </span>
      </div>
      <div className="info">
        <strong>{g.title}</strong>
        <small className="hook">{(credit(g) || g).description}</small>
        <div className="cardFoot">
          <small className="by">{byline(g)}</small>
          {!!(g.players || g.likes) && stats(g)}
          <DeviceLabel mobile={!!g.mobile} />
        </div>
      </div>
    </button>
  );
  const row = (g: Game) => (
    <button key={g.id} className="rank pick" onClick={() => open(g)}>
      {cover(g)}
      <span>
        <strong>{g.title}</strong>
        <small className="hook">{(credit(g) || g).description}</small>
      </span>
      <ChevronRight className="go" aria-hidden />
    </button>
  );
  // Likes and Report stay under the game, whether or not someone is playing.
  const reactions = game && (
    <div className="row gameStats">
      <button
        className={game.liked ? "active" : ""}
        onClick={() => member() && run("like")}
      >
        <Heart fill={game.liked ? "currentColor" : "none"} />
        {game.likes} likes
      </button>
      {!!game.players && (
        <span>
          {game.players} weekly {game.link ? "visitor" : "player"}
          {game.players === 1 ? "" : "s"}
        </span>
      )}
      {game.id > worlds.length && (
        <button onClick={() => report()}>Report game</button>
      )}
    </div>
  );
  // Games like this one first, so there is always somewhere to go next.
  const more = game && (
    <section className="moreGames">
      <h3>More games</h3>
      {ranked
        .filter((g) => g.id !== game.id)
        .sort(
          (a, b) =>
            +(categoryOf(b) === categoryOf(game)) -
            +(categoryOf(a) === categoryOf(game)),
        )
        .slice(0, 3)
        .map(row)}
    </section>
  );
  // Only a game someone played this week earns a place.
  const played = ranked.filter((g) => g.players),
    unplayed = ranked.filter((g) => !g.players);
  const board = (full = false) => (
    <aside>
      <div className="row">
        <h2>
          <Trophy /> Leaderboard
        </h2>
        {!full && (
          <a href="#Leaderboard" aria-label="Full leaderboard">
            <ArrowUpRight />
          </a>
        )}
      </div>
      <p>
        {ranked.some((g) => g.link)
          ? "Players and link visitors"
          : "Unique players"}{" "}
        · Last 7 days
      </p>
      {played.slice(0, full ? undefined : 5).map((g, i) => (
        <button key={g.id} className="rank" onClick={() => open(g)}>
          <b>{i + 1}</b>
          {cover(g)}
          <span>
            <strong>{g.title}</strong>
            <small>{byline(g)}</small>
          </span>
          <Users />
          {g.players}
          <ChevronRight className="go" aria-hidden />
        </button>
      ))}
      {full && !played.length && !loading && !error && (
        <div className="noPlays">
          <p>No plays counted this week yet. The first game played takes #1.</p>
          {unplayed[0] && (
            <button className="primary" onClick={() => open(unplayed[0])}>
              {unplayed[0].link ? (
                <>
                  <ArrowUpRight /> View
                </>
              ) : (
                <>
                  <Play fill="currentColor" /> Play
                </>
              )}{" "}
              {unplayed[0].title}
            </button>
          )}
        </div>
      )}
      {!full && (
        <a className="all" href="#Leaderboard">
          View leaderboard <ChevronRight />
        </a>
      )}
    </aside>
  );
  const composer = (parent = 0) => (
    <form onSubmit={(e) => submit(e, "post", parent)}>
      {thread && !parent && (
        <input
          name="subject"
          placeholder="Thread title"
          required
          maxLength={100}
        />
      )}
      <textarea
        name="body"
        required
        maxLength={1500}
        placeholder={
          parent
            ? "Write a reply…"
            : thread
              ? "Start the discussion…"
              : "Leave a comment…"
        }
      />
      {s.rehearsal && <Assent contribution />}
      <button className="primary" disabled={busy}>
        <Send />
        {parent ? "Reply" : thread ? "Post thread" : "Comment"}
      </button>
    </form>
  );
  const details = game && (
    <>
      <GameCredit game={game} />
      <div className="deviceSummary">
        <DeviceLabel mobile={!!game.mobile} />
        {s.user === game.author &&
        (game.uploaded || game.link) &&
        !game.pick ? (
          <DeviceSettings
            key={game.id}
            busy={busy}
            mobile={!!game.mobile}
            save={(mobile) => run("devices", { mobile })}
          />
        ) : null}
      </div>
      {!!game.jam && !s.paused && (
        <a className="jamLink" href="#Jam">
          <Gamepad2 />
          Enter the One Button Jam
        </a>
      )}
    </>
  );
  return (
    <>
      <header className={discover ? "feedHeader" : undefined}>
        <nav>
          <a className="brand" href="#Discover" onClick={() => search("")}>
            <Logo />
            SlopCrate
          </a>
          <div className="links">
            <a
              className={page === "Discover" ? "active" : ""}
              href={categoryPath("Discover")}
              onClick={() => search("")}
            >
              <Compass />
              Discover
            </a>
            <a
              className={page === "Browse" ? "active browseLink" : "browseLink"}
              href={categoryPath("Browse")}
            >
              <LayoutGrid />
              Browse
            </a>
            <a
              className={page === "Leaderboard" ? "active" : ""}
              href="#Leaderboard"
            >
              <Trophy />
              Leaderboard
            </a>
          </div>
          <label className="search">
            <Search />
            <input
              aria-label="Search games"
              type="search"
              value={q}
              placeholder="Search"
              onChange={(e) => {
                if (page !== "Browse") {
                  history.pushState(null, "", categoryPath("Browse"));
                  go("Browse");
                }
                search(e.target.value);
              }}
            />
          </label>
          {s.paused ? (
            <a
              href="/remove"
              className="create"
              aria-label="Report abuse or request removal"
            >
              Report
            </a>
          ) : (
            <a className="create" href="#Create">
              <Plus />
              {s.uploads ? "Add game" : "Create game"}
            </a>
          )}
          {s.user ? (
            <a className="primary" href="#Profile">
              Lv. {1 + Math.floor(s.xp / 200)}
              <span className="navXP">{s.xp} XP</span>
            </a>
          ) : s.paused ? (
            <button className="primary" onClick={() => sign("login")}>
              Log in
            </button>
          ) : (
            <>
              <button className="login" onClick={() => sign("login")}>
                Log in
              </button>
              <button className="primary" onClick={() => sign("signup")}>
                Sign up
              </button>
            </>
          )}
        </nav>
      </header>
      <main className={discover ? "feedPage" : undefined}>
        {error &&
          !auth &&
          (!(page === "Create" || page === "Jam") || creation === "studio") && (
            <p role="alert">{error}</p>
          )}
        {discover && !loading && (
          <Categories value={filter} change={filterGames} />
        )}
        {discover ? (
          loading ? (
            <div className="feedLoading" role="status">
              Loading game…
            </div>
          ) : !feed.length ? (
            <div className="emptyCategory">
              <p>
                {filtered.length
                  ? "No games in this category support mobile yet."
                  : "No games in this category yet."}
              </p>
              <a href={categoryPath("Browse")}>See all games in Browse</a>
              {!s.paused && <a href="#Create">Add a game</a>}
              <button onClick={() => filterGames("")}>Show all games</button>
            </div>
          ) : (
            <GameFeed
              games={feed}
              user={s.user}
              key={filter + "-" + startAt}
              busy={busy}
              paused={s.paused}
              launch={async (g) => {
                if (!s.user) return publicGame(g.id);
                const result = await call(g.id, {
                  action: "play",
                  id: g.id,
                  source: source.current,
                });
                if (result.id !== g.id || (g.uploaded && !result.html))
                  throw Error("Game unavailable. Try the next game.");
                return result.html || "";
              }}
              visit={visit}
              copy={copyGame}
              like={(g) => {
                if (member()) void run("like", { id: g.id });
              }}
              details={(g, discussion) => {
                // Back from a discussion should land on the same game.
                history.replaceState({ ...history.state, feedGame: g.id }, "");
                location.hash =
                  "game/" + g.id + (discussion ? "/discussion" : "");
              }}
              signup={() => member()}
            />
          )
        ) : page === "Browse" ? (
          <>
            {!q && !s.paused && (
              <section className="jam">
                <div>
                  <strong>One Button Jam</strong>
                  <span>Make a game you can play with one key or tap.</span>
                </div>
                <a className="secondary" href="#Jam">
                  <Trophy />
                  Enter the jam
                </a>
              </section>
            )}
            <div
              className={
                "columns" + (ranked.some((g) => g.players) ? "" : " unranked")
              }
            >
              <section>
                <div className="row heading">
                  <h2>{q ? "Search results" : "Explore games"}</h2>
                  <select
                    className="sortSelect"
                    aria-label="Sort games"
                    value={sort}
                    onChange={(e) => sortBy(+e.target.value)}
                  >
                    {sorts.map((t, i) => (
                      <option key={t} value={i}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="browseFilters">
                  <Categories value={filter} change={filterGames} />
                  <div className="sortRow">
                    <div className="tabs" role="group" aria-label="Sort games">
                      {sorts.map((t, i) => (
                        <button
                          key={t}
                          className={sort === i ? "selected" : ""}
                          aria-pressed={sort === i}
                          onClick={() => sortBy(i)}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                    <button
                      className="surprise"
                      aria-label="Surprise me"
                      disabled={!list.length}
                      onClick={() =>
                        open(list[Math.floor(Math.random() * list.length)])
                      }
                    >
                      <Shuffle />
                      <span>Surprise me</span>
                    </button>
                  </div>
                </div>
                {sort === 0 && <Popular filter={filter} query={q} />}
                {sort === 0 && list.length > 0 && (
                  <h3 className="localTitle">On SlopCrate</h3>
                )}
                <div className="cards">{list.map(card)}</div>
                {!list.length && (
                  <p>
                    No matches on SlopCrate.{" "}
                    {q ? (
                      <button onClick={() => search("")}>Clear search</button>
                    ) : (
                      <button onClick={() => filterGames("")}>
                        Show all games
                      </button>
                    )}
                  </p>
                )}
              </section>
              {ranked.some((g) => g.players) && board()}
            </div>
          </>
        ) : page === "Leaderboard" ? (
          <div className="boardPage">
            {board(true)}
            {unplayed.length > 0 && !loading && !error && (
              <section>
                <h3>
                  {played.length ? "Not played this week" : "Pick a game"}
                </h3>
                <div className="picks">
                  {unplayed.slice(0, 12).map((g) => (
                    <button
                      key={g.id}
                      className="rank pick"
                      onClick={() => open(g)}
                    >
                      {cover(g)}
                      <span>
                        <strong>{g.title}</strong>
                        <small className="hook">
                          {(credit(g) || g).description}
                        </small>
                      </span>
                      <em>{g.link ? "View" : "Play"}</em>
                    </button>
                  ))}
                </div>
                <a className="all" href="#Browse">
                  Browse all games <ChevronRight />
                </a>
              </section>
            )}
          </div>
        ) : page === "Profile" ? (
          <section className="narrow">
            <h2>
              <Logo />@{s.user}
            </h2>
            <p>
              Level {1 + Math.floor(s.xp / 200)} · {s.xp} XP
            </p>
            <progress value={s.xp % 200} max={200} />
            <p>Earn 100 XP per visible game and 10 XP for each like on it.</p>
            {s.mailEnabled && s.user && (
              <p>
                {s.verified ? (
                  "Email verified"
                ) : (
                  <button onClick={() => sign("sendCode")}>
                    Add recovery email
                  </button>
                )}
              </p>
            )}
            {!s.paused && (
              <a className="primary" href="#Create">
                {s.uploads ? "Add game" : "Create game"}
              </a>
            )}{" "}
            <button onClick={() => run("logout")}>Log out</button>
            {s.games
              .filter((g) => g.author === s.user)
              .map((g) => (
                <button className="rank" key={g.id} onClick={() => open(g)}>
                  {cover(g)}
                  {g.title}
                </button>
              ))}
          </section>
        ) : s.paused && (page === "Create" || page === "Jam") ? (
          <section className="narrow">
            <h2>Submissions are paused</h2>
            <p>
              New accounts, games and comments are on hold. You can still play
              without an account.
            </p>
            <a className="primary" href="#Browse">
              Browse games
            </a>
          </section>
        ) : page === "Create" || page === "Jam" ? (
          <section className="creator">
            <div className="row creatorTitle">
              <h2>{page === "Jam" ? "One Button Jam" : "Add your game"}</h2>
              <span className="reward">
                <Star fill="currentColor" />
                +100 XP<span> when you publish</span>
              </span>
            </div>
            {page === "Jam" && (
              <div className="challenge">
                <strong>Make a game you can play with one key or tap.</strong>
                {s.uploads && (
                  <p>
                    Players can find your game in Browse.{" "}
                    {!s.user && "Preview before you sign up."}
                  </p>
                )}
                <a href="/orbit-skip.html" download>
                  <Download />
                  Get the editable HTML starter
                </a>
                {ranked.some((g) => g.jam) && (
                  <details>
                    <summary>
                      Play jam entries ({ranked.filter((g) => g.jam).length})
                    </summary>
                    {ranked
                      .filter((g) => g.jam)
                      .map((g) => (
                        <button
                          className="rank"
                          key={g.id}
                          onClick={() => open(g)}
                        >
                          {cover(g)}
                          <span>
                            <strong>{g.title}</strong>
                            <small>{byline(g)}</small>
                          </span>
                          <Play />
                        </button>
                      ))}
                  </details>
                )}
              </div>
            )}
            {loading ? (
              <p role="status">Opening the editor…</p>
            ) : (
              <>
                {s.uploads && (
                  <div
                    className="methods"
                    role="group"
                    aria-label="How to add your game"
                  >
                    {(["link", "upload", "studio"] as const).map((method) => (
                      <button
                        key={method}
                        aria-pressed={method === creation}
                        disabled={busy}
                        onClick={() => {
                          choose(method);
                          test(false);
                          warn("");
                        }}
                      >
                        {method === "upload" ? (
                          <>
                            <Upload />
                            Upload
                          </>
                        ) : method === "link" ? (
                          <>
                            <Link2 />
                            Link
                          </>
                        ) : (
                          <>
                            <Wand2 />
                            Studio
                          </>
                        )}
                      </button>
                    ))}
                  </div>
                )}
                {s.uploads && (
                  <UploadGame
                    source={creation}
                    user={s.user}
                    busy={busy}
                    error={auth ? "" : error}
                    clearError={() => warn("")}
                    rehearsal={s.rehearsal}
                    publish={(data) =>
                      member() &&
                      run("publish", { ...data, jam: page === "Jam" })
                    }
                  />
                )}
                {creation === "studio" && (
                  <div className="studio">
                    <p>
                      Build a game here. Pick a background, a way to play and a
                      speed.
                    </p>
                    <details>
                      <summary>Import or export a Studio game</summary>
                      <label>
                        Import a Studio file (.json)
                        <input
                          type="file"
                          accept=".json"
                          aria-label="Import SlopCrate game"
                          onChange={(e) => openDraft(e.target.files?.[0])}
                        />
                      </label>
                      <button type="button" onClick={saveDraft}>
                        <Download />
                        Export game
                      </button>
                    </details>
                    {s.ai && (
                      <div className="prompt">
                        <input
                          aria-label="Game idea"
                          value={prompt}
                          onChange={(e) => idea(e.target.value)}
                          placeholder="Describe a game, like a fast ocean chase"
                          maxLength={500}
                        />
                        <button
                          disabled={!prompt.trim() || busy}
                          onClick={() =>
                            member() && run("generate", { prompt })
                          }
                        >
                          <Wand2 />
                          {busy ? "Working…" : "Generate with AI"}
                        </button>
                      </div>
                    )}
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (member())
                          run("publish", {
                            ...d,
                            ...studioFeatures,
                            accepted: new FormData(e.currentTarget).get(
                              "accepted",
                            ),
                            category: studioCategory,
                            jam: page === "Jam",
                            kind: imported ? "cartridge" : "studio",
                            html: "",
                          });
                      }}
                    >
                      <label>
                        Game title
                        <input
                          required
                          maxLength={40}
                          value={d.title}
                          onChange={(e) =>
                            edit({ ...d, title: e.target.value })
                          }
                        />
                      </label>
                      <label>
                        Description and controls
                        <textarea
                          required
                          maxLength={200}
                          value={d.description}
                          onChange={(e) =>
                            edit({ ...d, description: e.target.value })
                          }
                        />
                      </label>
                      <CategoryField
                        value={studioCategory}
                        change={setStudioCategory}
                      />
                      <h3>Game background</h3>
                      <p className="helper">
                        Players see this picture in the arcade and behind the
                        action.
                      </p>
                      <div className="worlds">
                        {worlds.map((t, i) => (
                          <button
                            type="button"
                            key={t}
                            aria-label={t}
                            aria-pressed={i === d.world}
                            onClick={() => edit({ ...d, world: i })}
                          >
                            <img
                              className="cover"
                              src={"/" + i + ".png"}
                              alt=""
                            />
                            {d.world === i && <Check />}
                          </button>
                        ))}
                      </div>
                      <div className="row">
                        <label>
                          Gameplay
                          <select
                            value={d.mode}
                            onChange={(e) =>
                              edit({ ...d, mode: +e.target.value })
                            }
                          >
                            {modes.map((m, i) => (
                              <option value={i} key={m}>
                                {m}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label>
                          Speed · {d.speed}
                          <input
                            type="range"
                            min="1"
                            max="5"
                            value={d.speed}
                            onChange={(e) =>
                              edit({ ...d, speed: +e.target.value })
                            }
                          />
                        </label>
                      </div>
                      <PlayOptions
                        upload={false}
                        options={studioFeatures}
                        onChange={setStudioFeatures}
                      />
                      <DeviceLabel mobile />
                      <p className="fine">
                        Only publish work you can share. Your game file, handle
                        and comments will be public. Keep personal information
                        out of them.
                      </p>
                      {s.rehearsal && s.user && <Assent contribution />}
                      {preview && <Preview game={d} />}
                      <div className="actions">
                        <button
                          type="button"
                          className="secondary"
                          onClick={() => test(!preview)}
                        >
                          {preview ? "Close preview" : "Preview"}
                        </button>
                        <button className="primary" disabled={busy}>
                          <Upload />
                          Publish game
                        </button>
                      </div>
                    </form>
                  </div>
                )}
              </>
            )}
          </section>
        ) : !loading && game ? (
          <section className="narrow gamePage">
            <div className="row gameTop">
              <a href="#Discover">
                <ArrowLeft />
                Discover
              </a>
              <button onClick={() => copyGame(game)}>
                <Link2 />
                {copyLabel}
              </button>
            </div>
            {notice && (
              <p
                role="status"
                className={
                  notice.startsWith("Published") ? "rewardWon" : "badge"
                }
              >
                {notice.startsWith("Published") && (
                  <Star fill="currentColor" aria-hidden />
                )}
                {notice}
              </p>
            )}
            <h2 tabIndex={-1} id="publishedGame">
              {game.title}
            </h2>
            {/* Who made it, what it is and the warning all come before Play. */}
            <MadeBy game={game} />
            <p className="gameHook">{(credit(game) || game).description}</p>
            {!!game.uploaded && (
              <small className="communityNotice">
                Community game. Never enter passwords or personal information in
                the player.
              </small>
            )}
            {game.link ? (
              <div className="gameLead">
                <div>
                  <div className="externalGame">
                    {cover(game)}
                    <p>
                      This game opens outside SlopCrate on{" "}
                      <b>{new URL(game.link).host}</b>.
                    </p>
                    <a
                      href={game.link}
                      target="_blank"
                      rel="noopener noreferrer nofollow ugc"
                      className="primary"
                      onClick={() => visit(game)}
                    >
                      Open game page <ArrowUpRight />
                    </a>
                  </div>
                  {reactions}
                </div>
                <div className="gameAbout">
                  {details}
                  {more}
                </div>
              </div>
            ) : (
              <Arena
                key={game.id + ":" + page}
                game={game}
                user={s.user}
                html={s.html}
                playing={playing}
                busy={busy}
                invite={
                  page.split("/")[2] === "duel" &&
                  codePattern.test(page.split("/")[3])
                    ? page.split("/")[3]
                    : ""
                }
                launch={() => run("play")}
                loadFile={() => publicGame(game.id)}
                stop={() => play(false)}
                member={member}
                save={(opts) => run("settings", opts)}
                more={more}
                reactions={reactions}
              >
                {details}
              </Arena>
            )}
            <div className="row">
              <h2
                id="discussion"
                tabIndex={-1}
                className={s.paused && !game.comments ? "quiet" : undefined}
              >
                Discussion ({game.comments})
              </h2>
              {!s.paused && (
                <button onClick={() => topic(!thread)}>
                  {thread ? (
                    "Cancel"
                  ) : (
                    <>
                      <Plus />
                      New thread
                    </>
                  )}
                </button>
              )}
            </div>
            {s.paused ? (
              <p>
                Comments are paused.{" "}
                <a href="/remove">Report abuse or request removal</a>
              </p>
            ) : (
              composer()
            )}
            {s.posts
              .filter((p) => !p.parent)
              .map((p) => (
                <article key={p.id}>
                  <small>@{p.author}</small>
                  {p.subject && <h3>{p.subject}</h3>}
                  <p>{p.body}</p>
                  {!s.paused && (
                    <button onClick={() => to(reply === p.id ? 0 : p.id)}>
                      {reply === p.id ? "Cancel" : "Reply"}
                    </button>
                  )}
                  <button className="report" onClick={() => report(p.id)}>
                    Report comment
                  </button>
                  {!s.paused && reply === p.id && composer(p.id)}
                  {s.posts
                    .filter((r) => r.parent === p.id)
                    .reverse()
                    .map((r) => (
                      <blockquote key={r.id}>
                        <small>@{r.author}</small>
                        <p>{r.body}</p>
                        <button onClick={() => report(r.id)}>
                          Report reply
                        </button>
                      </blockquote>
                    ))}
                </article>
              ))}
          </section>
        ) : (
          <p>{loading ? "Loading game…" : "Game unavailable."}</p>
        )}
        <footer>
          <a
            href="https://agnostify.com/?utm_source=slopcrate&utm_medium=referral"
            target="_blank"
            rel="noopener"
          >
            Made by Agnostify
          </a>
          {(!discover || !s.paused) && (
            <a
              className="newsletter"
              href="https://agnostify.com/newsletter?utm_source=slopcrate&utm_medium=referral"
              target="_blank"
              rel="noopener"
            >
              Join our newsletter <ArrowUpRight aria-hidden />
            </a>
          )}
          {(!discover || s.paused) && <PolicyLinks compact={discover} />}
          {!discover && (
            <a href="https://github.com/agnostify/bitcade">
              <CodeXml /> SlopCrate · Free & open source · MIT
            </a>
          )}
        </footer>
      </main>
      <dialog
        aria-labelledby="account-title"
        ref={dialog}
        onCancel={() => sign("")}
      >
        <div className="row">
          <div className="accountTitle">
            <Logo />
            <div>
              <span>SlopCrate</span>
              <h2 id="account-title">
                {
                  (
                    {
                      signup: "Sign up",
                      login: "Log in",
                      sendCode: "Add recovery email",
                      verify: "Verify email",
                      forgot: "Forgot password?",
                      reset: "Reset password",
                      ready: "Account created",
                    } as Record<string, string>
                  )[auth]
                }
              </h2>
            </div>
          </div>
          <button aria-label="Close" onClick={() => sign("")}>
            <X />
          </button>
        </div>
        <form key={auth} onSubmit={(e) => submit(e, auth)}>
          {mailNotice && (
            <p className="fine" role="status">
              {mailNotice}
            </p>
          )}
          {s.paused && auth === "login" && (
            <p className="fine">
              New accounts are paused. You can play as a guest.
            </p>
          )}
          <PolicyLinks />
          {auth === "signup" && s.rehearsal && <Assent />}
          {auth === "signup" && (
            <p className="fine">
              Your handle is public.{" "}
              {s.mailEnabled
                ? "Verify a private email to recover your account."
                : "Keep your password safe. Email recovery is unavailable."}
            </p>
          )}
          {(auth === "signup" || auth === "login") && (
            <label>
              {auth === "login" && s.mailEnabled
                ? "Handle or verified email"
                : "Handle"}
              <input
                name="name"
                autoComplete="username"
                required
                minLength={3}
                maxLength={auth === "login" ? 254 : 20}
              />
            </label>
          )}
          {s.mailEnabled && ["signup", "sendCode", "forgot"].includes(auth) && (
            <label>
              {auth === "signup" ? "Email (optional)" : "Email"}
              <input
                type="email"
                name="email"
                autoComplete="email"
                maxLength={254}
                defaultValue={address}
                required={auth !== "signup"}
              />
            </label>
          )}
          {(auth === "verify" || auth === "reset") && (
            <>
              <input type="hidden" name="email" value={address} />
              <label>
                Eight-digit code
                <input
                  name="code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{8}"
                  maxLength={8}
                  required
                />
              </label>
              <p className="fine">The code expires in 10 minutes.</p>
            </>
          )}
          {["signup", "login", "reset"].includes(auth) && (
            <label>
              {auth === "reset" ? "New password" : "Password"}
              <input
                name="password"
                type="password"
                autoComplete={
                  auth === "login" ? "current-password" : "new-password"
                }
                required
                minLength={8}
                maxLength={128}
                placeholder="At least 8 characters"
              />
            </label>
          )}
          {error && <p role="alert">{error}</p>}
          {auth === "ready" ? (
            <button type="button" className="primary" onClick={() => sign("")}>
              Continue
            </button>
          ) : (
            <button disabled={busy} className="primary">
              {
                (
                  {
                    signup: "Create account",
                    login: "Log in",
                    sendCode: "Send code",
                    verify: "Verify email",
                    forgot: "Send reset code",
                    reset: "Change password",
                  } as Record<string, string>
                )[auth]
              }
            </button>
          )}
          {(auth === "sendCode" || auth === "forgot") && (
            <button
              type="button"
              disabled={busy}
              onClick={(event) => {
                const form = event.currentTarget.form;
                if (!form?.reportValidity()) return;
                addressTo(String(new FormData(form).get("email")));
                mailTell("");
                sign(auth === "sendCode" ? "verify" : "reset");
              }}
            >
              I already have a code
            </button>
          )}
          {auth === "login" && s.mailEnabled && (
            <button
              type="button"
              onClick={() => {
                mailTell("");
                sign("forgot");
              }}
            >
              Forgot password?
            </button>
          )}
          {(auth === "signup" ||
            (auth === "login" && !s.paused) ||
            auth === "forgot") && (
            <button
              type="button"
              onClick={() => {
                mailTell("");
                sign(auth === "login" ? "signup" : "login");
              }}
            >
              {auth === "signup"
                ? "Already a member? Log in"
                : auth === "forgot"
                  ? "Back to log in"
                  : "New here? Sign up"}
            </button>
          )}
          {(auth === "verify" || auth === "reset") && (
            <button
              type="button"
              onClick={() => {
                mailTell("");
                sign(auth === "verify" ? "sendCode" : "forgot");
              }}
            >
              Request a new code
            </button>
          )}
          {auth === "verify" && (
            <button type="button" onClick={() => sign("")}>
              Verify later
            </button>
          )}
        </form>
      </dialog>
    </>
  );
}
