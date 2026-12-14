import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  COZY_CAP,
  EMOTE_GAP_MS,
  FLOOD_MAX,
  HARD_CAP,
  PENDING_MS,
  STALE_MS,
  STALE_REPORT_MS,
  allowOrigin,
  parseClientMessage,
  pickShard,
  reduce,
  roomHasRoom,
  sanitizeName,
  statePayload,
  validShard
} from "../src/logic.js";

const now = 1_700_000_000_000;

function person(id, over) {
  return Object.assign({
    id: id,
    name: id,
    scene: "square",
    quiet: false,
    pending: false,
    seen: now,
    opened: now - 1000,
    lastEmote: 0,
    winStart: now,
    winCount: 1
  }, over);
}

test("caps stay inside a cozy village square", () => {
  assert.ok(COZY_CAP >= 15 && COZY_CAP <= 24);
  assert.ok(HARD_CAP > COZY_CAP && HARD_CAP <= 30);
  assert.equal(roomHasRoom(HARD_CAP - 1), true);
  assert.equal(roomHasRoom(HARD_CAP), false);
});

test("shard ids stay inside the village", () => {
  assert.equal(validShard("village-0"), true);
  assert.equal(validShard("village-39"), true);
  assert.equal(validShard("village-40"), false);
  assert.equal(validShard("village-01"), false);
  assert.equal(validShard("village-1;drop"), false);
  assert.equal(validShard("../village-0"), false);
});

test("pickShard fills a square, then overflows", () => {
  assert.equal(pickShard([], "", now), "village-0");
  assert.equal(pickShard([{ id: "village-0", n: COZY_CAP - 1, at: now }], "", now), "village-0");
  assert.equal(pickShard([{ id: "village-0", n: COZY_CAP, at: now }], "", now), "village-1");
  assert.equal(pickShard([
    { id: "village-0", n: HARD_CAP, at: now },
    { id: "village-1", n: 4, at: now }
  ], "", now), "village-1");
});

test("pickShard keeps a visitor in their square until the hard cap", () => {
  const entries = [{ id: "village-0", n: COZY_CAP + 2, at: now }];
  assert.equal(pickShard(entries, "village-0", now), "village-0");
  assert.equal(pickShard([{ id: "village-0", n: HARD_CAP, at: now }], "village-0", now), "village-1");
  assert.equal(pickShard([{ id: "../etc", n: 0, at: now }], "nope", now), "village-0");
});

test("pickShard treats a stale count as an empty square", () => {
  const stale = [{ id: "village-0", n: HARD_CAP, at: now - STALE_REPORT_MS - 1 }];
  assert.equal(pickShard(stale, "", now), "village-0");
});

test("pickShard packs the earliest open square only when every id exists", () => {
  const entries = [];
  for (let i = 0; i < 40; i++) entries.push({ id: "village-" + i, n: COZY_CAP + 1, at: now });
  assert.equal(pickShard(entries, "", now), "village-0");
  for (let i = 0; i < entries.length; i++) entries[i].n = HARD_CAP;
  assert.equal(pickShard(entries, "village-4", now), null);
});

test("names become a short friendly label", () => {
  assert.equal(sanitizeName("   "), "Traveler");
  assert.equal(sanitizeName(null), "Traveler");
  assert.equal(sanitizeName("  Ana  "), "Ana");
  assert.equal(sanitizeName("O'Brien"), "O'Brien");
  assert.equal(sanitizeName("Anne-Marie"), "Anne-Marie");
  assert.equal(sanitizeName("José"), "José");
  assert.equal(sanitizeName("hello\nthere"), "hello there");
  assert.equal(sanitizeName("<script>"), "script");
  assert.equal(sanitizeName("🌿"), "Traveler");
  assert.equal(sanitizeName("Ana 🌿"), "Ana");
  assert.equal(sanitizeName("a".repeat(40)).length <= 24, true);
});

test("origins are the village, localhost, or an explicit extra", () => {
  assert.equal(allowOrigin("https://bramblewycke.com"), true);
  assert.equal(allowOrigin("https://www.bramblewycke.com"), true);
  assert.equal(allowOrigin("http://bramblewycke.com"), false);
  assert.equal(allowOrigin("http://localhost:5500"), true);
  assert.equal(allowOrigin("http://127.0.0.1:8787"), true);
  assert.equal(allowOrigin("https://evil.com"), false);
  assert.equal(allowOrigin("https://bramblewycke.com.evil.com"), false);
  assert.equal(allowOrigin("null"), false);
  assert.equal(allowOrigin(""), false);
  assert.equal(allowOrigin("https://preview.example.com", "https://preview.example.com"), true);
  assert.equal(allowOrigin("https://preview.example.com:444", "https://preview.example.com"), false);
});

