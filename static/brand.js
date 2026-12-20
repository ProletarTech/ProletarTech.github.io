/* ProletarTech — interaksi situs. Seluruh gerak dimatikan saat pengguna meminta
   prefers-reduced-motion. Teks hasil indeks pencarian selalu lolos escapeHtml sebelum
   masuk DOM, jadi tak ada markup yang dibangun dari data mentah. */
(function () {
  "use strict";

  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function escapeHtml(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  /* ---------------------------------------------------- menu samping */
  var body = document.body;
  var menuBtn = document.querySelector(".menu-btn");
  var side = document.querySelector(".sidebar");

  /* --------------------------------------------------------- tema terang/gelap
     Pilihan disimpan di localStorage; skrip penyala di <head> sudah menentukan
     data-theme sebelum CSS sempat melukis, jadi blok ini hanya menyinkronkan tombol. */
  (function () {
    var html = document.documentElement;
    var btn = document.querySelector(".theme-btn");
    if (!btn) return;
    var meta = document.getElementById("theme-color-meta");
    var ink = { dark: "#0C1017", light: "#F4F1EA" };
    var sync = function () {
      var now = html.getAttribute("data-theme") === "light" ? "light" : "dark";
      btn.setAttribute("aria-pressed", now === "light" ? "true" : "false");
      if (meta) meta.setAttribute("content", ink[now]);
    };
    btn.addEventListener("click", function () {
      var next = html.getAttribute("data-theme") === "light" ? "dark" : "light";
      html.setAttribute("data-theme", next);
      try { localStorage.setItem("pt-theme", next); } catch (err) {}
      sync();
    });
    sync();
  })();

  /* --------------------------------------------- pintasan "/" untuk mencari */
  (function () {
    document.addEventListener("keydown", function (e) {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      var t = e.target, tag = t && t.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (t && t.isContentEditable)) return;
      var box = document.getElementById("q") || document.querySelector('input[type="search"]');
      if (!box) return;
      e.preventDefault();
      box.focus();
      if (box.select) box.select();
    });
  })();

  function setNav(open) {
    body.classList.toggle("nav-open", open);
    if (menuBtn) menuBtn.setAttribute("aria-expanded", open ? "true" : "false");
  }

  if (menuBtn) {
    menuBtn.addEventListener("click", function () { setNav(!body.classList.contains("nav-open")); });
  }
  var closeBtn = document.querySelector(".side-close");
  if (closeBtn) closeBtn.addEventListener("click", function () { setNav(false); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") setNav(false); });
  document.addEventListener("click", function (e) {
    if (!body.classList.contains("nav-open")) return;
    if (side && (side.contains(e.target) || (menuBtn && menuBtn.contains(e.target)))) return;
    setNav(false);
  });
  if (side) side.addEventListener("click", function (e) {
    if (e.target.tagName === "A") setNav(false);
  });

  /* ------------------------------------------------------- salin kode */
  document.querySelectorAll(".code-block").forEach(function (block) {
    var btn = block.querySelector(".code-copy");
    var code = block.querySelector("code");
    if (!btn || !code) return;
    btn.addEventListener("click", function () {
      var restore = function (ok) {
        btn.textContent = ok ? "tersalin" : "gagal";
        btn.classList.add("done");
        setTimeout(function () { btn.textContent = "salin"; btn.classList.remove("done"); }, 1700);
      };
      var text = code.textContent;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { restore(true); }, function () { restore(false); });
        return;
      }
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (err) { ok = false; }
      document.body.removeChild(ta);
      restore(ok);
    });
  });

  /* -------------------------------------------- sorot bagian aktif TOC */
  (function () {
    var links = Array.prototype.slice.call(document.querySelectorAll(".toc a"));
    if (!links.length || !("IntersectionObserver" in window)) return;
    var byId = {};
    links.forEach(function (a) {
      var id = (a.getAttribute("href") || "").slice(1);
      if (id) byId[id] = a.parentElement;
    });
    var targets = Object.keys(byId)
      .map(function (id) { return document.getElementById(id); })
      .filter(Boolean);
    if (!targets.length) return;
    var io = new IntersectionObserver(function (rows) {
      // callback hanya perlu dipanggil ulang; baris mana yang berubah tidak dipakai.
      var best = null, bestDist = Infinity;
      targets.forEach(function (t) {
        var d = 120 - t.getBoundingClientRect().top;
        if (d > 0 && d < bestDist) { bestDist = d; best = t.id; }
      });
      links.forEach(function (a) { a.parentElement.classList.remove("on"); });
      if (best && byId[best]) byId[best].classList.add("on");
    }, { rootMargin: "-90px 0px -60% 0px", threshold: [0, 0.2, 0.5, 0.8, 1] });
    targets.forEach(function (t) { io.observe(t); });
  })();

  /* -------------------------------------------------- reveal saat scroll */
  if (!reduce && "IntersectionObserver" in window) {
    var sel = ".prose h2, .cards .card, .pillar, .stat, .flow-step, .status-list li, .callout";
    var pending = Array.prototype.slice.call(document.querySelectorAll(sel));
    pending.forEach(function (el) { el.classList.add("reveal"); });
    var io = new IntersectionObserver(function (rows) {
      rows.forEach(function (r) {
        if (!r.isIntersecting) return;
        var el = r.target;
        io.unobserve(el);
        var delay = Math.min(Number(el.dataset.stagger || 0) * 45, 260);
        setTimeout(function () { el.classList.add("in"); }, delay);
      });
    }, { rootMargin: "0px 0px -6% 0px", threshold: 0.06 });
    document.querySelectorAll(".cards, .pillars, .stats, .flow, .status-list").forEach(function (group) {
      Array.prototype.forEach.call(group.children, function (child, i) { child.dataset.stagger = i; });
    });
    pending.forEach(function (el) { io.observe(el); });
  }

  /* ---------------------------------------------------------- pencarian */
  (function () {
    var box = document.getElementById("q");
    var out = document.getElementById("results");
    if (!box || !out) return;
    var meta = document.getElementById("search-meta");
    var INDEX = null;

    var termsOf = function (raw) {
      return raw.toLowerCase().split(/\s+/).filter(function (t) { return t.length > 1; });
    };

    var highlight = function (text, terms) {
      var safe = escapeHtml(text);
      if (!terms.length) return safe;
      var re = new RegExp("(" + terms.map(function (t) {
        return t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      }).join("|") + ")", "gi");
      return safe.replace(re, "<mark>$1</mark>");
    };

    /* Indeks menyimpan judul bagian sebagai { t, i } supaya hasil pencarian bisa melompat
       ke bagian yang cocok, bukan hanya ke atas halaman. Versi lama berupa string polos. */
    var headsOf = function (page) {
      return (page.h || []).map(function (x) { return typeof x === "string" ? x : (x && x.t) || ""; });
    };

    var score = function (page, terms) {
      var title = (page.t || "").toLowerCase();
      var body = (page.x || "").toLowerCase();
      var hay = (title + " " + (page.d || "") + " " + headsOf(page).join(" ") + " " + body).toLowerCase();
      var total = 0;
      for (var i = 0; i < terms.length; i++) {
        var t = terms[i], at = hay.indexOf(t);
        if (at < 0) return 0;
        total += 8 - Math.min(6, at / 40);
        if (title.indexOf(t) === 0) total += 16;
        else if (title.indexOf(t) > 0) total += 9;
        if (headsOf(page).join(" ").toLowerCase().indexOf(t) >= 0) total += 3;
        else if (body.indexOf(t) >= 0) total += 2;
      }
      return total;
    };

    var snippet = function (page, terms) {
      var body = page.x || "";
      var low = body.toLowerCase();
      var at = -1;
      for (var i = 0; i < terms.length && at < 0; i++) at = low.indexOf(terms[i]);
      if (at < 0) return "";
      var a = Math.max(0, at - 70), b = Math.min(body.length, at + 140);
      return (a > 0 ? "…" : "") + body.slice(a, b).trim() + (b < body.length ? "…" : "");
    };

    var SUGGEST = ["wake pulse", "checksum", "0x7A", "live data", "KWP2000", "fixture"];

    var chips = function () {
      var p = document.createElement("p");
      p.className = "suggest";
      p.append("Coba: ");
      SUGGEST.forEach(function (term, i) {
        if (i) p.append(" · ");
        var b = document.createElement("button");
        b.type = "button";
        b.textContent = term;
        b.addEventListener("click", function () { box.value = term; box.focus(); run(); });
        p.append(b);
      });
      return p;
    };

    var paint = function (rows, terms, term) {
      if (!rows.length) {
        var p = document.createElement("p");
        p.className = "search-meta";
        p.textContent = 'Tidak ada halaman yang cocok dengan "' + term + '".';
        out.replaceChildren(p, chips());
        return;
      }
      // Chip bagian dipasang di luar tautan hasil: tautan di dalam tautan bukan HTML yang sah.
      out.replaceChildren.apply(out, rows.map(function (r) {
        var a = document.createElement("a");
        a.className = "result";
        a.href = r.u;
        var sec = document.createElement("span");
        sec.className = "sec";
        sec.textContent = r.s || "";
        var h3 = document.createElement("h3");
        h3.innerHTML = highlight(r.t, terms);
        var d = document.createElement("p");
        d.innerHTML = highlight(snippet(r, terms) || r.d || "", terms);
        a.replaceChildren(sec, h3, d);
        var hit = document.createElement("p");
        hit.className = "hitlist";
        var heads = (r.h || []).slice(0, 6);
        if (!heads.length) return a;
        hit.append("Bagian yang cocok: ");
        heads.forEach(function (x, i) {
          if (i) hit.append(" · ");
          var label = typeof x === "string" ? x : (x.t || "");
          if (!x.i) { hit.append(label); return; }
          var link = document.createElement("a");
          link.href = escapeHtml(r.u) + "#" + escapeHtml(x.i);
          link.innerHTML = highlight(label, terms);
          hit.append(link);
        });
        var wrap = document.createElement("div");
        wrap.className = "hit";
        wrap.replaceChildren(a, hit);
        return wrap;
      }));
    };

    var run = function () {
      var term = box.value.trim();
      var terms = termsOf(term);
      if (!INDEX) return;
      if (!terms.length) {
        if (meta) meta.textContent = "Indeks memuat " + INDEX.length + " halaman.";
        var lead = document.createElement("p");
        lead.className = "search-meta";
        lead.textContent = "Ketik untuk mencari di judul dokumen, judul bagian, dan isi.";
        out.replaceChildren(lead, chips());
        return;
      }
      var rows = INDEX.map(function (p) { return { p: p, s: score(p, terms) }; })
        .filter(function (x) { return x.s > 0; })
        .sort(function (a, b) { return b.s - a.s; })
        .slice(0, 30).map(function (x) { return x.p; });
      if (meta) meta.textContent = rows.length + " halaman cocok untuk \"" + term + "\".";
      paint(rows, terms, term);
      var u = new URL(location.href);
      u.searchParams.set("q", term);
      history.replaceState(null, "", u);
    };

    if (meta) meta.textContent = "Memuat indeks…";
    fetch("/search.json").then(function (r) {
      if (!r.ok) throw new Error("indeks tidak tersedia");
      return r.json();
    }).then(function (j) {
      INDEX = j;
      if (!box.value) {
        var q = new URLSearchParams(location.search).get("q");
        if (q) box.value = q;
      }
      run();
      box.addEventListener("input", run);
    }).catch(function () {
      if (meta) meta.textContent = "Indeks pencarian gagal dimuat.";
    });
  })();

  /* ------------------------------------ panel simulasi pada halaman muka */
  (function () {
    var outs = Array.prototype.slice.call(document.querySelectorAll("[data-sim]"));
    if (!outs.length) return;
    // Tanpa gerak tidak ada deret yang digambar, jadi ruang sparkline dihapus supaya
    // panel tidak menyisakan strip kosong.
    if (reduce) document.querySelectorAll(".spark").forEach(function (s) { s.remove(); });

    var spec = {
      rpm: { min: 820, max: 9400, fmt: function (v) { return Math.round(v).toLocaleString("id-ID"); } },
      speed: { min: 0, max: 118, fmt: function (v) { return v.toFixed(1); } },
      tp: { min: 76, max: 104, fmt: function (v) { return v.toFixed(1); } },
      inj: { min: 1.2, max: 13.8, fmt: function (v) { return v.toFixed(2); } },
      spark: { min: 4, max: 28, fmt: function (v) { return v.toFixed(1); } }
    };

    var series = {};
    var phase = 0;

    var sample = function () {
      var load = 0.5 + 0.44 * Math.sin(phase) * Math.sin(phase * 0.37 + 1.1);
      var rpm = 850 + Math.pow(Math.max(0.02, load), 1.55) * 8200 + Math.sin(phase * 3.4) * 130;
      return {
        rpm: rpm,
        speed: Math.max(0, (rpm - 820) / 74) * (0.9 + 0.08 * Math.sin(phase * 0.8)),
        tp: 84 + 13 * Math.max(0, Math.sin(phase * 0.29)) + Math.sin(phase * 2.1) * 0.8,
        inj: 1.4 + Math.pow(Math.max(0.02, load), 1.35) * 11.4 + Math.sin(phase * 4.1) * 0.16,
        spark: 6 + 20 * Math.max(0, Math.sin(phase * 1.3 + 0.4)) * (1 - load * 0.55)
      };
    };

    var paintOnce = function () {
      var vals = sample();
      outs.forEach(function (el) {
        var key = el.getAttribute("data-sim");
        var s = spec[key];
        if (!s) return;
        var v = Math.min(s.max, Math.max(s.min, vals[key]));
        el.textContent = s.fmt(v);
        if (reduce) return;
        if (!series[key]) series[key] = { data: [], line: el.parentElement.querySelector(".spark polyline") };
        var ser = series[key];
        ser.data.push(v);
        if (ser.data.length > 48) ser.data.shift();
        if (!ser.line) return;
        var lo = s.min, hi = s.max, n = ser.data.length;
        ser.line.setAttribute("points", ser.data.map(function (y, i) {
          var x = (i / Math.max(1, n - 1)) * 100;
          var yy = 38 - ((Math.min(hi, Math.max(lo, y)) - lo) / (hi - lo)) * 34;
          return x.toFixed(1) + "," + yy.toFixed(1);
        }).join(" "));
      });
    };

    paintOnce();
    if (reduce) return;
    var timer = setInterval(function () {
      if (document.hidden) return;
      phase += 0.06;
      paintOnce();
    }, 240);
    outs.forEach(function (el) { el.classList.add("ticking"); });
    window.addEventListener("pagehide", function () { clearInterval(timer); });
  })();

  /* --------------------------------------- tandai tautan ke luar situs */
  document.querySelectorAll(".prose a[href^='http']").forEach(function (a) {
    if (a.hostname === location.hostname) return;
    a.setAttribute("rel", "noopener");
    a.classList.add("ext");
  });
})();
