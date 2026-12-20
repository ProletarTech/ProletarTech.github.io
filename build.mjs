// Pembangkit situs statis ProletarTech. Tanpa dependensi paket luar supaya hasil build
// identik di GitHub Actions maupun di mesin lokal, dan tanpa langkah instalasi.
//
//   content/**/*.md   -> render Markdown -> layout -> _site/<bagian>/<slug>/index.html
//   static/**         -> disalin apa adanya ke akar situs

import { readFile, writeFile, mkdir, readdir, rm, stat } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(fileURLToPath(import.meta.url));
const OUT = join(ROOT, "_site");
const SITE = "https://proletartech.github.io";

/* ------------------------------------------------------------------ util */

const esc = (s) => String(s)
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const slugify = (s) => String(s).toLowerCase()
  .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "bagian";

async function walk(dir) {
  const out = [];
  for (const name of (await readdir(dir)).sort()) {
    const full = join(dir, name);
    if ((await stat(full)).isDirectory()) out.push(...await walk(full));
    else out.push(full);
  }
  return out;
}

const readText = (p) => readFile(p, "utf8").then((t) => t.replace(String.fromCharCode(0xFEFF), ""));

/* -------------------------------------------- penanda code span sementara */
// Isi `code span` disimpan di luar aliran agar pemisahan sel tabel dan pola tautan
// tidak ikut melihat garis vertikal atau kurung siku di dalam kode. Penanda memakai
// zona penggunaan pribadi Unicode supaya tidak mungkin bentrok dengan teks sungguhan.
const STASH = [];
const OPEN = "@@", CLOSE = "@@";

