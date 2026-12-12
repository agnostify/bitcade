import { maxGameSize, maxCoverLength } from "./listing";

const large = "The game needs more than 1 MB. Use Link to share its game page.";
const dynamic =
  "This game loads extra files while you play. Use Link to share the hosted game.";
const broken =
  "We couldn’t read that ZIP. Export a web build with index.html and try again.";
const media: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  svg: "image/svg+xml",
  avif: "image/avif",
  ico: "image/x-icon",
  wav: "audio/wav",
  mp3: "audio/mpeg",
  ogg: "audio/ogg",
  m4a: "audio/mp4",
  mp4: "video/mp4",
  webm: "video/webm",
  woff: "font/woff",
  woff2: "font/woff2",
  ttf: "font/ttf",
  otf: "font/otf",
};
const decoder = new TextDecoder("utf-8", { fatal: true });
function decode(bytes: Uint8Array) {
  try {
    return decoder.decode(bytes);
  } catch {
    throw Error("Save your HTML, scripts and styles as UTF-8 text.");
  }
}

async function unpack(file: File) {
  const { unzipSync } = await import("fflate");
  const names = new Set<string>();
  let bytes = 0,
    entries = 0;
  try {
    const archive = unzipSync(new Uint8Array(await file.arrayBuffer()), {
      filter({ name, originalSize, size, compression }) {
        if (++entries > 128)
          throw Error("Use a ZIP with up to 128 entries, or share a link.");
        if (
          !Number.isSafeInteger(originalSize) ||
          originalSize < 0 ||
          (!compression && size !== originalSize)
        )
          throw Error(broken);
        bytes += originalSize;
        if (bytes > maxGameSize) throw Error(large);
        if (
          name.endsWith("/") ||
          /(^|\/)(__MACOSX|\.DS_Store|\._[^/]*)(\/|$)/.test(name)
        )
          return false;
        if (
          name.startsWith("/") ||
          name.includes("\\") ||
          /(^|\/)\.\.?($|\/)/.test(name) ||
          names.has(name)
        )
          throw Error(broken);
        names.add(name);
        return true;
      },
    });
    return new Map(Object.entries(archive));
  } catch (e) {
    if (
      e instanceof Error &&
      !("code" in e) &&
      (e.message === large || e.message.startsWith("Use a ZIP"))
    )
      throw e;
    throw Error(broken);
  }
}

// A srcset URL can itself contain commas, including the comma in a data URL.
// Read through the URL first, then keep the optional width or density descriptor.
function responsiveImages(doc: Document, resolve: (ref: string) => string) {
  // HTML uses ASCII whitespace here. A nonbreaking space belongs to the filename.
  const space = /[ \t\n\f\r]/;
  for (const el of doc.querySelectorAll("img[srcset],source[srcset]")) {
    const raw = el.getAttribute("srcset")!;
    const choices: string[] = [];
    let i = 0;
    while (i < raw.length) {
      while (i < raw.length && (raw[i] === "," || space.test(raw[i]))) i++;
      const start = i;
      while (i < raw.length && !space.test(raw[i])) i++;
      if (start === i) break;
      const url = raw.slice(start, i);
      if (url.endsWith(",")) {
        choices.push(resolve(url.replace(/,+$/, "")));
        continue;
      }
      const descriptor = i;
      while (i < raw.length && raw[i] !== ",") i++;
      choices.push(resolve(url) + raw.slice(descriptor, i));
    }
    el.setAttribute("srcset", choices.join(", "));
  }
}