test("client messages are a small allow-list", () => {
  assert.deepEqual(parseClientMessage({ t: "hello" }), {
    t: "hello", name: "Traveler", scene: "square", quiet: false
  });
  assert.equal(parseClientMessage({ t: "scene", scene: "storyloom" }).scene, "storyloom");
  assert.equal(parseClientMessage({ t: "scene", scene: "hummel" }), null);
  assert.equal(parseClientMessage({ t: "emote", emote: "wave" }).emote, "wave");
  assert.equal(parseClientMessage({ t: "emote", emote: "dance" }), null);
  assert.equal(parseClientMessage({ t: "beat" }).t, "beat");
  assert.equal(parseClientMessage(["hello"]), null);
  assert.equal(parseClientMessage(null), null);
  assert.equal(parseClientMessage({ t: "quiet", quiet: "yes" }).quiet, false);
});

test("a new arrival is announced once, and quiet arrivals stay quiet", () => {
  const mara = person("m", { name: "Mara" });
  const pending = person("n", { name: "Traveler", pending: true, quiet: true });
  const hello = reduce([mara, pending], {
    t: "hello", id: "n", name: "Ned", scene: "potter", quiet: false
  }, now);
  const ned = hello.visitors.find(function (v) { return v.id === "n"; });
  assert.equal(ned.pending, false);
  assert.equal(ned.name, "Ned");
  assert.equal(ned.scene, "potter");
  const toast = hello.messages.find(function (m) { return m.to === "m" && m.data.t === "toast"; });
  assert.equal(toast.data.kind, "arrive");
  assert.equal(toast.data.name, "Ned");
  const self = hello.messages.find(function (m) { return m.to === "n" && m.data.t === "state"; });
  assert.equal(self.data.fellows, 1);
  assert.equal(self.data.here.length, 0);

  const quietHello = reduce([mara, person("q", { pending: true, quiet: true })], {
    t: "hello", id: "q", name: "Ivy", scene: "square", quiet: true
  }, now);
  assert.equal(quietHello.messages.some(function (m) { return m.data.t === "toast"; }), false);
});

test("fellow travelers exclude you and anyone in quiet mode", () => {
  const view = statePayload([
    person("a", { name: "Ned" }),
    person("b", { name: "Mara", quiet: true }),
    person("c", { name: "Ivy", scene: "potter" }),
    person("d", { name: "Ann", pending: true })
  ], "a");
  assert.equal(view.fellows, 1);
  assert.equal(view.scenes.potter, 1);
  assert.equal(view.scenes.square, 0);
  assert.deepEqual(view.here, []);
  const withAnn = statePayload([
    person("a", { name: "Ned" }),
    person("c", { name: "Ivy" })
  ], "a");
  assert.equal(withAnn.fellows, 1);
  assert.deepEqual(withAnn.here, [{ id: "c", name: "Ivy" }]);
});

test("greetings are rate limited and skipped for quiet visitors", () => {
  const room = [person("a", { name: "Ned" }), person("b", { name: "Mara" }), person("c", { name: "Ivy", quiet: true })];
  const first = reduce(room, { t: "emote", id: "a", emote: "wave" }, now);
  assert.equal(first.messages.some(function (m) { return m.to === "a" && m.data.t === "ack" && m.data.kind === "wave"; }), true);
  assert.equal(first.messages.some(function (m) { return m.to === "b" && m.data.kind === "wave"; }), true);
  assert.equal(first.messages.some(function (m) { return m.to === "c"; }), false);
  const tooSoon = reduce(first.visitors, { t: "emote", id: "a", emote: "lantern" }, now + 1000);
  assert.equal(tooSoon.messages.length, 0);
  const later = reduce(first.visitors, { t: "emote", id: "a", emote: "admire" }, now + EMOTE_GAP_MS);
  assert.equal(later.messages.some(function (m) { return m.data.t === "ack" && m.data.kind === "admire"; }), true);
  const quiet = reduce([person("a", { quiet: true })], { t: "emote", id: "a", emote: "wave" }, now);
  assert.equal(quiet.messages.length, 0);
});

