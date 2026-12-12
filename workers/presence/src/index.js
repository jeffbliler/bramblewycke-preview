/**
 * Bramblewycke presence worker.
 *
 * VillageGate assigns a cozy shard. VillageShard holds the WebSockets for that
 * square and hibernates between messages. An empty shard keeps no alarm, so it
 * costs nothing while the village is quiet.
 */

import {
  HARD_CAP,
  allowOrigin,
  parseClientMessage,
  pickShard,
  reduce,
  roomHasRoom,
  validShard
} from "./logic.js";

const GATE_NAME = "bramblewycke";

function corsHeaders(origin) {
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "content-type",
    "access-control-max-age": "86400",
    vary: "Origin",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff"
  };
}

function json(data, status, origin) {
  const headers = {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff"
  };
  if (origin) Object.assign(headers, corsHeaders(origin));
  return new Response(JSON.stringify(data), { status: status, headers: headers });
}

function randomId() {
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  let out = "";
  for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, "0");
  return out;
}

function messageText(message) {
  if (typeof message === "string") return message;
  if (message instanceof ArrayBuffer) return new TextDecoder().decode(message);
  if (ArrayBuffer.isView(message)) {
    return new TextDecoder().decode(message.buffer, message.byteOffset, message.byteLength);
  }
  return "";
}

export class VillageGate {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
  }

  async fetch(request) {
    const gate = this;
    return this.ctx.blockConcurrencyWhile(function () {
      return gate.route(request);
    });
  }

  async route(request) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");
    if (url.pathname === "/report") return this.report(request);
    if (url.pathname === "/assign") return this.assign(request, origin);
    return json({ ok: false }, 404, allowOrigin(origin, this.env && this.env.ALLOWED_ORIGINS) ? origin : "");
  }

  async loadShards() {
    return (await this.ctx.storage.get("shards")) || {};
  }

  async report(request) {
    let body;
    try {
      body = await request.json();
    } catch (err) {
      return json({ ok: false }, 400);
    }
    if (!body || !validShard(body.id) || !Number.isFinite(body.n) || body.n < 0 || body.n > HARD_CAP) {
      return json({ ok: false }, 400);
    }
    const shards = await this.loadShards();
    shards[body.id] = { n: Math.round(body.n), at: Date.now() };
    await this.ctx.storage.put("shards", shards);
    return json({ ok: true }, 200);
  }

  async assign(request, origin) {
    const extra = this.env && this.env.ALLOWED_ORIGINS;
    if (!allowOrigin(origin, extra)) return json({ ok: false }, 403);
    if (request.method !== "POST") return json({ ok: false }, 405, origin);
    let prefer = "";
    try {
      const body = await request.json();
      if (body && typeof body.prefer === "string") prefer = body.prefer;
    } catch (err) {
      prefer = "";
    }
    const stored = await this.loadShards();
    const entries = Object.keys(stored).map(function (id) {
      return { id: id, n: stored[id].n, at: stored[id].at };
    });
    const shard = pickShard(entries, prefer, Date.now());
    if (!shard) return json({ ok: false, full: true }, 503, origin);
    const host = new URL(request.url);
    const wsProto = host.protocol === "https:" ? "wss:" : "ws:";
    return json({
      ok: true,
      shard: shard,
      ws: wsProto + "//" + host.host + "/ws?shard=" + encodeURIComponent(shard)
    }, 200, origin);
  }
}

