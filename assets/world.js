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

  function isLane(h) {
    var q = new URLSearchParams(location.search);
    return h === "square" || h === "village" || h === "lane" || (!h && q.has("at"));
  }
  function isJournal(h) { return h === "journal" || h === "build-journal"; }
  function isCottage(h) {
    return h === "cottage-4" || h === "story-loom" || h === "storyloom" || h === "story-loom-legacy" || h === "claim-cottage" || !!PIECE_HASH[h];
  }

  function show(mode) {
    var root = document.documentElement;
    ["directory", "cottage", "journal", "lane"].forEach(function (name) {
      root.classList.toggle("show-" + name, name === mode);
    });
    var canvas = $("c");
    if (canvas) canvas.setAttribute("aria-hidden", mode === "lane" ? "false" : "true");
    if (mode === "lane" && window.__bw && window.__bw.resume) window.__bw.resume();
    if (mode !== "lane") {
      var sheet = mode === "directory" ? $("directory") : mode === "cottage" ? $("cottage") : $("journal");
      if (sheet) sheet.scrollTop = 0;
    }
  }

  function markNav(key) {
    document.querySelectorAll("[data-nav]").forEach(function (a) {
      if (a.getAttribute("data-nav") === key) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
  }

  function bootLane() {
    if (bootPromise) return bootPromise;
    function fileUrl(part) {
      return URL.createObjectURL(new Blob([part], { type: "text/javascript" }));
    }
    bootPromise = Promise.all([
      fetch("assets/three.core.min.js").then(function (r) { if (!r.ok) throw new Error("lane core"); return r.arrayBuffer(); }),
      fetch("assets/three.module.js").then(function (r) { if (!r.ok) throw new Error("lane module"); return r.text(); }),
      fetch("assets/lane.js").then(function (r) { if (!r.ok) throw new Error("lane app"); return r.text(); })
    ]).then(function (parts) {
      var core = fileUrl(parts[0]);
      var mod = fileUrl(parts[1].split("./three.core.min.js").join(core));
      var app = fileUrl(parts[2].split("__THREE__").join(mod));
      return import(app);
    }).catch(function (e) {
      var hint = $("hint");
      if (hint) {
        hint.classList.remove("gone");
        hint.innerHTML = "This browser could not start the 3D lane.<br><small>" + String(e && e.message || e) + "</small>";
      }
    });
    return bootPromise;
  }

  function afterLane() {
    bootLane().then(function () {
      if (window.__bw && window.__bw.resume) window.__bw.resume();
      var tries = 0;
      (function step() {
        if (pendingStop == null) return;
        if (window.__bw && typeof window.__bw.goTo === "function") {
          var stop = pendingStop;
          pendingStop = null;
          window.__bw.goTo(stop);
          return;
        }
        if (++tries < 80) setTimeout(step, 50);
      })();
    });
  }

  function apply() {
    var q = ($("q").value || "").trim().toLowerCase();
    var online = $("onlineToggle").getAttribute("aria-pressed") === "true";
    var n = 0;
    var places = {};
    document.querySelectorAll("[data-cottage]").forEach(function (card) {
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

  function openLane(stop) {
    pendingStop = stop;
    if ((location.hash || "").replace(/^#/, "") === "square") route();
    else location.hash = "square";
  }

  function route() {
    var h = (location.hash || "").replace(/^#/, "").toLowerCase();
    if (isLane(h)) {
      show("lane");
      markNav("square");
      afterLane();
      return;
    }
    if (isJournal(h)) {
      show("journal");
      markNav("journal");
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

  document.addEventListener("click", function (e) {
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
      if (mode === "map") openLane(null);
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
      if (id === "storyloom") { location.hash = "cottage-4"; return; }
      if (id === "hummel") {
        $("hummelNote").hidden = false;
        $("hummelNote").scrollIntoView({ block: "center" });
        return;
      }
      if (STOPS[id] != null) openLane(STOPS[id]);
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

  countVillage();
  window.addEventListener("hashchange", route);
  route();
})();
