/**
 * Pure presence rules for Village Square.
 * No Durable Object or network calls, so the room behavior can be tested in Node.
 */

export const SCENES = ["square", "potter", "blacksmith", "weaver", "storyloom"];
export const EMOTES = ["wave", "admire", "lantern"];
export const COZY_CAP = 18;
export const HARD_CAP = 28;
export const SHARD_COUNT = 40;
export const EMOTE_GAP_MS = 8000;
export const FLOOD_WINDOW_MS = 10000;
export const FLOOD_MAX = 12;
export const STALE_MS = 180000;
export const PENDING_MS = 20000;
export const STALE_REPORT_MS = 180000;
export const DEFAULT_NAME = "Traveler";

export function validShard(id) {
  const match = /^village-(\d{1,2})$/.exec(String(id || ""));
  if (!match) return false;
  const n = Number(match[1]);
  return n >= 0 && n < SHARD_COUNT && String(n) === match[1];
}

export function shardIndex(id) {
  const match = /^village-(\d{1,2})$/.exec(String(id || ""));
  return match ? Number(match[1]) : 999;
}

export function sanitizeName(input) {
  let s = String(input == null ? "" : input);
  s = s.replace(/[\u0000-\u001f\u007f]/g, " ");
  s = s.replace(/\s+/g, " ").trim();
  try {
    s = s.replace(/[^\p{L}\p{M}\p{N} '.\-]/gu, "");
  } catch (err) {
    s = s.replace(/[^A-Za-z0-9 '.\-]/g, "");
  }
  s = s.replace(/\s+/g, " ").trim();
  if (s.length > 24) s = s.slice(0, 24).trim();
  return s || DEFAULT_NAME;
}

export function normalizeScene(input, fallback) {
  const s = String(input == null ? "" : input).toLowerCase().trim();
  if (SCENES.indexOf(s) !== -1) return s;
  return fallback === undefined ? null : fallback;
}

export function normalizeEmote(input) {
  const s = String(input == null ? "" : input).toLowerCase().trim();
  return EMOTES.indexOf(s) === -1 ? null : s;
}

export function allowOrigin(origin, extra) {
  if (!origin || typeof origin !== "string" || origin === "null") return false;
  let url;
  try {
    url = new URL(origin);
  } catch (err) {
    return false;
  }
  if (url.username || url.password) return false;
  if (url.protocol !== "https:" && url.protocol !== "http:") return false;
  const host = url.hostname.toLowerCase();
  if (host === "localhost" || host === "127.0.0.1" || host === "::1") return true;
  if (url.protocol === "https:" && (host === "bramblewycke.com" || host === "www.bramblewycke.com")) {
    return true;
  }
  const list = String(extra || "").split(",").map(function (item) { return item.trim(); }).filter(Boolean);
  for (let i = 0; i < list.length; i++) {
    let allowed;
    try {
      allowed = new URL(list[i]);
    } catch (err) {
      continue;
    }
    if (allowed.protocol === url.protocol && allowed.hostname.toLowerCase() === host && allowed.port === url.port) {
      return true;
    }
  }
  return false;
}

/**
 * Fill the earliest shard until it reaches the cozy cap, then open the next one.
 * A preferred shard is kept when it is still under the hard cap, so a refresh
 * does not move someone into a different square.
 * Returns null only when every shard is at the hard cap.
 */
export function pickShard(entries, prefer, now) {
  const fresh = [];
  const seen = Object.create(null);
  const list = entries || [];
  for (let i = 0; i < list.length; i++) {
    const entry = list[i];
    if (!entry || !validShard(entry.id) || seen[entry.id]) continue;
    seen[entry.id] = true;
    const stale = !entry.at || (now - entry.at > STALE_REPORT_MS);
    fresh.push({ id: entry.id, n: stale ? 0 : (Number(entry.n) || 0) });
  }
  fresh.sort(function (a, b) { return shardIndex(a.id) - shardIndex(b.id); });

  if (prefer && validShard(prefer)) {
    let n = 0;
    for (let i = 0; i < fresh.length; i++) {
      if (fresh[i].id === prefer) n = fresh[i].n;
    }
    if (n < HARD_CAP) return prefer;
  }

  for (let i = 0; i < fresh.length; i++) {
    if (fresh[i].n < COZY_CAP) return fresh[i].id;
  }
  for (let i = 0; i < SHARD_COUNT; i++) {
    const id = "village-" + i;
    if (!seen[id]) return id;
  }
  for (let i = 0; i < fresh.length; i++) {
    if (fresh[i].n < HARD_CAP) return fresh[i].id;
  }
  return null;
}

export function roomHasRoom(count) {
  return count < HARD_CAP;
}

export function parseClientMessage(msg) {
  if (!msg || typeof msg !== "object" || Array.isArray(msg)) return null;
  if (msg.t === "hello") {
    return {
      t: "hello",
      name: sanitizeName(msg.name),
      scene: normalizeScene(msg.scene, "square"),
      quiet: msg.quiet === true
    };
  }
  if (msg.t === "scene") {
    const scene = normalizeScene(msg.scene, null);
    if (!scene) return null;
    return { t: "scene", scene: scene };
  }
  if (msg.t === "quiet") return { t: "quiet", quiet: msg.quiet === true };
  if (msg.t === "name") return { t: "name", name: sanitizeName(msg.name) };
  if (msg.t === "emote") {
    const emote = normalizeEmote(msg.emote);
    if (!emote) return null;
    return { t: "emote", emote: emote };
  }
  if (msg.t === "beat") return { t: "beat" };
  return null;
}

function cloneVisitor(v) {
  return {
    id: v.id,
    name: v.name,
    scene: v.scene,
    quiet: !!v.quiet,
    pending: !!v.pending,
    seen: v.seen || 0,
    opened: v.opened || v.seen || 0,
    lastEmote: v.lastEmote || 0,
    winStart: v.winStart || 0,
    winCount: v.winCount || 0
  };
}

function emptyScenes() {
  return { square: 0, potter: 0, blacksmith: 0, weaver: 0, storyloom: 0 };
}

export function statePayload(visitors, id) {
  const self = visitors.find(function (v) { return v.id === id; });
  const visible = visitors.filter(function (v) { return !v.pending && !v.quiet; });
  const scenes = emptyScenes();
  let fellows = 0;
  for (let i = 0; i < visible.length; i++) {
    if (visible[i].id === id) continue;
    fellows += 1;
    if (scenes[visible[i].scene] != null) scenes[visible[i].scene] += 1;
  }
  const here = visible
    .filter(function (v) { return self && v.id !== id && v.scene === self.scene; })
    .sort(function (a, b) { return a.id < b.id ? -1 : a.id > b.id ? 1 : 0; })
    .slice(0, 12)
    .map(function (v) { return { id: v.id, name: v.name }; });
  return {
    t: "state",
    quiet: !!(self && self.quiet),
    scene: self ? self.scene : "square",
    fellows: fellows,
    scenes: scenes,
    here: here
  };
}

function pushAll(messages, visitors) {
  for (let i = 0; i < visitors.length; i++) {
    const v = visitors[i];
    if (v.pending) continue;
    if (v.quiet) {
      messages.push({
        to: v.id,
        data: { t: "state", quiet: true, scene: v.scene, fellows: 0, scenes: emptyScenes(), here: [] }
      });
    } else {
      messages.push({ to: v.id, data: statePayload(visitors, v.id) });
    }
  }
}

function bump(v, now) {
  if (!v.winStart || now - v.winStart > FLOOD_WINDOW_MS) {
    v.winStart = now;
    v.winCount = 0;
  }
  v.winCount += 1;
  v.seen = now;
  return v.winCount > FLOOD_MAX;
}

/**
 * Apply one room event.
 * visitors: attachment snapshots
 * event: { t, id, ...fields from parseClientMessage } or { t: "sweep" | "refresh" }
 */
export function reduce(visitors, event, now) {
  const list = (visitors || []).map(cloneVisitor);
  const messages = [];
  const close = [];
  if (!event || !event.t) return { visitors: list, messages: messages, close: close };

  if (event.t === "sweep") {
    for (let i = 0; i < list.length; i++) {
      const v = list[i];
      if (v.pending && now - (v.opened || v.seen) > PENDING_MS) close.push(v.id);
      else if (!v.pending && now - v.seen > STALE_MS) close.push(v.id);
    }
    const alive = list.filter(function (v) { return close.indexOf(v.id) === -1; });
    if (close.length) pushAll(messages, alive);
    return { visitors: alive, messages: messages, close: close };
  }

  if (event.t === "refresh") {
    pushAll(messages, list);
    return { visitors: list, messages: messages, close: close };
  }

  const self = list.find(function (v) { return v.id === event.id; });
  if (!self) return { visitors: list, messages: messages, close: close };

  if (bump(self, now)) {
    close.push(self.id);
    const alive = list.filter(function (v) { return v.id !== self.id; });
    pushAll(messages, alive);
    return { visitors: alive, messages: messages, close: close };
  }

  if (event.t === "hello") {
    const wasPending = self.pending;
    self.name = sanitizeName(event.name);
    self.scene = normalizeScene(event.scene, "square");
    self.quiet = !!event.quiet;
    self.pending = false;
    pushAll(messages, list);
    if (wasPending && !self.quiet) {
      for (let i = 0; i < list.length; i++) {
        const v = list[i];
        if (v.id === self.id || v.pending || v.quiet) continue;
        messages.push({ to: v.id, data: { t: "toast", kind: "arrive", name: self.name, scene: self.scene } });
      }
    }
    return { visitors: list, messages: messages, close: close };
  }

  if (self.pending) return { visitors: list, messages: messages, close: close };

  if (event.t === "scene") {
    const scene = normalizeScene(event.scene, null);
    if (!scene || scene === self.scene) return { visitors: list, messages: messages, close: close };
    self.scene = scene;
    pushAll(messages, list);
    return { visitors: list, messages: messages, close: close };
  }

  if (event.t === "quiet") {
    self.quiet = !!event.quiet;
    pushAll(messages, list);
    return { visitors: list, messages: messages, close: close };
  }

  if (event.t === "name") {
    self.name = sanitizeName(event.name);
    pushAll(messages, list);
    return { visitors: list, messages: messages, close: close };
  }

  if (event.t === "emote") {
    const emote = normalizeEmote(event.emote);
    if (!emote || self.quiet) return { visitors: list, messages: messages, close: close };
    if (self.lastEmote && now - self.lastEmote < EMOTE_GAP_MS) {
      return { visitors: list, messages: messages, close: close };
    }
    self.lastEmote = now;
    messages.push({ to: self.id, data: { t: "ack", kind: emote, scene: self.scene } });
    for (let i = 0; i < list.length; i++) {
      const v = list[i];
      if (v.id === self.id || v.pending || v.quiet) continue;
      messages.push({ to: v.id, data: { t: "toast", kind: emote, name: self.name, scene: self.scene } });
    }
    return { visitors: list, messages: messages, close: close };
  }

  return { visitors: list, messages: messages, close: close };
}