const stashCode = (text) => String(text).replace(/`+([^`]+?)`+/g, (_m, inner) => {
  STASH.push(inner);
  return OPEN + (STASH.length - 1) + CLOSE;
});

const unstashCode = (html) => String(html).replace(/@@([0-9]+)@@/g,
  (_m, i) => "<code>" + esc(STASH[Number(i)]) + "</code>");

/* ------------------------------------------------------------ markdown */

let TOC = [];

function inlineMd(text) {
  let s = esc(stashCode(text));
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+&quot;[^&]*&quot;)?\)/g,
    (_m, label, href) => `<a href="${href}">${label}</a>`);
  s = s.replace(/(^|[\s(])((?:https?:\/\/)[^\s<)]+[^\s<).,;:])/g,
    (_m, pre, url) => `${pre}<a href="${url}">${url}</a>`);
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/(^|[^*\w])\*([^*\n]+)\*(?!\w)/g, "$1<em>$2</em>");
  s = s.replace(/~~([^~]+)~~/g, "<del>$1</del>");
  return unstashCode(s);
}

const cells = (line) => {
  const guarded = stashCode(line.trim().replace(/^\|/, "").replace(/\|$/, ""));
  return guarded.split("|").map((c) => c.trim());
};

function renderTable(lines, start) {
  const head = cells(lines[start]);
  const align = cells(lines[start + 1]).map((d) =>
    /^:-+:$/.test(d) ? "center" : /^:-+$/.test(d) ? "left" : /-+:$/.test(d) ? "right" : "");
  const at = (i) => (align[i] ? ` style="text-align:${align[i]}"` : "");
  const cell = (t, tag, i) => `<${tag}${at(i)}>${inlineMd(t)}</${tag}>`;

  let r = start + 2;
  let body = "";
  for (; r < lines.length && /^\s*\|/.test(lines[r]); r++) {
    body += "<tr>" + cells(lines[r]).map((c, i) => cell(c, "td", i)).join("") + "</tr>\n";
  }
  const html = `<div class="table-wrap"><table>\n<thead><tr>` +
    head.map((h, i) => cell(h, "th", i)).join("") +
    `</tr></thead>\n<tbody>\n${body}</tbody>\n</table></div>\n`;
  return { html, consumed: r - start };
}

function renderMarkdown(src) {
  const lines = src.replace(/\r\n?/g, "\n").split("\n");
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }

    const fence = line.match(/^```\s*([\w+-]*)\s*$/);
    if (fence) {
      const lang = fence[1] || "teks";
      const buf = [];
      i++;
      while (i < lines.length && !/^```\s*$/.test(lines[i])) buf.push(lines[i++]);
      i++;
      out.push(`<div class="code-block" data-lang="${esc(lang)}">` +
        `<button class="code-copy" type="button">salin</button>` +
        `<pre><code>${esc(buf.join("\n"))}</code></pre></div>\n`);
      continue;
    }

    const h = line.match(/^(#{1,6})\s+(.+?)\s*#*$/);
    if (h) {
      const level = h[1].length, text = h[2], id = slugify(text.replace(/`/g, ""));
      if (level >= 2 && level <= 3) TOC.push({ level, text, id });
      out.push(`<h${level} id="${id}">${inlineMd(text)}` +
        (level >= 2 && level <= 4 ? ` <a class="anchor" href="#${id}">#</a>` : "") +
        `</h${level}>\n`);
      i++;
      continue;
    }

    if (/^\s*\|/.test(line) && i + 1 < lines.length && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1])) {
      const t = renderTable(lines, i);
      out.push(t.html);
      i += t.consumed;
      continue;
    }

    if (/^\s*([-*+]|\d+\.)\s+/.test(line)) {
      const ordered = /^\s*\d+\.\s+/.test(line);
      const baseIndent = line.match(/^\s*/)[0].length;
      const items = [];
      let cur = null;
      while (i < lines.length) {
        const l = lines[i];
        const m = l.match(/^(\s*)([-*+]|\d+\.)\s+(.*)$/);
        if (m && m[1].length === baseIndent) {
          cur = m[3].trim();
          items.push(cur);
        } else if (cur !== null && /^\s{2,}\S/.test(l) && !/^\s*\|/.test(l)) {
          items[items.length - 1] += " " + l.trim();
        } else if (!l.trim()) {
          if (!/^(\s*)([-*+]|\d+\.)\s+/.test(lines[i + 1] || "")) break;
        } else break;
        i++;
      }
      const tag = ordered ? "ol" : "ul";
      const lis = items.map((it) => {
        const task = it.match(/^\[([ xX])\]\s*(.*)$/);
        return task
          ? `<li class="task"><span class="box${task[1] === " " ? "" : " on"}"></span>${inlineMd(task[2])}</li>`
          : `<li>${inlineMd(it)}</li>`;
      }).join("\n");
      out.push(`<${tag}>\n${lis}\n</${tag}>\n`);
      continue;
    }

    if (/^\s*>\s?/.test(line)) {
      const buf = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) buf.push(lines[i++].replace(/^\s*>\s?/, ""));
      out.push(`<blockquote>${inlineMd(buf.join(" "))}</blockquote>\n`);
      continue;
    }

    const buf = [];
    while (i < lines.length && lines[i].trim() && !/^```/.test(lines[i]) &&
      !/^#{1,6}\s+/.test(lines[i]) && !/^\s*\|/.test(lines[i]) &&
      !/^\s*([-*+]|\d+\.)\s+/.test(lines[i]) && !/^\s*>\s?/.test(lines[i])) {
      buf.push(lines[i++]);
    }
    out.push(`<p>${inlineMd(buf.join(" "))}</p>\n`);
  }
  return out.join("");
}

/* ------------------------------------------------ tautan antarhalaman */

const URL_MAP = new Map();
const put = (k, v) => URL_MAP.set(String(k).toLowerCase().replace(/^\.\//, ""), v);

const joinPosix = (a, b) => {
  const stack = [];
  for (const p of (a + "/" + b).split("/")) {
    if (!p || p === ".") continue;
    if (p === "..") stack.pop(); else stack.push(p);
  }
  return stack.join("/");
};
const baseName = (p) => p.split("/").pop();
const dirName = (p) => (p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : ".");

function resolveTarget(href, sourceRel) {
  if (/^(https?:|mailto:|#|\/)/i.test(href)) return { href, kind: "keep" };
  const pathPart = href.split("#")[0];
  const frag = href.includes("#") ? "#" + href.split("#")[1] : "";
  const abs = joinPosix(dirName(sourceRel), pathPart);
  const hit = URL_MAP.get(abs.toLowerCase()) ?? URL_MAP.get(baseName(pathPart).toLowerCase());
  if (hit) return { href: hit + frag, kind: "internal" };
  return { href, kind: "missing" };
}

let DROPPED = [];

// Tautan ke berkas yang tidak ikut dipublikasikan (jalur source di repo privat) diubah
// menjadi teks kode, bukan tautan mati bagi pengunjung anonim.
function rewriteLinks(html, sourceRel, pageUrl) {
  return html.replace(/<a href="([^"]+)">([\s\S]*?)<\/a>/g, (m, href, label) => {
    const r = resolveTarget(href, sourceRel);
    if (r.kind === "keep") {
      const ext = /^(https?:|mailto:)/i.test(r.href);
      return `<a href="${r.href}"${ext ? ' rel="noopener" target="_blank"' : ""}>${label}</a>`;
    }
    if (r.kind === "internal") return `<a class="xref" href="${r.href}">${label}</a>`;
    DROPPED.push(`${pageUrl} -> ${href}`);
    return `<code class="path-ref">${label}</code>`;
  });
}

/* --------------------------------------------------------- navigasi */

const SECTIONS = [
  {
    key: "docs", label: "Dokumentasi", href: "/docs/", items: [],
    groups: [
      { title: "Mulai", files: ["BUILD_GUIDE", "SOURCE_CODE_GUIDE", "USB_ADAPTER_GUIDE", "TESTING_GUIDE", "DEBUGGING_GUIDE"] },
      { title: "Mesin dan protokol", files: ["ARCHITECTURE", "COMMUNICATION_ENGINE", "COMMUNICATION_FLOW", "KLINE_PROTOCOL", "FRAME_PARSER", "DIAGNOSTIC_ENGINE", "DTC_ENGINE", "LIVE_DATA_ENGINE", "SENSOR_DECODING"] },
      { title: "Data dan berkas", files: ["ECM_DATABASE_SCHEMA", "DATASET_CONTRIBUTION", "MAP_FORMAT", "CHECKSUM", "STORAGE_AND_LOGS", "FILE_REQUESTS", "ROM_ANALYSIS", "ECU_IDENTIFICATION"] },
      { title: "Analisis dan batas", files: ["APK_ANALYSIS", "SECURITY_AND_INTEGRITY"] },
    ],
  },
  { key: "audit", label: "Laporan audit", href: "/audit/", items: [] },
  {
    key: "projek", label: "Projek", manual: [
      { url: "/boundary/", title: "Batas publikasi" },
      { url: "/changelog/", title: "Log perubahan" },
      { url: "/contribute/", title: "Cara berkontribusi" },
      { url: "/legal/", title: "Notices dan lisensi" },
    ],
  },
];

const navRow = (url, title, active) =>
  `<li><a href="${url}"${url === active ? ' class="active" aria-current="page"' : ""}>${esc(title)}</a></li>`;

function navHtml(activeUrl) {
  return SECTIONS.map((sec) => {
    let list;
    if (sec.manual) {
      list = `<ul>` + sec.manual.map((m) => navRow(m.url, m.title, activeUrl)).join("") + `</ul>`;
    } else if (sec.groups) {
      list = sec.groups.map((g) => {
        const rows = g.files
          .map((f) => sec.items.find((it) => it.stem === f)).filter(Boolean)
          .map((it) => navRow(it.url, it.title, activeUrl)).join("");
        return rows ? `<p class="nav-sub">${esc(g.title)}</p><ul>${rows}</ul>` : "";
      }).join("");
      const extra = sec.items.filter((it) => !sec.groups.some((g) => g.files.includes(it.stem)));
      if (extra.length) list += `<p class="nav-sub">Lainnya</p><ul>` +
        extra.map((it) => navRow(it.url, it.title, activeUrl)).join("") + `</ul>`;
    } else {
      list = `<ul>` + sec.items.map((it) => navRow(it.url, it.title, activeUrl)).join("") + `</ul>`;
    }
    return `<section class="nav-group"><h2><a href="${sec.href}">${esc(sec.label)}</a></h2>${list}</section>`;
  }).join("\n");
}

function layout(o) {
  const tocHtml = o.toc && o.toc.length
    ? `<aside class="toc"><h2>Halaman ini</h2><ul>` +
      o.toc.map((t) => `<li class="lvl${t.level}"><a href="#${t.id}">${esc(t.text)}</a></li>`).join("") +
      `</ul></aside>`
    : "";

  return `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(o.title)}${/proletartech/i.test(o.title) ? "" : " · ProletarTech"}</title>
