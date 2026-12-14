# Bramblewycke presence

A small Cloudflare Worker and two Durable Object classes that let Village Square show who else is wandering, without keeping a server awake.

## Cost

Idle shards are the steady state. `VillageShard` uses the WebSocket Hibernation API. While nobody is connected it does not keep an alarm, and a hibernated object is not billed for duration.

A shard wakes for a join, a leave, a scene change, a greeting, or a heartbeat about every 25 seconds while someone is present. `VillageGate` wakes only when a visitor arrives, leaves, or a shard refreshes its count. Each square holds a cozy handful of people, so a busy shard is a few short wakes, not a process that stays up.

## Rooms

`VillageGate` is one object, named `bramblewycke`. It remembers the last count each shard reported. It fills `village-0` until 18 visitors, then opens `village-1`, and so on, up to 40 squares. 28 is the hard cap on a single shard. A visitor who still has a shard id from this browser session returns to it while it is under that cap, so a refresh does not drop them into a different square.

`VillageShard` keeps each socket in a hibernation attachment:

- scene: `square`, `potter`, `blacksmith`, `weaver`, or `storyloom`
- an optional display name, or `Traveler` when it is left blank
- quiet mode, which hides that visitor from everyone else
- greetings: Wave, Admire Craft, and Ring Lantern, at most one every 8 seconds

Sockets that never say hello are closed on the next sweep. A connection with no heartbeat for 3 minutes is closed. Origins are limited to `https://bramblewycke.com`, `https://www.bramblewycke.com`, localhost on any port, and any extra origins listed in `ALLOWED_ORIGINS`.

## Deploy

From this directory, after `npx wrangler login`:

```bash
npx wrangler deploy
```

Wrangler prints the worker URL. The deployed worker is `https://bramblewycke-presence.jeff-bliler.workers.dev`.

```bash
curl -s https://bramblewycke-presence.jeff-bliler.workers.dev/health
```

You want `{"ok":true,"service":"bramblewycke-presence"}`.

The first deploy creates the Durable Objects. Leave the `v1` migration tag as it is after that.

To run it on your machine:

```bash
npx wrangler dev
```

That listens on `http://127.0.0.1:8787`.

```bash
curl -s -X POST http://127.0.0.1:8787/assign \
  -H 'Origin: http://127.0.0.1:8787' \
  -H 'content-type: application/json' \
  -d '{}'
```

The reply includes `shard` and a `ws` URL. Open the site against that origin to walk a real square with two browser tabs.

## Wire the site

The page opens a socket only when a worker origin is set. Either place works. If both are set, the script value wins.

- `data-presence-url` on `#world` in `index.html`
- `window.BRAMBLEWYCKE_PRESENCE_URL`, assigned before `assets/presence.js` loads

Use the origin only. The live `index.html` already points `#world` at the deployed worker:

```html
<section id="world" data-presence-url="https://bramblewycke-presence.jeff-bliler.workers.dev">
```

The same origin can be set in script instead. If both are set, the script value wins:

```html
<script>window.BRAMBLEWYCKE_PRESENCE_URL = "https://bramblewycke-presence.jeff-bliler.workers.dev";</script>
```

An empty attribute stays on "Just you, for now" and does not open a socket.

To preview the presence HUD, the lantern markers, and Say Hello before deploy, open:

```text
/?presenceDemo=1#square
```

Demo mode does not call the network. Add it to a page that already has a worker URL when you want the local preview instead of the live square.

The presence pill is quiet mode. One click hides fellow travelers and your own marker. Say Hello offers Wave, Admire Craft, and Ring Lantern. A name is optional.

On the path, the gold figure labeled You is this visitor. Other people in the same place are green lantern bearers with their names. Arrow keys, Walk left, Walk right, or a tap on the path move that figure. A quick sideways swipe, the dock, and the cottage pins still jump from one cottage to the next. The worker repeats each visitor's name, so the page tucks the path position onto the end of that name and strips the two numbers before anyone reads it.

## Tests

```bash
node --test test/logic.test.mjs
```

No install step. The tests cover shard assignment, origin checks, names, greetings, rate limits, quiet mode, and stale sockets.
