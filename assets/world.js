(function () {
  "use strict";
  var SPEC_HASH = {
    directory: "all",
    all: "all",
    storybooks: "storybooks",
    ceramics: "ceramics",
    woodworking: "woodworking",
    textiles: "textiles",
    collectibles: "collectibles",
    jewelry: "jewelry",
    food: "food",
    "artisan-food": "food"
  };
  var PIECE_HASH = {
    "ollie-and-andy": "ollie",
    "year-you-arrived": "year",
    "grandmothers-table": "table",
    "grandmother-s-table": "table"
  };
  var PIECES = {
    ollie: {
      title: "The Adventures of Ollie and Andy",
      hash: "ollie-and-andy",
      shelf: "1",
      img: "assets/story-ollie-and-andy.webp",
      alt: "Illustrated storybook of a child through the seasons, a sample of The Adventures of Ollie and Andy",
      reply: "The Adventures of Ollie and Andy is Book 1, The Cone Brothers Mowing Adventure. Two brothers, one red mower and one green mower, and the small lessons of working side by side. It sits on the shelf as a sample of the illustrated stories Story Loom Legacy makes for a family."
    },
    year: {
      title: "The Year You Arrived",
      hash: "year-you-arrived",
      shelf: "2",
      img: "assets/story-year-you-arrived.webp",
      alt: "Open heirloom storybook with a watercolor of a sleeping newborn, a sample page from The Year You Arrived",
      reply: "The Year You Arrived is a keepsake chapter about the year a child was born, told through the family's own memories, places, and small everyday moments. Jeff writes it the way the family tells it, in ordinary words kept carefully."
    },
    table: {
      title: "Grandmother's Table",
      hash: "grandmothers-table",
      shelf: "3",
      img: "assets/story-grandmothers-table.webp",
      alt: "Open storybook with a watercolor of a wooden table, blue bowl, and loaf, a sample page from Grandmother's Table",
      reply: "Grandmother's Table is a chapter built around the recipes, sayings, and Sunday gatherings at her table, so those stories stay with the family. I have pulled it forward on the shelf for you."
    }
  };
  var ORDER = ["ollie", "year", "table"];
  var STOPS = { gate: 0, potter: 1, blacksmith: 2, weaver: 3, storyloom: 4 };
  var spec = "all";
  var founding = false;
  var currentPiece = "table";
  var pendingStop = null;
  var bootPromise = null;
  var claimSeeded = false;

  function $(id) { return document.getElementById(id); }

  var DEST_ORDER = ["square", "potter", "blacksmith", "weaver", "storyloom"];
  var WALK_ANCHOR = { square: 50, potter: 30, blacksmith: 72, weaver: 38, storyloom: 64 };
  var walkX = 50;
  var keepWalkX = false;
  function isLane(h) {
    var q = new URLSearchParams(location.search);
    return h === "square" || h === "village" || h === "lane" || h === "potter" || h === "blacksmith" || h === "weaver" || h === "storyloom" || h === "story-loom" || (!h && q.has("at"));
  }
  function isJournal(h) { return h === "journal" || h === "build-journal"; }
  function isVillagers(h) {
    return h === "villagers" || h === "meet-the-villagers" || h.indexOf("villager-") === 0;
  }
  function isCottage(h) {
    return h === "cottage-4" || h === "story-loom-legacy" || h === "claim-cottage" || !!PIECE_HASH[h];
  }

  function show(mode) {
    var root = document.documentElement;
    ["directory", "cottage", "journal", "lane", "villagers"].forEach(function (name) {
      root.classList.toggle("show-" + name, name === mode);
    });
    if (mode === "lane") startAtmo();
    else stopAtmo();
    if (mode !== "lane") {
      var sheet = mode === "directory" ? $("directory") : mode === "cottage" ? $("cottage") : mode === "villagers" ? $("villagers") : $("journal");
      if (sheet) sheet.scrollTop = 0;
    }
  }

  function markNav(key) {
    document.querySelectorAll("[data-nav]").forEach(function (a) {
      if (a.getAttribute("data-nav") === key) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
  }

  function placeFrom(h) {
    var q = new URLSearchParams(location.search);
    if (!h && q.has("at")) {
      var at = (q.get("at") || "").toLowerCase();
      if (at === "story-loom" || at === "storyloom") return "storyloom";
      if (DEST_ORDER.indexOf(at) !== -1) return at;
    }
    if (h === "story-loom") return "storyloom";
    if (h === "square" || h === "village" || h === "lane" || !h) return "square";
    if (DEST_ORDER.indexOf(h) !== -1) return h;
    return "square";
  }
  function ensureArt(place) {
    var img = document.querySelector('.stage-img[data-cottage="' + place + '"]');
    if (img && img.getAttribute("data-src") && !img.getAttribute("src")) img.src = img.getAttribute("data-src");
  }
  function placeY(place) {
    if (place === "blacksmith") return 68;
    if (place === "potter" || place === "weaver") return 70;
    if (place === "storyloom") return 72;
    return 74;
  }
  function publishWalk(place) {
    var world = $("world");
    if (!world) return;
    var p = place || world.getAttribute("data-place") || "square";
    world.setAttribute("data-walk-x", String(walkX));
    world.setAttribute("data-walk-y", String(placeY(p)));
  }
  function stepWalk(dir) {
    if (!document.documentElement.classList.contains("show-lane")) return;
    var world = $("world");
    var cur = (world && world.getAttribute("data-place")) || "square";
    var i = DEST_ORDER.indexOf(cur);
    if (i < 0) i = 0;
    if ((dir < 0 && walkX <= 18) || (dir > 0 && walkX >= 82)) {
      var next = DEST_ORDER[(i + (dir < 0 ? -1 : 1) + DEST_ORDER.length) % DEST_ORDER.length];
      walkX = dir < 0 ? 78 : 22;
      keepWalkX = true;
      if ((location.hash || "").replace(/^#/, "").toLowerCase() === next) {
        keepWalkX = false;
        publishWalk(cur);
      } else location.hash = next;
      return;
    }
    walkX += dir < 0 ? -8 : 8;
    if (walkX < 14) walkX = 14;
    if (walkX > 86) walkX = 86;
    publishWalk(cur);
  }
  function walkToClientX(clientX) {
    var stage = $("stage");
    if (!stage) return;
    var rect = stage.getBoundingClientRect();
    if (!rect.width) return;
    var x = Math.round((clientX - rect.left) / rect.width * 100);
    if (x < 14) x = 14;
    if (x > 86) x = 86;
    walkX = x;
    publishWalk();
  }
  function setPlace(place) {
    var world = $("world");
    if (!world) return;
    ensureArt(place);
    world.setAttribute("data-place", place);
    document.querySelectorAll("[data-dest]").forEach(function (b) {
      b.classList.toggle("on", b.getAttribute("data-dest") === place);
    });
    var loom = $("loomFloat");
    if (loom) loom.hidden = place !== "storyloom";
    if (!keepWalkX) walkX = WALK_ANCHOR[place] || 50;
    keepWalkX = false;
    publishWalk(place);
  }
  var atmoFrame = 0;
  function stopAtmo() { if (atmoFrame) cancelAnimationFrame(atmoFrame); atmoFrame = 0; }
  function startAtmo() {
    stopAtmo();
    var canvas = $("atmo");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    var motes = [];
    for (var i = 0; i < 42; i++) motes.push({ x: Math.random(), y: Math.random(), s: 0.6 + Math.random() * 1.6, v: 0.00012 + Math.random() * 0.00035, p: Math.random() * 6 });
    function frame(t) {
      if (!document.documentElement.classList.contains("show-lane")) { atmoFrame = 0; return; }
      var w = canvas.clientWidth, h = canvas.clientHeight;
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      ctx.clearRect(0, 0, w, h);
      var mood = document.documentElement.getAttribute("data-mood") || "midday";
      var night = mood === "twilight" || mood === "night";
      motes.forEach(function (m) {
        m.y -= m.v * (night ? 0.45 : 1);
        m.x += Math.sin(t / 900 + m.p) * 0.00035;
        if (m.y < -0.02) m.y = 1.02;
        ctx.beginPath();
        ctx.fillStyle = night ? "rgba(255, 214, 140, 0.9)" : "rgba(255, 248, 220, 0.55)";
        ctx.arc(m.x * w, m.y * h, m.s * (night ? 1.3 : 1), 0, 6.28);
        ctx.fill();
      });
      if (mood === "midday") {
        ctx.strokeStyle = "rgba(255,255,255,0.16)";
        ctx.lineWidth = 1.5;
        for (var k = 0; k < 5; k++) {
          var y = h * (0.58 + k * 0.035) + Math.sin(t / 650 + k) * 2.5;
          ctx.beginPath(); ctx.moveTo(w * 0.38, y); ctx.lineTo(w * 0.6, y); ctx.stroke();
        }
      }
      atmoFrame = requestAnimationFrame(frame);
    }
    atmoFrame = requestAnimationFrame(frame);
  }
  function localHour() { var d = new Date(); return d.getHours() + d.getMinutes() / 60; }
  function moodFor(mode) {
    var h = localHour();
    if (mode && mode !== "auto") return mode;
    if (h >= 5.5 && h < 10.5) return "morning";
    if (h >= 10.5 && h < 17) return "midday";
    if (h >= 17 && h < 20.5) return "twilight";
    return "night";
  }
  function applyTod(mode) {
    mode = mode || "auto";
    var mood = moodFor(mode);
    var names = { morning: "Morning", midday: "Midday", twilight: "Twilight", night: "Night" };
    document.documentElement.setAttribute("data-mood", mood);
    document.documentElement.setAttribute("data-tod", mode);
    paintGreeting();
    document.querySelectorAll(".tod-label").forEach(function (el) {
      el.textContent = mode === "auto" ? "Auto (Local Time) · " + names[mood] : names[mood];
    });
    document.querySelectorAll("button[data-tod]").forEach(function (b) {
      b.classList.toggle("on", b.getAttribute("data-tod") === mode);
    });
    try { sessionStorage.setItem("bw-tod", mode); } catch (err) {}
  }

  function apply() {
    var q = ($("q").value || "").trim().toLowerCase();
    var online = $("onlineToggle").getAttribute("aria-pressed") === "true";
    var n = 0;
    var places = {};
    document.querySelectorAll(".cottage-card[data-cottage]").forEach(function (card) {
      var specOk = spec !== "jewelry" && spec !== "food" && (spec === "all" || card.getAttribute("data-specialty") === spec);
      var foundOk = !founding || card.getAttribute("data-founding") === "1";
      var onOk = !online || card.getAttribute("data-online") === "1";
      var textOk = !q || (card.getAttribute("data-search") || "").indexOf(q) !== -1;
      var show = specOk && foundOk && onOk && textOk;
      card.hidden = !show;
      if (show) {
        n += 1;
        places[card.getAttribute("data-specialty")] = true;
      }
    });
    document.querySelectorAll("[data-section]").forEach(function (sec) {
      var cottages = sec.querySelectorAll("[data-cottage]");
      if (!cottages.length) return;
      var any = false;
      cottages.forEach(function (c) { if (!c.hidden) any = true; });
      sec.hidden = !any;
    });
    var soon = $("coming-soon");
    var soonOn = (spec === "all" || spec === "jewelry" || spec === "food") && !founding;
    soon.hidden = !soonOn;
    soon.classList.toggle("focus", spec === "jewelry" || spec === "food");
    $("empty").hidden = n !== 0 || spec === "jewelry" || spec === "food";
    var placeCount = Object.keys(places).length;
    var line;
    if (spec === "jewelry") line = "Jewelry & Metalwork opens when its first maker joins.";
    else if (spec === "food") line = "Artisan Food & Pantry opens when its first maker joins.";
    else if (n === 0) line = "No cottages match that search.";
    else line = "Showing " + n + (n === 1 ? " cottage in " : " cottages in ") + placeCount + (placeCount === 1 ? " neighborhood" : " neighborhoods");
    $("countLine").textContent = line;
    document.querySelectorAll(".pill").forEach(function (p) {
      p.classList.toggle("on", p.getAttribute("data-spec") === spec);
    });
    $("foundingToggle").setAttribute("aria-pressed", founding ? "true" : "false");
    $("foundingToggle").classList.toggle("on", founding);
  }

  function setSpec(next, isFounding) {
    spec = next;
    founding = !!isFounding;
    apply();
  }

  function sortCards(mode) {
    document.querySelectorAll("[data-grid]").forEach(function (grid) {
      var cards = Array.prototype.slice.call(grid.querySelectorAll(":scope > [data-cottage]"));
      var rest = Array.prototype.slice.call(grid.children).filter(function (el) {
        return !el.hasAttribute("data-cottage");
      });
      var key = mode === "name" ? "data-name" : mode === "specialty" ? "data-specialty" : "data-order";
      cards.sort(function (a, b) {
        return (a.getAttribute(key) || "").localeCompare(b.getAttribute(key) || "");
      });
      cards.concat(rest).forEach(function (el) { grid.appendChild(el); });
    });
  }

  function countVillage() {
    var artisans = 0;
    var keepers = 0;
    document.querySelectorAll("[data-cottage]").forEach(function (card) {
      if (card.getAttribute("data-artisan") === "1") artisans += 1;
      if (card.getAttribute("data-keeper") === "1") keepers += 1;
    });
    document.querySelectorAll(".live-artisans").forEach(function (el) { el.textContent = artisans + " Artisans Live"; });
    document.querySelectorAll(".live-keepers").forEach(function (el) { el.textContent = keepers + " AI Shopkeepers On Duty"; });
  }

  function highlightPiece(key) {
    var piece = PIECES[key] || PIECES.table;
    currentPiece = PIECES[key] ? key : "table";
    document.querySelectorAll(".shelf").forEach(function (el) {
      el.classList.toggle("on", el.getAttribute("data-piece") === currentPiece);
    });
    var share = $("shareUrl");
    if (share) {
      share.value = "bramblewycke.com/#" + piece.hash;
      share.dataset.url = location.origin + location.pathname + location.search + "#" + piece.hash;
    }
    var img = $("miniImg");
    if (img) { img.src = piece.img; img.alt = piece.alt; }
    if ($("miniTitle")) $("miniTitle").textContent = piece.title;
    if ($("miniMeta")) $("miniMeta").textContent = "#" + piece.hash + " · Shelf " + piece.shelf;
  }

  function addMsg(role, text) {
    var log = $("cLog");
    if (!log) return;
    var wrap = document.createElement("div");
    wrap.className = "msg " + role;
    var label = document.createElement("p");
    label.className = "who-label";
    label.textContent = role === "visitor" ? "Visitor" : "Shopkeeper";
    var body = document.createElement("p");
    body.className = "bubble";
    body.textContent = text;
    wrap.appendChild(label);
    wrap.appendChild(body);
    log.appendChild(wrap);
    log.scrollTop = log.scrollHeight;
  }

  function seedClaim() {
    if (claimSeeded) return;
    claimSeeded = true;
    addMsg("visitor", "I would like to ask about a founding cottage in the Story Quarter.");
    addMsg("keeper", "Jeff is Founding Villager #1. A white-glove interview is how the next storyteller, illustrator, or family historian is set up, with a permanent founding badge and a shopkeeper of their own. I can connect you with him directly. Nothing is checked out inside the cottage.");
  }

  function replyTo(text) {
    var t = text.toLowerCase();
    if (/ollie|andy|cone|mowing|adventure/.test(t)) return { key: "ollie" };
    if (/grandmother|recipe|sunday|table/.test(t)) return { key: "table" };
    if (/arrived|newborn|birth|first year|baby/.test(t)) return { key: "year" };
    if (/interview|how does/.test(t)) {
      return { text: "Jeff sits with the family for a gentle interview. He asks for the names, the recipes, the Sunday sayings, and the days you do not want a child to have to guess at later. Then he writes the chapter and leaves room to add more as the child grows. Nothing is ordered inside the cottage. When you are ready, his link goes straight to him, with 0% commission." };
    }
    if (/jeff|order|price|quote|connect|buy/.test(t)) {
      return { text: "There is no checkout inside the cottage. Use Connect Directly with Jeff and you go straight to his own link at Story Loom Legacy, with 0% commission. Or leave him a note and I will keep it here with the kettle." };
    }
    return { text: "I can show you the three sample pieces on the shelf: The Adventures of Ollie and Andy, The Year You Arrived, and Grandmother's Table. Or I can connect you with Jeff directly." };
  }

  function openSquare() {
    if ((location.hash || "").replace(/^#/, "") === "square") route();
    else location.hash = "square";
  }

  function route() {
    var h = (location.hash || "").replace(/^#/, "").toLowerCase();
    if (isLane(h)) {
      show("lane");
      markNav("square");
      setPlace(placeFrom(h));
      return;
    }
    if (isJournal(h)) {
      show("journal");
      markNav("journal");
      return;
    }
    if (isVillagers(h)) {
      show("villagers");
      markNav("villagers");
      if (h.indexOf("villager-") === 0) {
        var person = document.getElementById(h);
        if (person) requestAnimationFrame(function () { person.scrollIntoView({ block: "start" }); });
      }
      return;
    }
    if (isCottage(h)) {
      show("cottage");
      markNav("directory");
      if (h === "claim-cottage") { highlightPiece("table"); seedClaim(); }
      else highlightPiece(PIECE_HASH[h] || "table");
      return;
    }
    show("directory");
    if (h === "founding") {
      markNav("founding");
      setSpec("all", true);
    } else {
      markNav("directory");
      setSpec(SPEC_HASH[h] || "all", false);
      var anchor = document.getElementById(h);
      if (anchor && h && h !== "directory") anchor.scrollIntoView({ block: "start" });
    }
  }

  var WELCOME = {
    morning: "Good morning, and welcome to Bramblewycke. The workshops are opening beside the stream. What can I help you find?",
    midday: "Welcome to Bramblewycke. Every cottage you see is kept by a real, vetted human maker. Where would you like to wander first?",
    twilight: "Good evening, the lanterns are lit across the square. Take your time strolling the cottages, or ask me anything about the village.",
    night: "Quiet evening in the village, though our cottage shopkeepers are still happy to show you around. What brings you by?"
  };
  function paintGreeting() {
    var mood = document.documentElement.getAttribute("data-mood") || "midday";
    var greet = $("welcomerGreet");
    if (greet) greet.textContent = WELCOME[mood] || WELCOME.midday;
    var when = $("welcomerWhen");
    var names = { morning: "Morning in the square", midday: "Midday in the square", twilight: "Twilight in the square", night: "Night in the square" };
    if (when) when.textContent = names[mood] || names.midday;
  }
  function openWelcomer() {
    var card = $("welcomer");
    if (!card) return;
    paintGreeting();
    card.hidden = false;
    $("welcomerOpen").setAttribute("aria-expanded", "true");
  }
  function closeWelcomer() {
    var card = $("welcomer");
    if (!card) return;
    card.hidden = true;
    if ($("welcomerOpen")) $("welcomerOpen").setAttribute("aria-expanded", "false");
  }
  function addWelcome(role, text, extra) {
    var log = $("welcomerLog");
    if (!log) return;
    var wrap = document.createElement("div");
    wrap.className = "wmsg " + role;
    var p = document.createElement("p");
    p.textContent = text;
    wrap.appendChild(p);
    if (extra) wrap.appendChild(extra);
    log.appendChild(wrap);
    log.scrollTop = log.scrollHeight;
  }
  function jumpButton(place, label) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "btn solid";
    b.setAttribute("data-dest", place);
    b.textContent = label;
    return b;
  }
  function welcomeAnswer(kind) {
    if (kind === "about") return { text: "Bramblewycke is a virtual village of real, vetted human artisans. You step into their workshops, meet the makers, and buy directly from them. There is no marketplace commission." };
    if (kind === "vetted") return { text: "Every maker is verified for real human craft. Before a cottage is granted, they submit a physical sample piece so we can check the quality and the authenticity of the work." };
    if (kind === "founding") {
      var link = document.createElement("a");
      link.className = "btn solid";
      link.href = "#claim-cottage";
      link.textContent = "See the Founding 100";
      return { text: "The Founding 100 receive a free lifetime membership at our established semi-premium cottage tier, with zero commissions.", extra: link };
    }
    if (kind === "live") return { text: "Cottage 4 is Story Loom Legacy, kept by Jeff, Founding Villager #1. The shopkeeper is on duty, and the shelf holds three sample pieces.", extra: jumpButton("storyloom", "Walk to Story Loom Legacy →") };
    return { text: "I can point you toward a cottage, or tell you how a maker joins the village." };
  }
  function replyFree(text) {
    var t = text.toLowerCase();
    if (/story loom|storybook|story book|jeff|ollie|grandmother|legacy book/.test(t)) return welcomeAnswer("live");
    if (/potter|pottery|ceramic|clay|jug/.test(t)) return { text: "The Potter keeps Cottage 1, with wheel-thrown work made slowly by hand.", extra: jumpButton("potter", "Walk to the Potter →") };
    if (/blacksmith|forge|anvil|iron|hearth/.test(t)) return { text: "The Blacksmith keeps Cottage 2. The forge is for pieces meant to hang by a hearth for a lifetime.", extra: jumpButton("blacksmith", "Walk to the Blacksmith →") };
    if (/weav|textile|fiber|cloth|shawl|loom walk/.test(t)) return { text: "The Weaver keeps Cottage 3. Thread by thread, in colors drawn from the garden.", extra: jumpButton("weaver", "Walk to the Weaver →") };
    if (/founding|lifetime membership|join the|semi-premium/.test(t)) return welcomeAnswer("founding");
    if (/commission|marketplace fee|zero commission|no commission/.test(t)) return { text: "You buy from the maker directly. Bramblewycke does not take a marketplace commission." };
    if (/ship|deliver|international|worldwide|overseas|abroad/.test(t)) return { text: "There is no checkout in the square. You buy from the maker, and that maker sends the piece. Makers may live in many places. The village is where you meet them." };
    if (/shopkeeper|\bai\b|keeper on duty/.test(t)) return { text: "A shopkeeper can mind the cottage door when the maker is at the bench, so you can still look and ask. The person you buy from is the human artisan." };
    if (/what is bramblewycke|what is this|about the village|vetted|vetting|sample piece/.test(t)) return /vet|sample/.test(t) ? welcomeAnswer("vetted") : welcomeAnswer("about");
    return { text: "I can walk you to the Potter, the Blacksmith, the Weaver, or Story Loom Legacy. Ask me which craft you are after, or how a maker joins the Founding 100." };
  }
  function askWelcome(label, kind) {
    addWelcome("you", label);
    var answer = kind ? welcomeAnswer(kind) : replyFree(label);
    addWelcome("them", answer.text, answer.extra || null);
  }
  if ($("welcomerOpen")) $("welcomerOpen").addEventListener("click", function () { openWelcomer(); });
  if ($("welcomerClose")) $("welcomerClose").addEventListener("click", function () { closeWelcomer(); });
  document.querySelectorAll("[data-welcome]").forEach(function (btn) {
    btn.addEventListener("click", function () { askWelcome(btn.textContent.trim(), btn.getAttribute("data-welcome")); });
  });
  if ($("welcomerForm")) $("welcomerForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var text = $("welcomerInput").value.trim();
    if (!text) return;
    $("welcomerInput").value = "";
    askWelcome(text, null);
  });

  document.addEventListener("click", function (e) {
    var tod = e.target.closest("button[data-tod]");
    if (tod) { applyTod(tod.getAttribute("data-tod")); return; }
    var dest = e.target.closest("[data-dest]");
    if (dest && !e.target.closest("a")) {
      if (dest.closest("#welcomer")) closeWelcomer();
      var place = dest.getAttribute("data-dest");
      var wanted = place === "square" ? "square" : place;
      if ((location.hash || "").replace(/^#/, "") === wanted) setPlace(place);
      else location.hash = wanted;
      return;
    }
    var pill = e.target.closest(".pill");
    if (pill && pill.hasAttribute("data-spec")) {
      var next = pill.getAttribute("data-spec");
      var wanted = next === "all" ? "directory" : next;
      if ((location.hash || "").replace(/^#/, "") === wanted) route();
      else location.hash = wanted;
      return;
    }
    var view = e.target.closest("[data-view]");
    if (view) {
      var mode = view.getAttribute("data-view");
      document.querySelectorAll("[data-view]").forEach(function (b) {
        b.classList.toggle("on", b === view);
      });
      if (mode === "map") openSquare();
      else if (mode === "districts") {
        if ((location.hash || "") !== "#storybooks") location.hash = "storybooks";
        else { setSpec("storybooks", false); var s = $("storybooks"); if (s) s.scrollIntoView({ block: "start" }); }
      } else if ((location.hash || "") !== "#directory") location.hash = "directory";
      else { setSpec("all", false); $("directory").scrollTop = 0; }
      return;
    }
    var visit = e.target.closest("[data-visit]");
    if (visit) {
      var id = visit.getAttribute("data-visit");
      if (id === "hummel") {
        $("hummelNote").hidden = false;
        $("hummelNote").scrollIntoView({ block: "center" });
        return;
      }
      if (DEST_ORDER.indexOf(id) !== -1) {
        location.hash = id === "square" ? "square" : id;
        return;
      }
      return;
    }
    var reveal = e.target.closest("[data-reveal]");
    if (reveal) {
      var el = $(reveal.getAttribute("data-reveal"));
      if (el) { el.hidden = false; el.scrollIntoView({ block: "center" }); }
      return;
    }
    var ask = e.target.closest("[data-ask]");
    if (ask) {
      var key = ask.getAttribute("data-ask");
      var piece = PIECES[key];
      if (!piece) return;
      highlightPiece(key);
      if ((location.hash || "").replace(/^#/, "") !== piece.hash) location.hash = piece.hash;
      addMsg("visitor", "Tell me about " + piece.title + ".");
      addMsg("keeper", piece.reply);
    }
  });

  $("foundingToggle").addEventListener("click", function () {
    location.hash = founding ? "directory" : "founding";
  });
  $("onlineToggle").addEventListener("click", function () {
    var on = $("onlineToggle").getAttribute("aria-pressed") === "true";
    $("onlineToggle").setAttribute("aria-pressed", on ? "false" : "true");
    apply();
  });
  $("q").addEventListener("input", apply);
  $("searchForm").addEventListener("submit", function (e) { e.preventDefault(); });
  $("sort").addEventListener("change", function () { sortCards($("sort").value); apply(); });

  document.querySelectorAll("[data-chip]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      if (btn.getAttribute("data-chip") === "another") {
        var i = ORDER.indexOf(currentPiece);
        var key = ORDER[(i + 1) % ORDER.length];
        var piece = PIECES[key];
        highlightPiece(key);
        if ((location.hash || "").replace(/^#/, "") !== piece.hash) location.hash = piece.hash;
        addMsg("visitor", "Show me another piece.");
        addMsg("keeper", piece.reply);
        return;
      }
      addMsg("visitor", "How does the interview work?");
      addMsg("keeper", replyTo("how does the interview work").text);
    });
  });

  $("cForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var text = $("cInput").value.trim();
    if (!text) return;
    $("cInput").value = "";
    addMsg("visitor", text);
    var answer = replyTo(text);
    if (answer.key) {
      highlightPiece(answer.key);
      addMsg("keeper", PIECES[answer.key].reply);
    } else addMsg("keeper", answer.text);
  });

  $("leaveNote").addEventListener("click", function () {
    $("noteForm").hidden = false;
    $("noteBody").focus();
  });
  $("noteForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var text = $("noteBody").value.trim();
    if (!text) return;
    try { sessionStorage.setItem("bw-note", text); } catch (err) {}
    $("noteThanks").hidden = false;
    addMsg("visitor", "A note for Jeff: " + text);
    addMsg("keeper", "I have your note here with me. Jeff reads every one. When you are ready, his link goes straight to him, and nothing is checked out inside the cottage.");
  });

  $("copyShare").addEventListener("click", function () {
    var url = $("shareUrl").dataset.url || $("shareUrl").value;
    var done = function () {
      $("copyShare").textContent = "Copied";
      setTimeout(function () { $("copyShare").textContent = "Share Piece Link"; }, 1600);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(done).catch(function () {
        $("shareUrl").focus();
        $("shareUrl").select();
      });
    } else {
      $("shareUrl").focus();
      $("shareUrl").select();
    }
  });

  try {
    var saved = sessionStorage.getItem("bw-note");
    if (saved) {
      $("noteForm").hidden = false;
      $("noteBody").value = saved;
      $("noteThanks").hidden = false;
    }
  } catch (err) {}

  var todMode = "auto";
  try { todMode = sessionStorage.getItem("bw-tod") || "auto"; } catch (err) {}
  applyTod(todMode);
  setInterval(function () {
    var mode = "auto";
    try { mode = sessionStorage.getItem("bw-tod") || "auto"; } catch (err) {}
    if (mode === "auto") applyTod("auto");
  }, 60000);
  var stage = $("stage");
  var shift = $("stageShift");
  if (stage && shift) {
    stage.addEventListener("pointermove", function (e) {
      var r = stage.getBoundingClientRect();
      var x = (e.clientX - r.left) / r.width - 0.5;
      var y = (e.clientY - r.top) / r.height - 0.5;
      shift.style.transform = "translate3d(" + (x * -18) + "px," + (y * -10) + "px,0) scale(1.045)";
    });
    var swipeX = 0, swipeY = 0, swipeT = 0, swipeBlocked = false;
    stage.addEventListener("pointerdown", function (e) {
      swipeBlocked = !!(e.target.closest && e.target.closest("button, a, input, textarea"));
      swipeX = e.clientX;
      swipeY = e.clientY;
      swipeT = Date.now();
    });
    stage.addEventListener("pointerup", function (e) {
      if (swipeBlocked || (e.target.closest && e.target.closest("button, a, input, textarea"))) return;
      var dx = e.clientX - swipeX;
      var dy = e.clientY - swipeY;
      var dt = Date.now() - swipeT;
      if (Math.abs(dx) > 72 && Math.abs(dy) < 90 && dt < 420) {
        var cur = ($("world") && $("world").getAttribute("data-place")) || "square";
        var i = DEST_ORDER.indexOf(cur);
        if (i < 0) i = 0;
        var dir = dx < 0 ? 1 : -1;
        var next = DEST_ORDER[(i + dir + DEST_ORDER.length) % DEST_ORDER.length];
        walkX = dir < 0 ? 78 : 22;
        keepWalkX = true;
        if ((location.hash || "").replace(/^#/, "").toLowerCase() === next) {
          keepWalkX = false;
          publishWalk(cur);
        } else location.hash = next;
        return;
      }
      if (Math.abs(dx) < 28 && Math.abs(dy) < 28) walkToClientX(e.clientX);
      else if (Math.abs(dx) >= Math.abs(dy)) walkToClientX(e.clientX);
    });
  }
  addEventListener("keydown", function (e) {
    if (e.key === "Escape" && $("welcomer") && !$("welcomer").hidden) { closeWelcomer(); return; }
    if (!document.documentElement.classList.contains("show-lane")) return;
    if (e.target && e.target.closest && e.target.closest("input, textarea")) return;
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    stepWalk(e.key === "ArrowRight" ? 1 : -1);
  });
  if ($("walkLeft")) $("walkLeft").addEventListener("click", function (e) {
    e.stopPropagation();
    stepWalk(-1);
  });
  if ($("walkRight")) $("walkRight").addEventListener("click", function (e) {
    e.stopPropagation();
    stepWalk(1);
  });
  countVillage();
  window.addEventListener("hashchange", route);
  route();
})();