<meta name="description" content="${esc(o.desc || "")}">
<link rel="canonical" href="${SITE}${o.url}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="ProletarTech">
<meta property="og:title" content="${esc(o.title)}">
<meta property="og:description" content="${esc(o.desc || "")}">
<meta property="og:url" content="${SITE}${o.url}">
<meta name="theme-color" content="#0C1017">
<link rel="icon" type="image/png" href="/assets/proletartech-logo.png">
<link rel="stylesheet" href="/brand.css">
</head>
<body class="layout-${o.kind || "doc"}">
<a class="skip" href="#main">Lewati ke konten</a>
<header class="topbar">
  <button class="menu-btn" type="button" aria-expanded="false" aria-controls="sidebar">Menu</button>
  <a class="brand" href="/">
    <img src="/assets/proletartech-logo.png" alt="" width="34" height="34">
    <span class="brand-text"><b>ProletarTech</b><i>diagnostik &amp; analisis ECU</i></span>
  </a>
  <form class="searchbox" role="search" action="/search/" method="get">
    <input type="search" name="q" placeholder="Cari protokol, istilah, berkas…" aria-label="Cari di dokumentasi">
    <button type="submit">Cari</button>
  </form>
  <nav class="topnav" aria-label="Navigasi utama">
    <a href="/docs/">Dokumentasi</a>
    <a href="/audit/">Audit</a>
    <a href="/demo/">Demo</a>
    <a href="/boundary/">Batas</a>
  </nav>
