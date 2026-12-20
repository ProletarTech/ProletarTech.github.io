import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, relative } from "node:path";
import { execSync } from "node:child_process";

const ROOT = process.cwd();
const SITE = join(ROOT, "_site");
const problems = [];
const notes = [];

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out;
}

function stripRegions(text, open, close) {
  let out = "";
  let i = 0;
  for (;;) {
    const a = text.indexOf(open, i);
    if (a < 0) return out + text.slice(i);
    const b = text.indexOf(close, a);
    if (b < 0) return out + text.slice(i, a);
    out += text.slice(i, a);
    i = b + close.length;
  }
}

function htmlFiles() {
  return walk(SITE).filter((f) => f.endsWith(".html"));
}

const files = existsSync(SITE) ? walk(SITE) : [];
if (files.length === 0) {
  console.log("FAIL: _site kosong. Jalankan node build.mjs dulu.");
  process.exit(1);
}
const pages = htmlFiles();

// 1. tautan internal mati
const known = new Set();
for (const f of files) {
  const rel = "/" + relative(SITE, f).split("\\").join("/");
  known.add(rel);
  if (rel.endsWith("/index.html")) known.add(rel.slice(0, -"index.html".length));
}

for (const f of pages) {
  const rel = "/" + relative(SITE, f).split("\\").join("/");
  const html = readFileSync(f, "utf8");
  for (const m of html.matchAll(/href="(\/[^"#?]*)/g)) {
    const target = m[1];
    if (target.startsWith("//")) continue;
    if (!known.has(target) && !known.has(target + "index.html")) {
      problems.push(`tautan mati ${rel} -> ${target}`);
    }
  }
}

// 2. sisa markdown yang tidak terrender (blok kode diabaikan)
for (const f of pages) {
  const rel = "/" + relative(SITE, f).split("\\").join("/");
  const raw = readFileSync(f, "utf8");
  const body = stripRegions(stripRegions(raw, "<pre", "</pre>"), "<code", "</code>");
  const flat = body.replace(/\s+/g, " ");
  if (/(^| )\| [^|]{2,} \| [^|]{2,} \|/.test(flat)) {
    problems.push(`baris tabel Markdown lepas  (${rel})`);
  }
  if (/^#{1,6} /m.test(body)) problems.push(`heading Markdown lepas (${rel})`);
  if (/\]\(\/[^)]*\.md\)/.test(body)) problems.push(`tautan .md lepas (${rel})`);
  if (/@@[0-9]+@@/.test(body)) problems.push(`sentinel lepas (${rel})`);
  if (/\*\*[^*\n]{3,}\*\*/.test(body)) problems.push(`bold Markdown lepas (${rel})`);
}

// 3. aset yang tidak boleh ikut ke situs publik
const bannedExt = [".apk", ".aab", ".aar", ".jar", ".so", ".dex", ".map", ".bin", ".hex", ".jks", ".keystore", ".zip", ".an", ".xdf"];
for (const f of files) {
  const lower = f.toLowerCase();
  for (const ext of bannedExt) {
    if (lower.endsWith(ext)) problems.push(`berkas terlarang di _site: ${relative(SITE, f)}`);
  }
}

// 4. jalur pengguna / kredensial di berkas keluaran
const secretRe = /(-----BEGIN [A-Z ]*PRIVATE KEY-----|password\s*[:=]\s*["'][^"']{6,}|api[_-]?key\s*[:=]\s*["'][A-Za-z0-9]{16,})/i;
for (const f of files) {
  if (!/\.(html|css|js|json|xml|txt|md)$/.test(f)) continue;
  const text = readFileSync(f, "utf8");
  const rel = relative(SITE, f).split("\\").join("/");
  if (/[A-Za-z]:[\\/]{1,2}[Uu]sers[\\/]{1,2}[A-Za-z0-9._-]{3,}/.test(text)) problems.push(`jalur pengguna di ${rel}`);
  const m = text.match(secretRe);
  if (m) problems.push(`pola kredensial di ${rel}: ${m[0].slice(0, 40)}`);
}

// 4b. penanda materi yang tidak boleh muncul di situs publik
const bannedWords = ["flashpro"];
const softWords = ["core/src/main/assets", "examples/sensor_data", "revcore"];
const softHits = new Map();
for (const f of files) {
  if (!/\.(html|css|js|json|xml|txt|md)$/.test(f)) continue;
  const text = readFileSync(f, "utf8").toLowerCase();
  const rel = relative(SITE, f).split("\\").join("/");
  for (const w of bannedWords) if (text.includes(w)) problems.push(`penanda terlarang "${w}" di ${rel}`);
  for (const w of softWords) if (text.includes(w)) softHits.set(w, (softHits.get(w) || 0) + 1);
}
for (const [w, n] of softHits) notes.push(`jalur/nama historis "${w}" muncul di ${n} berkas (provenance, bukan materi pihak ketiga).`);

// 5. berkas wajib
const required = [
  "index.html", "404.html", "sitemap.xml", "robots.txt", "search.json",
  "docs/index.html", "demo/index.html", "search/index.html", "boundary/index.html",
  "legal/index.html", "changelog/index.html", "contribute/index.html",
  "brand.css", "brand.js", "assets/proletartech-logo.png",
];
for (const r of required) {
  if (!existsSync(join(SITE, r))) problems.push(`berkas wajib hilang: ${r}`);
}

