(function () {
  "use strict";
  try { boot(); } catch (err) { return; }

  function boot() {
    var hud = document.getElementById("presenceHud");
    var world = document.getElementById("world");
    var label = document.getElementById("presenceLabel");
    var preview = document.getElementById("presencePreview");
    var pill = document.getElementById("presenceQuiet");
    var hello = document.getElementById("presenceHello");
    var menu = document.getElementById("presenceMenu");
    var nameInput = document.getElementById("presenceName");
    var toasts = document.getElementById("presenceToasts");
    var lanterns = document.getElementById("presenceLanterns");
    if (!hud || !world || !label || !pill || !hello || !menu) return;

    var SCENES = ["square", "potter", "blacksmith", "weaver", "storyloom"];
    var PLACES = {
      square: "the square",
      potter: "the pottery",
      blacksmith: "the forge",
      weaver: "the loom",
      storyloom: "Story Loom"
    };
    var DEMO = [
      { id: "d1", name: "Mara", scene: "square", x: 36, y: 74 },
      { id: "d2", name: "Ned", scene: "square", x: 62, y: 76 },
      { id: "d3", name: "Ellis", scene: "potter", x: 40, y: 70 },
      { id: "d4", name: "Anna", scene: "weaver", x: 48, y: 70 },
      { id: "d5", name: "Ivy", scene: "storyloom", x: 44, y: 72 }
    ];
    var memory = {};
    var socket = null;
    var connecting = false;
    var paused = true;
    var beatTimer = 0;
    var coolTimer = 0;
    var cooling = false;
    var greeted = false;
    var demoMode = false;
    var configured = "";

    function knownScene(scene) {
      return SCENES.indexOf(scene) === -1 ? "" : scene;
    }

    function cleanName(input) {
      var s = String(input == null ? "" : input).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
      try { s = s.replace(/[^\p{L}\p{M}\p{N} '.\-]/gu, ""); } catch (err) { s = s.replace(/[^A-Za-z0-9 '.\-]/g, ""); }
      s = s.replace(/\s+/g, " ").trim();
      if (s.length > 24) s = s.slice(0, 24).trim();
      return s || "Traveler";
    }

    function unpackFellow(raw) {
      var s = cleanName(raw);
      var match = /^(.*)\s+(\d{1,3})\s+(\d{1,3})$/.exec(s);
      if (!match) return { name: s, x: null, y: null };
      var x = Number(match[2]);
      var y = Number(match[3]);
      if (x > 100 || y > 100) return { name: s, x: null, y: null };
      return { name: cleanName(match[1]), x: x, y: y };
    }

    function packFellow(name, x, y) {
      var base = unpackFellow(name).name;
      if (base.length > 16) base = base.slice(0, 16).trim();
      if (!base) base = "Traveler";
      var px = Math.round(Number(x));
      var py = Math.round(Number(y));
      if (px !== px || py !== py || px < 0 || px > 100 || py < 0 || py > 100) return base;
      return base + " " + px + " " + py;
    }

    function selfSpot() {
      var x = Number(world.getAttribute("data-walk-x"));
      var y = Number(world.getAttribute("data-walk-y"));
      if (x !== x) x = 50;
      if (y !== y) y = 74;
      return {
        x: Math.max(0, Math.min(100, x)),
        y: Math.max(0, Math.min(100, y))
      };
    }

    var lastPacked = "";
    var lastPosAt = 0;
    var posTimer = 0;

    function storeGet(area, key) {
      try {
        var box = area === "session" ? sessionStorage : localStorage;
        var value = box.getItem(key);
        if (value != null) return value;
      } catch (err) {}
      return memory[area + ":" + key] || "";
    }

    function storeSet(area, key, value) {
      memory[area + ":" + key] = value;
      try {
        var box = area === "session" ? sessionStorage : localStorage;
        box.setItem(key, value);
      } catch (err) {}
    }

    function assignUrl(raw) {
      if (!raw || !/^(https?|wss?):\/\//i.test(raw)) return "";
      var u;
      try { u = new URL(raw); } catch (err) { return ""; }
      if (u.protocol === "wss:") u.protocol = "https:";
      else if (u.protocol === "ws:") u.protocol = "http:";
      if (u.protocol !== "https:" && u.protocol !== "http:") return "";
      var path = u.pathname.replace(/\/(assign|ws|health)\/?$/i, "").replace(/\/$/, "");
      return u.protocol + "//" + u.host + path + "/assign";
    }

    function safeWs(wsUrl) {
      var ws;
      var base;
      try {
        ws = new URL(wsUrl);
        base = new URL(configured);
      } catch (err) { return ""; }
      if (ws.protocol !== "wss:" && ws.protocol !== "ws:") return "";
      if (ws.host !== base.host) return "";
      if (!/\/ws$/.test(ws.pathname)) return "";
      var shard = ws.searchParams.get("shard") || "";
      var match = /^village-(\d{1,2})$/.exec(shard);
      if (!match) return "";
      var n = Number(match[1]);
      if (String(n) !== match[1] || n < 0 || n > 39) return "";
      return ws.toString();
    }

    function readConfiguredUrl() {
      try {
        var fromWindow = window.BRAMBLEWYCKE_PRESENCE_URL;
        if (typeof fromWindow === "string" && fromWindow.trim()) return fromWindow.trim();
      } catch (err) {}
      return (world.getAttribute("data-presence-url") || "").trim();
    }

    function wantsDemo() {
      try { return new URLSearchParams(window.location.search).get("presenceDemo") === "1"; }
      catch (err) { return /(?:^|[?&])presenceDemo=1(?:&|$)/.test(window.location.search || ""); }
    }

    var state = {
      mode: "local",
      quiet: storeGet("local", "bw-presence-quiet") === "1",
      name: cleanName(storeGet("local", "bw-presence-name") || "Traveler"),
      scene: "square",
      fellows: 0,
      here: [],
      linked: false,
      sentScene: ""
    };
    demoMode = wantsDemo();
    configured = demoMode ? "" : assignUrl(readConfiguredUrl());

    function placeName(scene) {
      return PLACES[knownScene(scene)] || "the village";
    }

    function phrase(kind, name, scene, self) {
      var place = placeName(scene);
      var who = unpackFellow(name).name;
      if (self) {
        if (kind === "wave") return "You waved from " + place + ".";
        if (kind === "admire") return "You paused to admire the craft.";
        if (kind === "lantern") return "You rang a small lantern.";
      }
      if (kind === "arrive") return who + " stepped into " + place + ".";
      if (kind === "wave") return who + " waved from " + place + ".";
      if (kind === "admire") return who + " paused to admire the craft.";
      if (kind === "lantern") return who + " rang a small lantern.";
      return "";
    }

    function dotPosition(id, scene, index) {
      var slots = {
        square: [[44, 63], [56, 66], [49, 71], [61, 60], [40, 68], [66, 70], [52, 58], [58, 74]],
        potter: [[34, 66], [42, 72], [30, 74], [46, 62]],
        blacksmith: [[68, 66], [76, 72], [62, 70], [72, 60]],
        weaver: [[38, 64], [46, 70], [32, 72], [50, 62]],
        storyloom: [[30, 68], [38, 74], [24, 76], [42, 64]]
      };
      var list = slots[scene] || slots.square;
      var slot = list[index % list.length];
      return { x: slot[0], y: slot[1] };
    }

    function placeHud() {
      var bar = world.querySelector(".world-bar");
      var narrow = window.matchMedia && window.matchMedia("(max-width: 800px)").matches;
      if (narrow && state.scene === "storyloom" && bar) {
        var top = bar.offsetTop + bar.offsetHeight - 52;
        if (top < 8) top = 8;
        hud.style.top = top + "px";
        hud.style.bottom = "auto";
        hud.style.right = "22px";
        hud.style.left = "auto";
      } else {
        hud.style.top = "";
        hud.style.bottom = "";
        hud.style.right = "";
        hud.style.left = "";
      }
    }

    function peopleHere() {
      if (state.quiet) return [];
      if (state.mode === "demo") return DEMO.filter(function (p) { return p.scene === state.scene; });
      if (state.mode === "live" && state.linked && Array.isArray(state.here)) return state.here.slice(0, 8);
      return [];
    }

    function labelText() {
      if (state.quiet) return "Quiet";
      var live = state.mode === "demo" || (state.mode === "live" && state.linked);
      if (!live) return "Just you, for now";
      var n = state.mode === "demo" ? DEMO.length : state.fellows;
      if (!n) return "Just you in the village";
      if (n === 1) return "1 fellow traveler";
      return n + " fellow travelers";
    }

    function closeMenu() {
      menu.hidden = true;
      hello.setAttribute("aria-expanded", "false");
    }

    function showHello() {
      return !state.quiet && (state.mode === "demo" || (state.mode === "live" && state.linked));
    }

    function render() {
      var text = labelText();
      label.textContent = text;
      if (preview) preview.hidden = !(state.mode === "demo" && !state.quiet);
      pill.setAttribute("aria-pressed", state.quiet ? "true" : "false");
      if (state.quiet) pill.setAttribute("aria-label", "Show fellow travelers");
      else if (showHello()) pill.setAttribute("aria-label", text + ". Hide fellow travelers");
      else pill.setAttribute("aria-label", "Just you, for now");
      hello.hidden = !showHello();
      if (hello.hidden) closeMenu();
      hud.setAttribute("data-state", state.quiet ? "quiet" : state.mode);
      if (nameInput && document.activeElement !== nameInput) nameInput.value = state.name;
      placeHud();
      paintFigures();
    }

    function paintFigures() {
      if (!lanterns) return;
      var spot = selfSpot();
      var rows = [{ id: "you", name: "You", x: spot.x, y: spot.y, you: true }];
      peopleHere().forEach(function (p, index) {
        rows.push({
          id: String(p.id || ("f" + index)),
          name: p.name,
          x: typeof p.x === "number" ? p.x : 30 + (index * 12) % 48,
          y: typeof p.y === "number" ? p.y : spot.y,
          you: false
        });
      });
      var keep = {};
      for (var i = 0; i < rows.length; i++) keep[rows[i].id] = true;
      var kids = Array.prototype.slice.call(lanterns.children);
      for (var k = 0; k < kids.length; k++) {
        if (!keep[kids[k].getAttribute("data-id")]) lanterns.removeChild(kids[k]);
      }
      for (var r = 0; r < rows.length; r++) placeFigure(rows[r]);
    }

    function placeFigure(p) {
      var fig = null;
      var kids = lanterns.children;
      for (var i = 0; i < kids.length; i++) {
        if (kids[i].getAttribute("data-id") === p.id) fig = kids[i];
      }
      if (!fig) {
        fig = document.createElement("span");
        fig.setAttribute("data-id", p.id);
        var body = document.createElement("i");
        body.className = "bearer";
        body.setAttribute("aria-hidden", "true");
        var cap = document.createElement("b");
        fig.appendChild(body);
        fig.appendChild(cap);
        lanterns.appendChild(fig);
      }
      fig.className = "presence-figure" + (p.you ? " is-you" : "");
      fig.style.left = Math.max(8, Math.min(92, p.x)).toFixed(1) + "%";
      fig.style.top = Math.max(46, Math.min(86, p.y)).toFixed(1) + "%";
      var cap = fig.querySelector("b");
      if (cap) cap.textContent = p.you ? "You" : cleanName(p.name);
    }

    function sendPos(force) {
      if (demoMode || state.quiet || !state.linked) return;
      var spot = selfSpot();
      var packed = packFellow(state.name, spot.x, spot.y);
      if (!force && packed === lastPacked) return;
      var t = Date.now();
      if (!force && t - lastPosAt < 1100) {
        clearTimeout(posTimer);
        posTimer = setTimeout(function () { sendPos(false); }, 1100);
        return;
      }
      lastPosAt = t;
      lastPacked = packed;
      send({ t: "name", name: packed });
    }

    function showToast(text) {
      if (!text || state.quiet || !toasts) return;
      while (toasts.children.length >= 2) toasts.removeChild(toasts.firstChild);
      var chip = document.createElement("p");
      chip.className = "presence-toast";
      chip.textContent = text;
      toasts.appendChild(chip);
      setTimeout(function () {
        if (chip.parentNode) chip.parentNode.removeChild(chip);
      }, 3900);
    }

    function startCool() {
      cooling = true;
      hello.setAttribute("aria-disabled", "true");
      clearTimeout(coolTimer);
      coolTimer = setTimeout(function () {
        cooling = false;
        hello.removeAttribute("aria-disabled");
      }, 8000);
    }

    function nearbyDemo() {
      for (var i = 0; i < DEMO.length; i++) if (DEMO[i].scene === state.scene) return DEMO[i];
      return DEMO[0];
    }

    function chooseEmote(kind) {
      if (cooling || state.quiet || !showHello()) return;
      if (kind !== "wave" && kind !== "admire" && kind !== "lantern") return;
      closeMenu();
      startCool();
      if (state.mode === "demo") {
        showToast(phrase(kind, state.name, state.scene, true));
        if (kind === "wave") {
          var friend = nearbyDemo();
          setTimeout(function () {
            if (!state.quiet) showToast(phrase("wave", friend.name, friend.scene, false));
          }, 1100);
        }
        return;
      }
      send({ t: "emote", emote: kind });
    }

    function stopBeat() {
      if (beatTimer) clearInterval(beatTimer);
      beatTimer = 0;
    }

    function send(obj) {
      if (!socket || socket.readyState !== 1) return;
      try { socket.send(JSON.stringify(obj)); } catch (err) {}
    }

    function onServer(data) {
      if (!data || typeof data !== "object") return;
      if (data.t === "full") {
        storeSet("session", "bw-presence-shard", "");
        try { if (socket) socket.close(); } catch (err) {}
        return;
      }
      if (data.t === "state") {
        state.linked = true;
        state.mode = "live";
        state.fellows = 0;
        state.here = [];
        if (!state.quiet && data.quiet !== true) {
          state.fellows = typeof data.fellows === "number" ? Math.max(0, Math.min(40, data.fellows)) : 0;
          if (Array.isArray(data.here)) {
            data.here.slice(0, 8).forEach(function (row) {
              if (!row || typeof row.id !== "string") return;
              var unpacked = unpackFellow(row.name);
              var x = typeof row.x === "number" ? row.x : unpacked.x;
              var y = typeof row.y === "number" ? row.y : unpacked.y;
              state.here.push({
                id: row.id.slice(0, 32),
                name: unpacked.name,
                x: x,
                y: y
              });
            });
          }
        }
        render();
        return;
      }
      if (data.t === "toast" && !state.quiet) {
        var kind = data.kind;
        if (kind !== "arrive" && kind !== "wave" && kind !== "admire" && kind !== "lantern") return;
        showToast(phrase(kind, data.name, knownScene(data.scene) || "square", false));
        return;
      }
      if (data.t === "ack") {
        var ack = data.kind;
        if (ack !== "wave" && ack !== "admire" && ack !== "lantern") return;
        showToast(phrase(ack, state.name, knownScene(data.scene) || state.scene, true));
      }
    }

    function goLocal() {
      if (demoMode) return;
      state.mode = "local";
      state.linked = false;
      state.fellows = 0;
      state.here = [];
      stopBeat();
      render();
    }

    function openSocket(wsUrl, shard, attempt) {
      var url = safeWs(wsUrl);
      if (!url) {
        connecting = false;
        goLocal();
        return;
      }
      var ws;
      try { ws = new WebSocket(url); } catch (err) {
        connecting = false;
        goLocal();
        return;
      }
      socket = ws;
      var timed = setTimeout(function () {
        try { ws.close(); } catch (err) {}
      }, 4000);
      ws.onopen = function () {
        clearTimeout(timed);
        connecting = false;
        storeSet("session", "bw-presence-shard", shard);
        state.sentScene = state.scene;
        send({ t: "hello", name: unpackFellow(state.name).name, scene: state.scene, quiet: state.quiet });
        if (!state.quiet) {
          var spot = selfSpot();
          var packed = packFellow(state.name, spot.x, spot.y);
          lastPacked = packed;
          lastPosAt = Date.now();
          send({ t: "name", name: packed });
        }
        stopBeat();
        beatTimer = setInterval(function () { send({ t: "beat" }); }, 25000);
      };
      ws.onmessage = function (ev) {
        if (typeof ev.data !== "string") return;
        var data;
        try { data = JSON.parse(ev.data); } catch (err) { return; }
        try { onServer(data); } catch (err) {}
      };
      ws.onerror = function () {};
      ws.onclose = function () {
        clearTimeout(timed);
        stopBeat();
        state.linked = false;
        if (socket === ws) socket = null;
        connecting = false;
        if (paused || demoMode) return;
        if (attempt < 1) {
          connect(attempt + 1);
          return;
        }
        goLocal();
      };
    }

    function connect(attempt) {
      if (demoMode || paused || !configured || connecting || socket) return;
      connecting = true;
      state.mode = "live";
      var prefer = attempt > 0 ? "" : storeGet("session", "bw-presence-shard");
      var ctrl = typeof AbortController === "function" ? new AbortController() : null;
      var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 4000);
      var opts = {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ prefer: prefer || "" }),
        credentials: "omit",
        cache: "no-store"
      };
      if (ctrl) opts.signal = ctrl.signal;
      fetch(configured, opts).then(function (res) {
        clearTimeout(timer);
        return res.json().then(function (data) {
          if (!res.ok || !data || data.ok !== true || typeof data.ws !== "string") throw new Error("assign");
          return data;
        });
      }).then(function (data) {
        if (paused) {
          connecting = false;
          return;
        }
        openSocket(data.ws, data.shard || "", attempt || 0);
      }).catch(function () {
        clearTimeout(timer);
        connecting = false;
        if (!paused && (attempt || 0) < 1) connect((attempt || 0) + 1);
        else goLocal();
      });
    }

    function dropSocket() {
      stopBeat();
      var ws = socket;
      socket = null;
      connecting = false;
      if (ws) {
        try { ws.close(1000, "away"); } catch (err) {}
      }
    }

    function sync() {
      try { syncNow(); } catch (err) {}
    }

    function syncNow() {
      var onLane = document.documentElement.classList.contains("show-lane");
      state.scene = knownScene(world.getAttribute("data-place")) || "square";
      if (!onLane) {
        paused = true;
        dropSocket();
        render();
        return;
      }
      paused = false;
      if (demoMode) {
        state.mode = "demo";
        state.fellows = DEMO.length;
        render();
        if (!greeted && !state.quiet) {
          greeted = true;
          setTimeout(function () {
            if (!state.quiet && demoMode) showToast("Mara is wandering the square.");
          }, 700);
        }
        return;
      }
      if (!configured) {
        state.mode = "local";
        state.linked = false;
        render();
        return;
      }
      if (socket && (socket.readyState === 2 || socket.readyState === 3)) socket = null;
      if (socket && socket.readyState === 1 && state.linked && state.sentScene !== state.scene) {
        state.sentScene = state.scene;
        send({ t: "scene", scene: state.scene });
      }
      if (!socket && !connecting) connect(0);
      render();
      sendPos(false);
    }

    pill.addEventListener("click", function (e) {
      e.stopPropagation();
      state.quiet = !state.quiet;
      storeSet("local", "bw-presence-quiet", state.quiet ? "1" : "0");
      if (state.quiet) {
        closeMenu();
        if (toasts) toasts.textContent = "";
      }
      render();
      if (!demoMode && state.linked) send({ t: "quiet", quiet: state.quiet });
      if (!state.quiet) sendPos(true);
    });

    hello.addEventListener("click", function (e) {
      e.stopPropagation();
      if (cooling || hello.hidden) return;
      var willOpen = menu.hidden;
      menu.hidden = !willOpen;
      hello.setAttribute("aria-expanded", willOpen ? "true" : "false");
    });

    menu.addEventListener("click", function (e) {
      e.stopPropagation();
      var button = e.target.closest ? e.target.closest("[data-emote]") : null;
      if (!button) return;
      chooseEmote(button.getAttribute("data-emote"));
    });

    if (nameInput) {
      nameInput.value = state.name;
      nameInput.addEventListener("keydown", function (e) {
        if (e.key === "Enter") {
          e.preventDefault();
          nameInput.blur();
        }
      });
      nameInput.addEventListener("change", function () {
        state.name = cleanName(nameInput.value);
        nameInput.value = state.name;
        storeSet("local", "bw-presence-name", state.name);
        if (!demoMode && state.linked) sendPos(true);
      });
    }

    document.addEventListener("click", function () { closeMenu(); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !menu.hidden) closeMenu();
    });
    window.addEventListener("hashchange", sync);
    window.addEventListener("pageshow", function (e) { if (e.persisted) sync(); });
    document.addEventListener("visibilitychange", function () { if (!document.hidden) sync(); });
    window.addEventListener("pagehide", function () {
      paused = true;
      dropSocket();
    });
    if (window.MutationObserver) {
      var watch = new MutationObserver(sync);
      watch.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
      watch.observe(world, { attributes: true, attributeFilter: ["data-place", "data-walk-x", "data-walk-y"] });
    }
    window.addEventListener("resize", function () { try { placeHud(); } catch (err) {} });
    if (window.ResizeObserver) {
      var bar = world.querySelector(".world-bar");
      if (bar) new ResizeObserver(function () { try { placeHud(); } catch (err) {} }).observe(bar);
    }
    sync();
  }
})();