</header>
<div class="shell">
  <aside class="sidebar" id="sidebar">
    <button class="side-close" type="button">Tutup</button>
    ${navHtml(o.url)}
  </aside>
  <main id="main">
    ${o.crumbs ? `<nav class="crumbs" aria-label="Jejak halaman">${o.crumbs}</nav>` : ""}
    <div class="article${tocHtml ? " with-toc" : ""}">
      <article class="prose">${o.body}</article>
      ${tocHtml}
    </div>
    ${o.pager || ""}
    <footer class="pagefoot">
      <p><b>ProletarTech</b> — dokumentasi teknis projek ECU.</p>
      <nav><a href="/boundary/">Batas publikasi</a> · <a href="/legal/">Lisensi</a> · <a href="/changelog/">Log perubahan</a></nav>
    </footer>
  </main>
</div>
<script src="/brand.js" defer></script>
</body>
</html>`;
}

const crumbs = (trail) => trail.map(([label, href], idx) =>
  idx === trail.length - 1
    ? `<span aria-current="page">${esc(label)}</span>`
    : `<a href="${href}">${esc(label)}</a>`).join('<span class="sep">/</span>');

function cardGrid(cards) {
  return `<div class="cards">` + cards.map((c) =>
    `<a class="card" href="${c.href}"><h3>${esc(c.title)}</h3><p>${esc(c.text || "")}</p>` +
    (c.meta ? `<span class="card-meta">${esc(c.meta)}</span>` : "") + `</a>`).join("") + `</div>`;
}

/* ------------------------------------------------------------- keluaran */

const WRITTEN = [];

async function emitPage(url, html) {
  const dir = url === "/" ? OUT : join(OUT, url.replace(/^\/|\/$/g, "").split("/").join("/"));
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, "index.html"), html, "utf8");
  WRITTEN.push(url);
}

async function emitFile(rel, data) {
  const full = join(OUT, rel);
  await mkdir(dirname(full), { recursive: true });
  await writeFile(full, data);
  WRITTEN.push("/" + rel);
}

/* --------------------------------------------------------------- utama */

const PAGES = [];
const CONTENT_GROUPS = [
  { dir: "content/docs", prefix: "/docs/", section: "Dokumentasi" },
  { dir: "content/audit", prefix: "/audit/", section: "Laporan audit" },
  { dir: "content/legal", prefix: "/legal/", section: "Legal" },
  { dir: "content/repo", prefix: "/repo/", section: "Projek" },
];

const bySection = (s) => PAGES.filter((p) => p.section === s);
const relOf = (abs, baseRel) => abs.slice(join(ROOT, baseRel).length + 1).replace(/\\/g, "/");

async function main() {
  if (existsSync(OUT)) await rm(OUT, { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });

  // 1 — daftarkan seluruh URL sebelum render supaya xref selesai dua arah.
  const files = [];
  for (const g of CONTENT_GROUPS) {
    for (const f of (await readdir(join(ROOT, g.dir))).sort()) {
      if (!f.endsWith(".md")) continue;
      const stem = f.replace(/\.md$/, "");
      const url = g.prefix + slugify(stem) + "/";
      put(g.dir + "/" + f, url);
      put(f, url);
      files.push({ g, f, stem, rel: g.dir + "/" + f, url, prefix: g.prefix, section: g.section });
    }
  }
  put("PUBLICATION_MANIFEST.md", "/boundary/");
  put("FINAL_PUBLICATION_READINESS.md", "/boundary/");
  put("README.md", "/");
  put("legal.md", "/legal/");

  // 2 — render dokumen.
  for (const item of files) {
    const raw = await readText(join(ROOT, item.rel));
    const title = (raw.match(/^#\s+(.+)$/m) || [, item.stem])[1].trim();
    const lead = raw.split("\n").find((l) => {
      const t = l.trim();
      if (!t || /^[#|>*-]/.test(t) || /^\d+\./.test(t)) return false;
      return t.replace(/[*`[\]]/g, "").split(/\s+/).length >= 5;
    }) || "";
    TOC = [];
    DROPPED = [];
    const body = rewriteLinks(renderMarkdown(raw), item.rel, item.url);
    PAGES.push({
      ...item, title, body, toc: TOC, dropped: DROPPED,
      desc: lead.replace(/[*`[\]]/g, "").slice(0, 170),
      words: raw.split(/\s+/).filter(Boolean).length,
    });
  }

  // 3 — pohon navigasi.
  for (const p of bySection("Projek")) {
    p.rootless = true;
    p.url = p.stem === "CHANGELOG" ? "/changelog/" : p.stem === "CONTRIBUTING" ? "/contribute/" : p.url;
  }
  SECTIONS.find((s) => s.key === "docs").items =
    bySection("Dokumentasi").map((p) => ({ stem: p.stem, title: p.title, url: p.url }));
  SECTIONS.find((s) => s.key === "audit").items =
    bySection("Laporan audit").map((p) => ({ stem: p.stem, title: p.title, url: p.url }));

  // 4 — halaman dokumen + pager.
  for (const p of PAGES) {
    const peers = PAGES.filter((x) => x.prefix === p.prefix);
    const idx = peers.findIndex((x) => x.url === p.url);
    const prev = peers[idx - 1], next = peers[idx + 1];
    const pager = (prev || next)
      ? `<nav class="pager">` +
        (prev ? `<a class="pager-link prev" href="${prev.url}"><span>Sebelumnya</span><b>${esc(prev.title)}</b></a>` : `<span></span>`) +
        (next ? `<a class="pager-link next" href="${next.url}"><span>Berikutnya</span><b>${esc(next.title)}</b></a>` : `<span></span>`) +
        `</nav>`
      : "";
    await emitPage(p.url, layout({
      kind: "doc", url: p.url, title: p.title, desc: p.desc, body: p.body, toc: p.toc, pager,
      crumbs: crumbs(p.rootless
        ? [["Beranda", "/"], [p.title]]
        : [["Beranda", "/"], [p.section, p.prefix], [p.title]]),
    }));
  }

  // 5 — indeks bagian.
  const docs = bySection("Dokumentasi");
  await emitPage("/docs/", layout({
    kind: "index", url: "/docs/", title: "Dokumentasi",
    desc: "Dua puluh empat dokumen teknis: mesin komunikasi, protokol K-Line, parser frame, checksum, sensor, dan panduan build.",
    crumbs: crumbs([["Beranda", "/"], ["Dokumentasi"]]),
    body: `<h1>Dokumentasi</h1>
<p>Bagaimana projek ini membuka jalur ke ECU, menyusun frame, mengurai balasan, memverifikasi
checksum, dan menafsirkan nilai sensor. Setiap halaman mencatat status bukti pada sumbernya —
<code>ORIGINAL</code>, <code>RECONSTRUCTED</code>, atau <code>HYPOTHESIS</code> — supaya pembaca
tahu bagian mana yang sudah teruji dan mana yang masih dugaan.</p>
<p class="hint">Baru mulai? Urutan yang disarankan: <a class="xref" href="/docs/build-guide/">Panduan build</a>
→ <a class="xref" href="/docs/communication-flow/">Alur komunikasi</a>
→ <a class="xref" href="/docs/testing-guide/">Panduan uji</a>.</p>` +
      SECTIONS[0].groups.map((g) => `<h2 class="group-h">${esc(g.title)}</h2>` + cardGrid(
        g.files.map((stem) => docs.find((d) => d.stem === stem)).filter(Boolean)
          .map((d) => ({ href: d.url, title: d.title, text: d.desc, meta: d.words + " kata" })))).join(""),
  }));

  const audits = bySection("Laporan audit");
  await emitPage("/audit/", layout({
    kind: "index", url: "/audit/", title: "Laporan audit",
    desc: "Enam laporan pemeriksaan: komponen, dependensi, keamanan, status rekonstruksi, pemetaan source, dan audit publikasi.",
    crumbs: crumbs([["Beranda", "/"], ["Laporan audit"]]),
    body: `<h1>Laporan audit</h1>
<p>Enam laporan yang menjadi dasar keputusan rilis. Setiap pemeriksaan mencantumkan perintah yang
dijalankan dan hasilnya, sehingga dapat diulang oleh siapa pun yang menaruh berkas sumber di
direktori yang sama.</p>` +
      cardGrid(audits.map((a) => ({ href: a.url, title: a.title, text: a.desc, meta: a.words + " kata" }))),
  }));

  const legal = bySection("Legal");
  await emitPage("/legal/", layout({
    kind: "index", url: "/legal/", title: "Notices dan lisensi",
    desc: "Pemberitahuan hak, lisensi dependensi, dan notices pihak ketiga.",
    crumbs: crumbs([["Beranda", "/"], ["Notices dan lisensi"]]),
    body: `<h1>Notices dan lisensi</h1>
<p>Projek ini <b>bukan</b> perangkat lunak sumber terbuka OSI. Hak atas materi milik pihak ketiga
tetap pada pemiliknya. Berkas berikut mencatat batasan penggunaan, dasar hukum tiap dependensi,
dan atribusi yang diperlukan.</p>` +
      cardGrid(legal.map((l) => ({ href: l.url, title: l.title, text: l.desc, meta: l.words + " kata" }))),
  }));

  // 6 — halaman khusus.
  await emitPage("/", layout({
    kind: "home", url: "/",
    title: "ProletarTech — diagnostik dan analisis ECU sepeda motor",
    desc: "Pustaka Kotlin, utilitas desktop Windows, dan pemindai browser untuk ECU berjaringan K-Line: DTC, live data, analisis ROM, dan checksum.",
    body: await readText(join(ROOT, "content/pages/landing.html")),
  }));

  const bRaw = await readText(join(ROOT, "content/pages/boundary.md"));
  TOC = []; DROPPED = [];
  await emitPage("/boundary/", layout({
    kind: "doc", url: "/boundary/", title: "Batas publikasi",
    desc: "Apa yang sengaja tidak ikut dipublikasikan, mengapa, dan bagaimana hal itu diperiksa.",
    crumbs: crumbs([["Beranda", "/"], ["Batas publikasi"]]),
    body: rewriteLinks(renderMarkdown(bRaw), "content/pages/boundary.md", "/boundary/"), toc: TOC,
  }));


  await emitPage("/search/", layout({
    kind: "search", url: "/search/", title: "Pencarian",
    desc: "Cari di seluruh dokumentasi, laporan audit, dan halaman projek.",
    body: await readText(join(ROOT, "content/pages/search.html")),
  }));

  // 7 — aset statis.
  for (const f of ["brand.css", "brand.js"]) await emitFile(f, await readText(join(ROOT, "static", f)));
  for (const f of await walk(join(ROOT, "static/assets")))
    await emitFile("assets/" + relOf(f, "static/assets"), await readFile(f));
  for (const f of await walk(join(ROOT, "static/demo"))) {
    const rel = "demo/" + relOf(f, "static/demo");
    let data = await readFile(f);
    // Logo dirujuk ../branding/ pada repo sumber; di akar situs jalurnya berbeda.
    if (rel.endsWith(".html")) {
      let t = data.toString("utf8");
      t = t.replace(/\.\.\/branding\/proletartech-logo\.png/g, "/assets/proletartech-logo.png");
      t = t.replace("</title>", '</title>\n  <link rel="canonical" href="' + SITE + '/demo/">');
      data = Buffer.from(t);
    }
    await emitFile(rel, data);
  }

  // 8 — indeks pencarian, sitemap, robots, 404.
  const plain = (h) => String(h).replace(/<[^>]+>/g, " ")
    .replace(/&[a-z#0-9]+;/gi, " ").replace(/\s+/g, " ").trim().slice(0, 2600);
  await emitFile("search.json", JSON.stringify(PAGES.map((p) => ({
    t: p.title, u: p.url, s: p.section, d: p.desc,
    x: plain(p.body),
    h: p.toc.filter((h) => h.level === 2).map((h) => h.text).slice(0, 14),
  }))));

  const urls = [...new Set(["/", "/docs/", "/audit/", "/legal/", "/boundary/", "/changelog/",
    "/contribute/", "/search/", "/demo/", ...PAGES.map((p) => p.url)])];
  await emitFile("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
` + urls.map((u) => `  <url><loc>${SITE}${u}</loc></url>`).join("\n") + "\n</urlset>\n");
  await emitFile("robots.txt", `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`);
  await emitFile("404.html", layout({
    kind: "bare", url: "/404/", title: "Halaman tidak ditemukan",
    desc: "Halaman yang diminta tidak ada di dokumentasi ProletarTech. Gunakan daftar dokumentasi atau pencarian.",
    body: `<h1>404 — halaman tidak ditemukan</h1>
<p>Alamat yang diminta tidak ada di situs ini. Coba <a class="xref" href="/docs/">daftar dokumentasi</a>
atau <a class="xref" href="/search/">pencarian</a>.</p>`,
  }));

  // 9 — laporan build.
  const dropped = [...new Set(PAGES.flatMap((p) => p.dropped))];
  console.log("halaman ditulis : " + WRITTEN.filter((u) => u.endsWith("/")).length);
  console.log("berkas total    : " + WRITTEN.length);
  console.log("dokumen sumber  : " + PAGES.length);
  if (dropped.length) {
    console.log("tautan ke materi tak dipublikasikan (dijadikan teks): " + dropped.length);
    dropped.forEach((d) => console.log("   " + d));
  }
}

await main();
