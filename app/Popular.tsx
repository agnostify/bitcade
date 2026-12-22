import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  Car,
  Castle,
  Gamepad2,
  TrainFront,
  CircleDot,
  Bug,
  Swords,
  Moon,
  FlagTriangleRight,
  TrafficCone,
  Volleyball,
  Wind,
} from "lucide-react";
import { games, source } from "./chart.mjs";
import type { Category } from "./collection";

const icons: Record<string, typeof Car> = {
  "Time trial": Car,
  Platformer: Castle,
  "Fighting demo": Gamepad2,
  "Train simulator": TrainFront,
  "Pool puzzle": CircleDot,
  "Keyboard action": Bug,
  Duels: Swords,
  "Survival demo": Moon,
  Racing: FlagTriangleRight,
  "Stunt driving": TrafficCone,
  "Trick shots": Volleyball,
  "Downhill skating": Wind,
};
type Row = { path: string; rank: number };

export function Popular({
  filter,
  query,
}: {
  filter: Category | "";
  query: string;
}) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [touchOnly, setTouchOnly] = useState(false);
  const [expanded, expand] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      try {
        const r = await fetch("/api/popular", { signal: controller.signal });
        if (!r.ok) throw Error();
        const data = await r.json();
        setRows(Array.isArray(data) ? data : []);
      } catch {
        if (!controller.signal.aborted) setRows([]);
      }
    };
    void load();
    const interval = setInterval(load, 3600000);
    return () => {
      controller.abort();
      clearInterval(interval);
    };
  }, []);
  const matches = rows?.flatMap(({ path, rank }) => {
    const game = games.find((item) => item.path === path);
    if (
      !game ||
      (filter && game.category !== filter) ||
      ![game.title, game.genre, path.split(".")[0]]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase())
    )
      return [];
    return [{ ...game, rank, Icon: icons[game.genre] || Gamepad2 }];
  });
  if (!matches) return <p role="status">Checking the itch.io chart…</p>;
  if (!matches.length)
    return !rows?.length && !query && !filter ? (
      <p role="status">
        The itch.io chart is unavailable. Browse Slopcade below.
      </p>
    ) : null;
  const visible = touchOnly ? matches.filter((game) => game.touch) : matches;
  return (
    <section className="webChart" aria-label="Popular on itch.io">
      <div className="chartHeading">
        <h3>Popular on itch.io</h3>
        <a href={source} target="_blank" rel="noopener noreferrer">
          Full chart <ArrowUpRight />
        </a>
      </div>
      <p>
        Our picks keep their rank on the free web arcade chart. Play on itch.io.
      </p>
      <label>
        <input
          type="checkbox"
          checked={touchOnly}
          onChange={(e) => setTouchOnly(e.target.checked)}
        />
        Touch controls only
      </label>
      {!visible.length && (
        <p role="status">No matching picks list touch controls.</p>
      )}
      <div className="chartGrid">
        {visible
          .slice(0, expanded ? undefined : 6)
          .map(({ rank, title, genre, path, Icon, touch }) => (
            <a
              key={path}
              href={"https://" + path}
              target="_blank"
              rel="noopener noreferrer"
            >
              <b>#{rank}</b>
              <i>
                <Icon />
              </i>
              <span>
                <strong>{title}</strong>
                <small>
                  {genre}
                  {touch && " · Touch"}
                </small>
              </span>
              <ArrowUpRight />
            </a>
          ))}
      </div>
      {visible.length > 6 && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => expand(!expanded)}
        >
          {expanded ? "Show fewer" : "Show all " + visible.length + " picks"}
        </button>
      )}
    </section>
  );
}