// 6. metadata halaman
let shortDesc = 0;
for (const f of pages) {
  const rel = "/" + relative(SITE, f).split("\\").join("/");
  const html = readFileSync(f, "utf8");
  const t = html.match(/<title>([^<]*)<\/title>/);
  if (!t || t[1].trim().length < 4) problems.push(`title lemah di ${rel}`);
  const d = html.match(/<meta name="description" content="([^"]*)"/);
  if (!d) problems.push(`description hilang di ${rel}`);
  else if (d[1].length < 40) shortDesc++;
  if (!/<link rel="canonical"/.test(html)) problems.push(`canonical hilang di ${rel}`);
}
if (shortDesc > 0) notes.push(`${shortDesc} halaman punya description pendek (<40 char).`);

// 7. indeks pencarian
const idx = JSON.parse(readFileSync(join(SITE, "search.json"), "utf8"));
if (!Array.isArray(idx) || idx.length < 30) problems.push(`indeks pencarian kecil: ${Array.isArray(idx) ? idx.length : 0}`);
for (const e of idx) {
  if (!known.has(e.u)) problems.push(`indeks menunjuk URL mati: ${e.u}`);
  if (!e.t || !e.u) problems.push(`entri indeks tidak lengkap: ${e.u || e.t}`);
}

// 8. jejak git repo sumber: pastikan tidak ada aset pihak ketiga yang ikut tersalin
try {
  const tracked = execSync("git ls-files", { cwd: ROOT, encoding: "utf8" }).split(/\r?\n/).filter(Boolean);
  const leak = tracked.filter((p) => {
    const base = p.toLowerCase();
    return /\.(apk|aab|aar|jar|so|dex|bin|hex|jks|keystore|xdf|an)$/.test(base) || base.includes("firmware/");
  });
  for (const l of leak) problems.push(`berkas sumber terlarang ikut di-commit: ${l}`);
} catch {
  notes.push("pemeriksaan git ls-files dilewati (bukan repo git).");
}

// 9. opsional — bandingkan salinan dokumen dengan repository sumbernya.
// Situs menyajikan salinan, bukan berkas asli, sehingga suntingan di sumber bisa berhenti
// di tengah jalan tanpa terlihat. Isi PROLETARTECH_SRC untuk mengaktifkan pemeriksaan ini.
const SRC = process.env.PROLETARTECH_SRC;
const normText = (s) => s.replace(/\r\n/g, "\n").trimEnd();
if (SRC && existsSync(SRC)) {
  let compared = 0;
  const pairs = [];
  for (const [dir, srcDir] of [["content/docs", "docs"], ["content/audit", "audit"], ["content/legal", ""]]) {
    for (const f of readdirSync(join(ROOT, dir))) {
      if (f.endsWith(".md")) pairs.push([join(ROOT, dir, f), join(SRC, srcDir, f)]);
    }
  }
  pairs.push([join(ROOT, "content/repo/CONTRIBUTING.md"), join(SRC, "CONTRIBUTING.md")]);
  for (const [mirror, src] of pairs) {
    compared++;
    const label = relative(ROOT, mirror).replace(/\\/g, "/");
    if (!existsSync(src)) {
      problems.push(`${label} tidak punya padanan di repository sumber`);
      continue;
    }
    if (normText(readFileSync(src, "utf8")) !== normText(readFileSync(mirror, "utf8"))) {
      problems.push(`salinan berbeda dari sumber: ${label}`);
    }
  }
  notes.push(`drift dokumen diperiksa terhadap ${SRC}: ${compared} berkas ` +
    "(log perubahan sengaja diringkas untuk publik, tidak dibandingkan).");
} else {
  notes.push("drift dokumen dilewati: PROLETARTECH_SRC tidak diisi.");
}

// 10. setiap repository publik yang dikutip halaman situs harus tercatat di notices.
const noticesText = readFileSync(join(ROOT, "content/legal/THIRD_PARTY_NOTICES.md"), "utf8");
const OWN_ORG = /^ProletarTech[./]/i;
const citedRepos = new Set();
for (const dir of ["content", "static"]) {
  const base = join(ROOT, dir);
  if (!existsSync(base)) continue;
  for (const p of walk(base)) {
    if (!/\.(md|html|js)$/.test(p)) continue;
    for (const m of readFileSync(p, "utf8").matchAll(/github\.com\/([A-Za-z0-9._-]+\/[A-Za-z0-9._-]+)/g)) {
      if (!OWN_ORG.test(m[1])) citedRepos.add(m[1]);
    }
  }
}
for (const slug of [...citedRepos].sort()) {
  if (!noticesText.includes(slug)) {
    problems.push(`repo dikutip di halaman situs tetapi tidak ada di notices: ${slug}`);
  }
}
notes.push(`kutipan repository eksternal diperiksa terhadap notices: ${citedRepos.size} repo.`);

console.log(`halaman HTML   : ${pages.length}`);
console.log(`berkas _site   : ${files.length}`);
console.log(`indeks         : ${idx.length} entri`);
for (const n of notes) console.log(`- ${n}`);
if (problems.length === 0) {
  console.log("Pemeriksaan lulus.");
  process.exit(0);
}
for (const p of problems.slice(0, 60)) console.log(`! ${p}`);
if (problems.length > 60) console.log(`... ${problems.length - 60} lagi`);
console.log(`TOTAL MASALAH: ${problems.length}`);
process.exit(1);