// Read a detached document. Only the existing sandbox may execute the result.
// A small static web export becomes the same single HTML file as a direct upload.
function bundle(doc: Document, files: Map<string, Uint8Array>, index: string) {
  const used = new Set([index]);
  const root = "https://bundle.invalid/";
  // An exported folder is the web root even when the ZIP wraps it in a directory.
  const folder = index.slice(0, index.lastIndexOf("/") + 1);
  // Store each media file once. Static URLs refer to the same entry as
  // JS-loaded sprites, even if the path is assembled while playing.
  const sprites: [string, string][] = [];
  const slots = new Map<string, number>();
  const marker =
    "data:bitcade-" +
    crypto.getRandomValues(new Uint32Array(4)).join("-") +
    ":";
  let remaining = maxGameSize;
  let markupBudget = 8 * maxGameSize;
  function source(ref: string, from: string, isMedia = false) {
    let name = "";
    try {
      const url = new URL(
        ref,
        root + from.split("/").map(encodeURIComponent).join("/"),
      );
      if (url.origin !== root.slice(0, -1)) throw Error();
      name = decodeURIComponent(url.pathname.slice(1));
    } catch {
      throw Error(dynamic);
    }
    if (ref.trimStart().startsWith("/") && files.has(folder + name))
      name = folder + name;
    const data = files.get(name);
    if (!data)
      throw Error(
        "Missing file “" +
          name.slice(0, 90) +
          "”. Add it to your ZIP or use Link.",
      );
    // Bound repeated references separately from the 1 MB stored page.
    if (isMedia) markupBudget -= data.length;
    else remaining -= data.length;
    if (remaining < 0 || markupBudget < 0) throw Error(large);
    used.add(name);
    return { data, name };
  }
  function asset(ref: string, from: string) {
    if (/^(data:|#)/i.test(ref)) return ref;
    const { data, name } = source(ref, from, true);
    if (!slots.has(name)) {
      slots.set(name, sprites.length);
      sprites.push([name, encodeMedia(data, name)]);
    }
    return marker + slots.get(name) + ";";
  }
  function encodeMedia(data: Uint8Array, name: string) {
    const type = media[name.split(".").pop()!.toLowerCase()];
    if (!type) throw Error(dynamic);
    let binary = "";
    for (let i = 0; i < data.length; i += 8192)
      binary += String.fromCharCode(...data.subarray(i, i + 8192));
    return "data:" + type + ";base64," + btoa(binary);
  }
  function css(text: string, from: string) {
    if (/@import\b/i.test(text)) throw Error(dynamic);
    return text
      .replace(
        /url\(\s*(['"]?)([^'")]+)\1\s*\)/gi,
        (_, quote, ref) => 'url("' + asset(ref.trim(), from) + '")',
      )
      .replace(/<\/style/gi, "<\\/style");
  }
  for (const el of doc.querySelectorAll("style"))
    el.textContent = css(el.textContent || "", index);
  for (const el of doc.querySelectorAll("[style]"))
    el.setAttribute("style", css(el.getAttribute("style")!, index));
  for (const el of doc.querySelectorAll('link[rel~="stylesheet"][href]')) {
    const { data, name } = source(el.getAttribute("href")!, index);
    const tag = doc.createElement("style");
    tag.media = el.getAttribute("media") || "all";
    tag.textContent = css(decode(data), name);
    el.replaceWith(tag);
  }
  for (const el of doc.querySelectorAll("script[src]")) {
    const { data } = source(el.getAttribute("src")!, index);
    el.removeAttribute("src");
    el.textContent = decode(data).replace(/<\/script/gi, "<\\/script");
    if (el.hasAttribute("defer")) doc.body.append(el);
  }
  for (const el of doc.querySelectorAll(
    "img[src],source[src],audio[src],video[src],input[type=image][src]",
  ))
    el.setAttribute("src", asset(el.getAttribute("src")!, index));
  responsiveImages(doc, (ref) => asset(ref, index));
  for (const el of doc.querySelectorAll("video[poster]"))
    el.setAttribute("poster", asset(el.getAttribute("poster")!, index));
  // This player is offline. A web export that depends on network loaders
  // needs the Link path, even if the requested files are also in the ZIP.
  const scripts = [...doc.scripts]
    .map((script) => script.textContent || "")
    .join("\n");
  if (
    /(?:^|[^\w$.])(?:(?:window|self|globalThis)\s*\.\s*)?fetch\s*\(|\bimport\s*\(|\bXMLHttpRequest\b/.test(
      scripts,
    )
  )
    throw Error(dynamic);
  for (const [name, data] of files) {
    if (/\.wasm$/i.test(name)) throw Error(dynamic);
    if (used.has(name)) continue;
    // Optional install metadata isn't required to play an offline export.
    if (/(^|\/)(?:manifest\.json|(?:sw|service-worker)\.js)$/i.test(name))
      continue;
    if (/\.(?:json|m?js|cjs)$/i.test(name)) throw Error(dynamic);
    if (scripts && Object.hasOwn(media, name.split(".").pop()!.toLowerCase()))
      sprites.push([name, encodeMedia(data, name)]);
  }
  if (sprites.length) {
    // Only the isolated player expands the URLs, while parsing the page.
    // Keep game code out of the editor and escape the enclosing script tag.
    const parts = slots.size
      ? doc.documentElement.outerHTML.split(new RegExp(marker + "(\\d+);", "g"))
      : null;
    const base = root + index.split("/").map(encodeURIComponent).join("/");
    const payload = JSON.stringify([base, sprites, parts, folder]).replace(
      /</g,
      "\\u003c",
    );
    const code = `(()=>{
      const [base, files, parts, folder] = ${payload};
      const media = new Map(files);
      function local(value){
        if(typeof value!=="string" || /^(data:|blob:)/i.test(value))return value;
        try {
          const url=new URL(value,base);
          if(url.origin===new URL(base).origin){
            const name=decodeURIComponent(url.pathname.slice(1));
            if(value.trimStart().startsWith("/") && media.has(folder+name))
              return media.get(folder+name);
            return media.get(name) ?? value;
          }
        }catch{}
        return value;
      }
      for(const proto of [HTMLImageElement.prototype,HTMLMediaElement.prototype,HTMLSourceElement.prototype]){
        const src=Object.getOwnPropertyDescriptor(proto,"src");
        if(src?.configurable && src.set)
          Object.defineProperty(proto,"src",{...src,set(value){src.set.call(this,local(value))}});
        const original=proto.setAttribute;
        proto.setAttribute=function(k,v){return original.call(this,k,k==="src"?local(v):v)};
      }
      window.Audio=new Proxy(window.Audio,{construct(target,args,ctor){
        if(args.length)args[0]=local(args[0]);
        return Reflect.construct(target,args,ctor);
      }});
      if(parts) document.write(parts.map((part,i)=>i%2 ? files[part][1] : part).join(""));
    })();`;
    if (parts) return "<!doctype html>\n<script>" + code + "</script>";
    const bootstrap = doc.createElement("script");
    bootstrap.textContent = code;
    doc.head.prepend(bootstrap);
  }
  return "<!doctype html>\n" + doc.documentElement.outerHTML;
}

export async function readGame(file: File) {
  const zip = /\.zip$/i.test(file.name);
  if (!zip && !/\.html?$/i.test(file.name))
    throw Error("Choose an HTML file or ZIP. For other formats, use Link.");
  if (file.size > maxGameSize) throw Error(large);
  const files = zip ? await unpack(file) : null;
  const entries = files
    ? [...files.keys()].filter((n) => /(^|\/)index\.html?$/i.test(n))
    : [];
  if (zip && entries.length !== 1)
    throw Error(
      "Include one index.html in the ZIP so we know which page starts your game.",
    );
  let html = decode(
    files ? files.get(entries[0])! : new Uint8Array(await file.arrayBuffer()),
  ).trim();
  if (!/<[a-z][^>]*>/i.test(html) || html.includes("\0"))
    throw Error(
      "This file looks empty or incomplete. Choose a playable HTML game.",
    );
  const doc = document.implementation.createHTMLDocument("");
  doc.documentElement.innerHTML = html;
  if (files) html = bundle(doc, files, entries[0]);
  else
    responsiveImages(doc, (ref) => {
      if (!/^data:/i.test(ref))
        throw Error(
          "This page needs other files. ZIP them with index.html or use Link.",
        );
      return ref;
    });
  if (
    doc.querySelector(
      "script[src], link[rel~=stylesheet][href], iframe[src], base[href]",
    ) ||
    [
      ...doc.querySelectorAll("img[src],video[src],audio[src],source[src]"),
    ].some((el) => !/^data:/i.test(el.getAttribute("src")!))
  )
    throw Error(
      files
        ? dynamic
        : "This page needs other files. ZIP them with index.html or use Link.",
    );
  if (new Blob([html]).size > maxGameSize) throw Error(large);
  const raw = file.name.replace(/\.(zip|html?)$/i, "").replace(/[_-]+/g, " ");
  const title = (doc.title.trim() || (/^index$/i.test(raw) ? "" : raw)).slice(
    0,
    40,
  );
  return { name: file.name, html, title, kind: zip ? "zip" : "html" };
}

export async function readCover(file: File) {
  if (
    !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
    file.size > 10_000_000
  )
    throw Error("Choose a JPG, PNG or WebP image up to 10 MB.");
  const image = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 360;
    const scale = Math.max(640 / image.width, 360 / image.height);
    const w = image.width * scale,
      h = image.height * scale;
    canvas
      .getContext("2d")!
      .drawImage(image, (640 - w) / 2, (360 - h) / 2, w, h);
    for (const quality of [0.9, 0.75, 0.55]) {
      const url = canvas.toDataURL("image/jpeg", quality);
      if (url.startsWith("data:image/jpeg;") && url.length <= maxCoverLength)
        return url;
    }
    throw Error("Try a smaller image.");
  } finally {
    image.close();
  }
}
