import { useEffect, useRef } from "react";
export function Player({
  world,
  mode,
  speed,
  html,
}: {
  world: number;
  mode: number;
  speed: number;
  html?: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = canvas.current;
    if (!c || html) return;
    const a = c.getContext("2d")!;
    let x = 160,
      y = 135,
      v = 0,
      score = 0,
      over = false,
      started = false,
      last = 0,
      frame = 0,
      next = 0,
      target = x;
    let objects: { x: number; y: number }[] = [];
    const keys = new Set<string>();
    function start() {
      if (over) {
        over = false;
        x = target = 160;
        y = 135;
        score = next = v = 0;
        objects = [];
      }
      started = true;
      if (!mode && y === 135) v = -215;
    }
    function key(e: KeyboardEvent) {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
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
      move(e);
      start();
    };
    c.onpointermove = move;
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", up);
    function draw(t: number) {
      const dt = Math.min(0.035, (t - last) / 1000);
      last = t;
      a.clearRect(0, 0, 320, 180);
      if (started && !over) {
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
            x: mode ? 10 + Math.random() * 300 : 330,
            y: mode ? -10 : 137,
          });
          next = 0.95 - speed * 0.055 + Math.random() * 0.4;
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
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", up);
    };
  }, [world, mode, speed, html]);
  if (html && process.env.NEXT_PUBLIC_PLAYER_ORIGIN) {
    return (
      <iframe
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
      width={320}
      height={180}
      style={{ backgroundImage: "url(/" + world + ".png)" }}
    />
  );
}