test("walking to a cottage moves the lantern, without a toast", () => {
  const moved = reduce([
    person("a", { name: "Ned" }),
    person("b", { name: "Ellis", scene: "potter" })
  ], { t: "scene", id: "a", scene: "potter" }, now);
  assert.equal(moved.messages.some(function (m) { return m.data.t === "toast"; }), false);
  const view = moved.messages.find(function (m) { return m.to === "a" && m.data.t === "state"; });
  assert.equal(view.data.scene, "potter");
  assert.deepEqual(view.data.here, [{ id: "b", name: "Ellis" }]);
});

test("stale and unfinished sockets are closed", () => {
  const pending = reduce([person("a", { pending: true, opened: now - PENDING_MS - 1 })], { t: "sweep" }, now);
  assert.deepEqual(pending.close, ["a"]);
  const fresh = reduce([person("a", { seen: now - 60000 })], { t: "sweep" }, now);
  assert.equal(fresh.close.length, 0);
  const stale = reduce([
    person("a", { seen: now - STALE_MS - 1 }),
    person("b", { name: "Mara" })
  ], { t: "sweep" }, now);
  assert.deepEqual(stale.close, ["a"]);
  assert.equal(stale.messages.some(function (m) { return m.to === "b" && m.data.t === "state"; }), true);
});

test("a noisy socket is closed", () => {
  const noisy = person("a", { winStart: now, winCount: FLOOD_MAX });
  const result = reduce([noisy, person("b")], { t: "beat", id: "a" }, now + 1000);
  assert.deepEqual(result.close, ["a"]);
  assert.equal(result.visitors.some(function (v) { return v.id === "a"; }), false);
});

test("worker source uses hibernating websockets and stays quiet", () => {
  const src = readFileSync(new URL("../src/index.js", import.meta.url), "utf8");
  assert.match(src, /acceptWebSocket/);
  assert.match(src, /webSocketMessage/);
  assert.match(src, /webSocketClose/);
  assert.match(src, /serializeAttachment/);
  assert.match(src, /setWebSocketAutoResponse/);
  assert.match(src, /deleteAlarm/);
  assert.equal(src.includes("console."), false);
  assert.equal(src.includes("\u2014"), false);
});

test("the page keeps a single presence config and the village already shipped", () => {
  const root = new URL("../../../", import.meta.url);
  const html = readFileSync(new URL("index.html", root), "utf8");
  const presence = readFileSync(new URL("assets/presence.js", root), "utf8");
  const css = readFileSync(new URL("assets/world.css", root), "utf8");
  assert.deepEqual(html.match(/data-presence-url="[^"]*"/g), [
    'data-presence-url="https://bramblewycke-presence.jeff-bliler.workers.dev"'
  ]);
  assert.match(html, /assets\/presence\.js/);
  assert.match(html, /cloudflareinsights\.com\/beacon\.min\.js/);
  assert.match(html, /Founding 100/);
  assert.match(html, /Free Lifetime Membership/);
  assert.match(html, /Story Loom Legacy/);
  assert.match(html, /Village Welcomer/);
  assert.match(html, /Cottage 4 · Story Loom/);
  assert.match(html, /Say Hello/);
  assert.match(html, /Admire Craft/);
  assert.match(html, /Ring Lantern/);
  assert.equal(html.includes("\u2014"), false);
  assert.equal(presence.includes("console."), false);
  assert.equal(presence.includes("\u2014"), false);
  assert.match(presence, /BRAMBLEWYCKE_PRESENCE_URL/);
  assert.match(presence, /presenceDemo/);
  assert.match(presence, /data-presence-url/);
  assert.match(presence, /Just you, for now/);
  assert.match(presence, /You waved from /);
  assert.match(presence, /presence-figure/);
  assert.match(presence, /data-walk-x/);
  assert.match(html, /id="walkLeft"/);
  assert.match(html, /id="walkRight"/);
  assert.match(css, /\.presence-hud/);
  assert.match(css, /\.presence-figure/);
  assert.match(css, /\.walk-pad/);
  const worldJs = readFileSync(new URL("assets/world.js", root), "utf8");
  assert.match(worldJs, /data-walk-x/);
  assert.match(worldJs, /function stepWalk/);
  assert.equal(worldJs.includes("\u2014"), false);
  assert.equal(css.includes("\u2014"), false);
  const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
  assert.match(readme, /wrangler deploy/);
  assert.equal(readme.includes("\u2014"), false);
});
