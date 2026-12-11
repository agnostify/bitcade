import { useEffect, useRef } from "react";
import { validScore } from "./competition";

// Every Studio opponent gets the same sequence, including on a retry.
function sequence(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function Player({
  world,
  mode,
  speed,
  html,
  onScore,
  seed,
}: {
  world: number;
  mode: number;
  speed: number;
  html?: string;
  onScore?: (points: number) => void;
  seed?: number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const report = useRef(onScore);
  useEffect(() => {
    report.current = onScore;
  }, [onScore]);
  useEffect(() => {
    if (!html) return;
    function receive(event: MessageEvent) {
      if (
        !frameRef.current ||
        event.source !== frameRef.current.contentWindow ||
        event.data?.type !== "bitcade:score"
      )
        return;
      if (validScore(event.data.score)) report.current?.(event.data.score);
    }
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [html]);
  useEffect(() => {
    const c = canvas.current;
    if (!c || html) return;
    let random = seed === undefined ? Math.random : sequence(seed);
    const a = c.getContext("2d")!;
    let x = 160,
      y = 135,
      v = 0,
      score = 0,
      over = false,
      started = false,
      last = 0,
      elapsed = 0,
      frame = 0,
      next = 0,
      target = x;
    let objects: { x: number; y: number }[] = [];
    const keys = new Set<string>();
    function start() {
      if (!started || over) {
        elapsed = 0;
        last = performance.now();
      }
      if (over) {
        over = false;
        x = target = 160;
        y = 135;
        score = next = v = 0;
        objects = [];
        if (seed !== undefined) random = sequence(seed);
        report.current?.(0);
      }
      started = true;
      if (!mode && y === 135) v = -215;
    }
    function key(e: KeyboardEvent) {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement ||
        (e.key === " " && e.target instanceof HTMLButtonElement)
      )
        return;
      if (["ArrowLeft", "ArrowRight", " "].includes(e.key)) {
        e.preventDefault();
        if (!e.repeat) start();
        keys.add(e.key);
      }
    }
    function up(e: KeyboardEvent) {
      keys.delete(e.key);
    }
    function move(e: PointerEvent) {
      const b = c!.getBoundingClientRect();
      target = ((e.clientX - b.left) * 320) / b.width;
    }
    c.onpointerdown = (e) => {
      c.focus({ preventScroll: true });
      move(e);
      start();
    };
    c.onpointermove = move;
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", up);
    function resetClock() {
      last = performance.now();
      elapsed = 0;
      keys.clear();
    }
    document.addEventListener("visibilitychange", resetClock);
    function draw(t: number) {
      // Simulate the same movement at low and high refresh rates. Bound
      // catch-up after a slow frame, and keep collision steps small.
      const dt = 1 / 120;
      if (!document.hidden)
        elapsed += Math.min(1, Math.max(0, (t - last) / 1000));
      last = t;
      a.clearRect(0, 0, 320, 180);
      const before = score;
      while (elapsed >= dt) {
        elapsed -= dt;
        if (!started || over) continue;
        if (mode) {
          if (keys.has("ArrowLeft")) target = x - 200 * dt;
          if (keys.has("ArrowRight")) target = x + 200 * dt;
          x = Math.max(8, Math.min(312, target));
        } else {
          x = 52;
          v += 596 * dt;
          y = Math.min(135, y + v * dt);
        }
        next -= dt;
        if (next <= 0) {
          objects.push({
            x: mode ? 10 + random() * 300 : 330,
            y: mode ? -10 : 137,
          });
          next = 0.95 - speed * 0.055 + random() * 0.4;
        }
        for (const o of objects) {
          if (mode) o.y += dt * (55 + speed * 23 + score);
          else o.x -= dt * (88 + speed * 29 + score);
          if (Math.abs(o.x - x) < 12 && Math.abs(o.y - y) < 13) {
            if (mode === 2) {
              score++;
              o.y = 210;
            } else over = true;
          } else if (o.x < 0 || o.y > 185) {
            if (mode === 2) over = true;
            else score++;
          }
        }
        objects = objects.filter((o) => o.x >= 0 && o.y <= 185);
      }
      if (score !== before) report.current?.(score);
      a.fillStyle = "#110f20";
      a.fillRect(0, 143, 320, 37);
      for (const o of objects) {
        a.fillStyle = "#150d2d";
        a.fillRect(o.x - 7, o.y - 7, 14, 14);
        a.fillStyle = mode === 2 ? "#ffdf36" : "#ff3858";
        a.fillRect(o.x - 5, o.y - 5, 10, 10);
      }
      a.fillStyle = "#111121";
      a.fillRect(x - 9, y - 9, 18, 18);
      a.fillStyle = "#bbff4b";
      a.fillRect(x - 7, y - 7, 14, 14);
      a.fillStyle = "black";
      a.fillRect(x - 4, y - 3, 3, 4);
      a.fillRect(x + 2, y - 3, 3, 4);
      a.font = "bold 10px monospace";
      a.textAlign = "center";
      a.fillStyle = "white";
      a.fillText(
        [
          "Tap or space to jump",
          "Drag or use arrows to dodge",
          "Drag or use arrows to catch gold",
        ][mode] +
          " • " +
          score,
        160,
        165,
      );
      if (!started || over) {
        a.fillStyle = "#100e20db";
        a.fillRect(0, 57, 320, 39);
        a.fillStyle = "white";
        a.font = "bold 14px monospace";
        a.fillText(
          over ? "Score " + score + " • Tap to retry" : "Tap to start",
          160,
          81,
        );
      }
      frame = requestAnimationFrame(draw);
    }
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", resetClock);
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", up);
    };
  }, [world, mode, speed, html, seed]);
  if (html && process.env.NEXT_PUBLIC_PLAYER_ORIGIN) {
    return (
      <iframe
        ref={frameRef}
        title="Uploaded game"
        key={html}
        sandbox="allow-scripts"
        referrerPolicy="no-referrer"
        src={process.env.NEXT_PUBLIC_PLAYER_ORIGIN}
        onLoad={(e) => {
          const frame = e.currentTarget;
          if (frame.dataset.loaded) return;
          frame.dataset.loaded = "true";
          // The player has an opaque sandbox origin. Only send this public game file.
          frame.contentWindow?.postMessage(html, "*");
        }}
      />
    );
  }
  return html ? (
    <iframe
      ref={frameRef}
      title="Uploaded game"
      sandbox="allow-scripts"
      referrerPolicy="no-referrer"
      srcDoc={
        "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'unsafe-inline' blob:; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; base-uri 'none'; form-action 'none'\">" +
        html
      }
    />
  ) : (
    <canvas
      ref={canvas}
      aria-label="Game canvas"
      tabIndex={0}
      width={320}
      height={180}
      style={{ backgroundImage: "url(/" + world + ".png)" }}
    />
  );
}
