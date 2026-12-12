"use client";
import { useState, useEffect, useRef, FormEvent } from "react";
import {
  Gamepad2,
  Trophy,
  Plus,
  Search,
  Play,
  ChevronLeft,
  ChevronRight,
  Heart,
  MessageSquare,
  Users,
  Flame,
  Clock3,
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
  isToppleverse,
  gameLabel,
} from "./games";
import { arcadeFetch } from "./load.mjs";
import { UploadInvite } from "./UploadInvite";
import { UploadGame } from "./UploadGame";
import { Arena } from "./Arena";
import { PlayOptions, Preview } from "./Scoreboards";
import { codePattern } from "./competition";
const initial: State = {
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
  })),
  posts: [],
  xp: 0,
  user: "",
  ai: false,
};
const draft = {
  title: "",
  description: "",
  world: 2,
  speed: 2,
  mode: 0,
  html: "",
};
function Alien() {
  return (
    <svg viewBox="0 0 13 10" className="alien" aria-hidden>
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M2 0h1v1H2zm8 0h1v1h-1zM3 1h1v1H3zm6 0h1v1H9zM2 3h2V2h5v1h2v1h1v1h1v4h-2V7h-1v2H3V7H2v2H0V5h1V4h1zm1 2v1.5h2V5zm5 0v1.5h2V5zM2 9h2v1H2zm7 0h2v1H9z"
      />
    </svg>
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
    [slide, show] = useState(0),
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
  const [homeFile, setHomeFile] = useState<File>();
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
  async function copyGame(id: number) {
    const link = location.origin + "/?src=share#game/" + id;
    try {
      await navigator.clipboard.writeText(link);
      setCopy("Link copied");
    } catch {
      window.prompt("Copy your game link", link);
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
              format: "bitcade/1",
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
      ".bitcade.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  async function openDraft(f?: File) {
    if (!f) return;
    try {
      if (f.size > 16000) throw Error();
      const { format, title, description, mode, world, speed, boards, duels } =
        JSON.parse(await f.text());
      if (
        format !== "bitcade/1" ||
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
      setStudioFeatures({ boards: boards !== false, duels: duels !== false });
      importGame(true);
      choose("studio");
      test(true);
      warn("");
    } catch {
      warn("Choose a .bitcade.json game exported from Studio.");
    }
  }
  const dialog = useRef<HTMLDialogElement>(null);
  const game = s.games.find(
      (g) => g.id === s.id && g.id === Number(page.split("/")[1]),
    ),
    newest = s.games.filter((g) => g.id > worlds.length).slice(0, 3),
    slides = [
      ...newest,
      ...s.games
        .filter((g) => g.id <= worlds.length)
        .sort((a, b) => a.id - b.id),
    ],
    currentSlide = slide < slides.length ? slide : 0,
    hero = slides[currentSlide];
  const ranked = [...s.games].sort(
    (a, b) => b.players - a.players || b.likes - a.likes || a.id - b.id,
  );
  const list = (
    sort === 0
      ? [...ranked.filter((g) => g.id !== hero.id), hero]
      : [...s.games].sort((a, b) =>
          sort === 1 ? b.id - a.id : b.likes - a.likes || b.id - a.id,
        )
  ).filter((g) =>
    (
      g.title +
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
    source.current =
      new URLSearchParams(location.search).get("src") || "direct";
    function sync() {
      const request = ++requested.current;
      loadingGame(true);
      setCopy("Copy game link");
      const route = location.hash.slice(1) || "Discover";
      const method =
        route === "Create/link"
          ? "link"
          : route === "Create/studio"
            ? "studio"
            : "upload";
      const path = method === "upload" ? route : "Create";
      go(path);
      if (path === "Discover") show(0);
      if (route !== "Create") setHomeFile(undefined);
      if (path === "Jam" || path === "Create") choose(method);
      search("");
      play(false);
      to(0);
      topic(false);
      warn("");
      tell("");
      test(false);
      window.scrollTo(0, 0);
      const current = Number(path.split("/")[1]) || 0;
      const launch = path.endsWith("/play");
      call(current, launch ? { action: "play", id: current } : undefined)
        .then((v) => {
          if (
            request === requested.current &&
            (location.hash.slice(1) || "Discover") === route
          ) {
            set(v);
            play(
              launch &&
                !!v.id &&
                !v.games.find((g: Game) => g.id === v.id)?.link,
            );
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
    if (notice.startsWith("Published") && !loading)
      document.getElementById("publishedGame")?.focus({ preventScroll: true });
  }, [notice, loading]);
  function open(g: Game, launch = false) {
    location.hash = "game/" + g.id + (launch ? "/play" : "");
  }
  function member() {
    if (s.user) return true;
    sign("signup");
    return false;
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
      if (action === "settings") return true;
      if (action === "post") {
        to(0);
        topic(false);
      }
      if (action === "publish") {
        edit(draft);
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
      {ranked.slice(0, full ? undefined : 5).map((g, i) => (
        <button key={g.id} className="rank" onClick={() => open(g)}>
          <b>{i + 1}</b>
          {cover(g)}
          <span>
            <strong>{g.title}</strong>
            <small>@{g.author}</small>
          </span>
          <Users />
          {g.players}
        </button>
      ))}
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
      <button className="primary" disabled={busy}>
        <Send />
        {parent ? "Reply" : thread ? "Post thread" : "Comment"}
      </button>
    </form>
  );
  return (
    <>
      <header>
        <nav>
          <a className="brand" href="#Discover" onClick={() => search("")}>
            <Alien />
            Bitcade
          </a>
          <div className="links">
            <a
              className={page === "Discover" ? "active" : ""}
              href="#Discover"
              onClick={() => search("")}
            >
              <Compass />
              Discover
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
                if (page !== "Discover") {
                  history.pushState(null, "", "#Discover");
                  go("Discover");
                }
                search(e.target.value);
              }}
            />
          </label>
          <a className="create" href="#Create">
            {s.uploads ? <Upload /> : <Plus />}
            {s.uploads ? "Upload" : "Create"}
            <span> game</span>
          </a>
          {s.user ? (
            <a className="primary" href="#Profile">
              Lv. {1 + Math.floor(s.xp / 200)} · {s.xp} XP
            </a>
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
      <main>
        {error &&
          !auth &&
          (!(page === "Create" || page === "Jam") || creation === "studio") && (
            <p role="alert">{error}</p>
          )}
        {page === "Discover" ? (
          <>
            {!q && (
              <div className={s.uploads ? "showcase" : undefined}>
                <section
                  className={
                    "hero" + (hero.id > worlds.length ? " community" : "")
                  }
                  style={{ backgroundImage: "url(" + coverURL(hero) + ")" }}
                  aria-label="Featured games"
                >
                  <div className="shade" />
                  <div className="feature">
                    <div className="badge" aria-live="polite">
                      <Star fill="currentColor" />{" "}
                      <span>
                        {hero.id > worlds.length
                          ? "New from @" + hero.author
                          : "Featured game"}
                      </span>
                    </div>
                    <h1 title={hero.title}>{hero.title}</h1>
                    <p>
                      {hero.uploaded && isToppleverse(hero)
                        ? "Break the bridge under your feet. Race across the rooftops and smash as many toys as you can in 60 seconds."
                        : hero.description}
                    </p>
                    <div className="actions">
                      <button
                        className="primary"
                        onClick={() => {
                          open(hero, !hero.link);
                        }}
                      >
                        {hero.link ? (
                          <>
                            <ArrowUpRight />
                            View game
                          </>
                        ) : (
                          <>
                            <Play fill="currentColor" />
                            Play now
                          </>
                        )}
                      </button>
                      <button className="secondary" onClick={() => open(hero)}>
                        <MessageSquare />
                        Discussion
                      </button>
                    </div>
                  </div>
                  <div className="slides">
                    <button
                      aria-label="Previous game"
                      onClick={() =>
                        show((currentSlide + slides.length - 1) % slides.length)
                      }
                    >
                      <ChevronLeft />
                    </button>
                    {slides.map((item, i) => (
                      <button
                        key={item.id}
                        onClick={() => show(i)}
                        className={currentSlide === i ? "dot chosen" : "dot"}
                        aria-current={currentSlide === i ? "true" : undefined}
                        aria-label={item.title}
                      />
                    ))}
                    <button
                      aria-label="Next game"
                      onClick={() => show((currentSlide + 1) % slides.length)}
                    >
                      <ChevronRight />
                    </button>
                  </div>
                </section>
                {s.uploads && (
                  <UploadInvite
                    guest={!s.user}
                    onFile={(file) => {
                      setHomeFile(file);
                      location.hash = "Create";
                    }}
                  />
                )}
              </div>
            )}
            {!q && (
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
            <div className="columns">
              <section>
                <div className="row heading">
                  <h2>
                    <Gamepad2 />
                    {q ? "Search results" : "Explore games"}
                  </h2>
                  <button
                    onClick={() =>
                      open(s.games[Math.floor(Math.random() * s.games.length)])
                    }
                  >
                    <Shuffle />
                    Surprise me
                  </button>
                </div>
                <div className="tabs">
                  {["Trending", "Newest", "Most liked"].map((t, i) => (
                    <button
                      key={t}
                      className={sort === i ? "selected" : ""}
                      onClick={() => sortBy(i)}
                    >
                      {i === 0 ? <Flame /> : i === 1 ? <Clock3 /> : <Heart />}
                      {t}
                    </button>
                  ))}
                </div>
                <div className="cards">
                  {list.map((g) => (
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
                        <small>
                          <Alien />@{g.author}
                        </small>
                        {stats(g)}
                      </div>
                    </button>
                  ))}
                </div>
                {!list.length && (
                  <p>
                    No matches.{" "}
                    <button onClick={() => search("")}>Clear search</button>
                  </p>
                )}
              </section>
              {board()}
            </div>
          </>
        ) : page === "Leaderboard" ? (
          <div className="narrow">{board(true)}</div>
        ) : page === "Profile" ? (
          <section className="narrow">
            <h2>
              <Alien />@{s.user}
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
            <a className="primary" href="#Create">
              {s.uploads ? "Upload game" : "Create game"}
            </a>{" "}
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
                    The three newest games appear on Discover.{" "}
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
                            <small>@{g.author}</small>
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
                    {(["upload", "link", "studio"] as const).map((method) => (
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
                    initialFile={homeFile}
                    source={creation}
                    user={s.user}
                    busy={busy}
                    error={auth ? "" : error}
                    clearError={() => warn("")}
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
                      <summary>Import or export a Bitcade game</summary>
                      <label>
                        Import a .bitcade.json file
                        <input
                          type="file"
                          accept=".json"
                          aria-label="Import Bitcade game"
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
                      <p className="fine">
                        Only publish work you can share. Your game file, handle
                        and comments will be public. Keep personal information
                        out of them.
                      </p>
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
          <section className="narrow">
            <a href="#Discover">
              <ArrowLeft />
              Discover
            </a>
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
            <div className="row">
              <h2 tabIndex={-1} id="publishedGame">
                {game.title}
              </h2>
              <button onClick={() => copyGame(game.id)}>
                <Link2 />
                {copyLabel}
              </button>
            </div>
            <p>
              @{game.author} · {game.description}
            </p>
            {!!game.uploaded && (
              <small>
                Community game. Never enter passwords or personal information in
                the player.
              </small>
            )}
            {!!game.jam && (
              <a className="jamLink" href="#Jam">
                <Gamepad2 />
                Enter the One Button Jam
              </a>
            )}
            {game.link ? (
              <div className="externalGame">
                {cover(game)}
                <p>
                  This game opens outside Bitcade on{" "}
                  <b>{new URL(game.link).host}</b>.
                </p>
                <a
                  href={game.link}
                  target="_blank"
                  rel="noopener noreferrer nofollow ugc"
                  className="primary"
                  onClick={() => {
                    if (s.user) void run("visit", { id: game.id });
                  }}
                >
                  Open game page <ArrowUpRight />
                </a>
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
              />
            )}
            <div className="row">
              <button
                className={game.liked ? "active" : ""}
                onClick={() => member() && run("like")}
              >
                <Heart fill={game.liked ? "currentColor" : "none"} />
                {game.likes} likes
              </button>
              {game.players} weekly{" "}
              {game.link
                ? game.players === 1
                  ? "visitor"
                  : "visitors"
                : game.players === 1
                  ? "player"
                  : "players"}
              {game.id > worlds.length && (
                <button onClick={() => member() && run("report")}>
                  Report game
                </button>
              )}
            </div>
            <div className="row">
              <h2>Discussion ({game.comments})</h2>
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
            </div>
            {composer()}
            {s.posts
              .filter((p) => !p.parent)
              .map((p) => (
                <article key={p.id}>
                  <small>@{p.author}</small>
                  {p.subject && <h3>{p.subject}</h3>}
                  <p>{p.body}</p>
                  <button onClick={() => to(reply === p.id ? 0 : p.id)}>
                    {reply === p.id ? "Cancel" : "Reply"}
                  </button>
                  <button
                    className="report"
                    onClick={() => member() && run("report", { post: p.id })}
                  >
                    Report comment
                  </button>
                  {reply === p.id && composer(p.id)}
                  {s.posts
                    .filter((r) => r.parent === p.id)
                    .reverse()
                    .map((r) => (
                      <blockquote key={r.id}>
                        <small>@{r.author}</small>
                        <p>{r.body}</p>
                        <button
                          onClick={() =>
                            member() && run("report", { post: r.id })
                          }
                        >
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
          <CodeXml />
          <a href="https://github.com/agnostify/bitcade">
            Bitcade · Free & open source · MIT
          </a>
        </footer>
      </main>
      <dialog ref={dialog} onCancel={() => sign("")}>
        <div className="row">
          <h2>
            <Alien />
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
          {(auth === "signup" || auth === "login" || auth === "forgot") && (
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