export class VillageShard {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    try {
      this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
    } catch (err) {
      /* Older local runtimes ignore the hibernation auto-response pair. */
    }
  }

  async fetch(request) {
    const shard = this;
    return this.ctx.blockConcurrencyWhile(function () {
      return shard.route(request);
    });
  }

  async route(request) {
    const origin = request.headers.get("Origin");
    const extra = this.env && this.env.ALLOWED_ORIGINS;
    if (!allowOrigin(origin, extra)) return json({ ok: false }, 403);
    if (request.headers.get("Upgrade") !== "websocket") return json({ ok: false }, 426, origin);
    const url = new URL(request.url);
    const requested = url.searchParams.get("shard") || "";
    if (!validShard(requested)) return json({ ok: false }, 400, origin);

    let meta = await this.ctx.storage.get("meta");
    if (!meta) {
      meta = { id: requested };
      await this.ctx.storage.put("meta", meta);
    }
    if (meta.id !== requested) return json({ ok: false }, 400, origin);
    if (!roomHasRoom(this.ctx.getWebSockets().length)) return json({ ok: false, full: true }, 503, origin);

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    this.ctx.acceptWebSocket(server);
    const now = Date.now();
    server.serializeAttachment({
      id: randomId(),
      name: "Traveler",
      scene: "square",
      quiet: true,
      pending: true,
      seen: now,
      opened: now,
      lastEmote: 0,
      winStart: now,
      winCount: 0
    });
    await this.armAlarm();
    await this.reportCount();
    return new Response(null, { status: 101, webSocket: client });
  }

  snapshot() {
    const rows = [];
    const sockets = this.ctx.getWebSockets();
    for (let i = 0; i < sockets.length; i++) {
      const att = sockets[i].deserializeAttachment();
      if (att && att.id) rows.push({ ws: sockets[i], att: att });
    }
    return rows;
  }

  async apply(event) {
    this.inApply = true;
    let closed = false;
    try {
      const snap = this.snapshot();
      const result = reduce(snap.map(function (row) { return row.att; }), event, Date.now());
      const byId = new Map();
      for (let i = 0; i < snap.length; i++) byId.set(snap[i].att.id, snap[i].ws);
      for (let i = 0; i < result.visitors.length; i++) {
        const visitor = result.visitors[i];
        const ws = byId.get(visitor.id);
        if (ws) ws.serializeAttachment(visitor);
      }
      for (let i = 0; i < result.messages.length; i++) {
        const msg = result.messages[i];
        const ws = byId.get(msg.to);
        if (!ws) continue;
        try { ws.send(JSON.stringify(msg.data)); } catch (err) { /* socket already closing */ }
      }
      for (let i = 0; i < result.close.length; i++) {
        const ws = byId.get(result.close[i]);
        if (!ws) continue;
        closed = true;
        try { ws.close(1000, "bye"); } catch (err) { /* already closed */ }
      }
    } finally {
      this.inApply = false;
    }
    if (closed) await this.reportCount();
  }

  async onMessage(ws, message) {
    const text = messageText(message);
    if (!text || text.length > 600) {
      if (text && text.length > 600) {
        try { ws.close(1009, "big"); } catch (err) { /* already closed */ }
      }
      return;
    }
    if (text === "ping") return;
    let msg;
    try {
      msg = JSON.parse(text);
    } catch (err) {
      return;
    }
    const parsed = parseClientMessage(msg);
    if (!parsed) return;
    const att = ws.deserializeAttachment();
    if (!att || !att.id) return;
    await this.apply(Object.assign({ id: att.id }, parsed));
  }

  async webSocketMessage(ws, message) {
    const shard = this;
    try {
      await this.ctx.blockConcurrencyWhile(function () {
        return shard.onMessage(ws, message);
      });
    } catch (err) { /* keep the room up */ }
  }

  async webSocketClose(ws) {
    // close() from inside apply() can re-enter this handler. Skipping avoids
    // a nested input-gate wait. apply() already told everyone who remains.
    if (this.inApply) return;
    const shard = this;
    try {
      await this.ctx.blockConcurrencyWhile(async function () {
        let pending = true;
        try {
          const att = ws.deserializeAttachment();
          pending = !att || !!att.pending;
        } catch (err) {
          pending = true;
        }
        if (!pending) await shard.apply({ t: "refresh" });
        await shard.reportCount();
        if (!shard.ctx.getWebSockets().length) {
          try {
            const alarm = await shard.ctx.storage.getAlarm();
            if (alarm) await shard.ctx.storage.deleteAlarm();
          } catch (err) { /* alarm already clear */ }
        }
      });
    } catch (err) { /* socket already gone */ }
  }

  async webSocketError(ws) {
    try { ws.close(1011, "error"); } catch (err) { /* already closed */ }
  }

  async alarm() {
    const shard = this;
    try {
      await this.ctx.blockConcurrencyWhile(async function () {
        await shard.apply({ t: "sweep" });
        const left = shard.ctx.getWebSockets().length;
        await shard.reportCount();
        if (left) await shard.ctx.storage.setAlarm(Date.now() + 30000);
      });
    } catch (err) { /* next message will arm the alarm again */ }
  }

  async armAlarm() {
    try {
      const existing = await this.ctx.storage.getAlarm();
      if (!existing) await this.ctx.storage.setAlarm(Date.now() + 30000);
    } catch (err) { /* a later join will try again */ }
  }

  async reportCount() {
    try {
      const meta = await this.ctx.storage.get("meta");
      if (!meta || !this.env || !this.env.VILLAGE_GATE) return;
      const n = this.ctx.getWebSockets().length;
      const gate = this.env.VILLAGE_GATE.get(this.env.VILLAGE_GATE.idFromName(GATE_NAME));
      await gate.fetch("https://presence.internal/report", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: meta.id, n: n })
      });
    } catch (err) { /* the next alarm heals the count */ }
  }
}

export default {
  async fetch(request, env) {
    try {
      const url = new URL(request.url);
      const origin = request.headers.get("Origin");
      const allowed = allowOrigin(origin, env && env.ALLOWED_ORIGINS);
      if (request.method === "OPTIONS") {
        if (!allowed) return new Response(null, { status: 403 });
        return new Response(null, { status: 204, headers: corsHeaders(origin) });
      }
      if (url.pathname === "/health" || url.pathname === "/") {
        return json({ ok: true, service: "bramblewycke-presence" }, 200);
      }
      if (url.pathname === "/assign") {
        if (!allowed) return json({ ok: false }, 403);
        const gate = env.VILLAGE_GATE.get(env.VILLAGE_GATE.idFromName(GATE_NAME));
        return gate.fetch(request);
      }
      if (url.pathname === "/ws") {
        if (!allowed) return json({ ok: false }, 403);
        const shardName = url.searchParams.get("shard") || "";
        if (!validShard(shardName)) return json({ ok: false }, 400, origin);
        const shard = env.VILLAGE_SHARD.get(env.VILLAGE_SHARD.idFromName(shardName));
        return shard.fetch(request);
      }
      return json({ ok: false }, 404, allowed ? origin : "");
    } catch (err) {
      return json({ ok: false }, 500);
    }
  }
};
