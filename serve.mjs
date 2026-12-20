import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { join, extname } from "node:path";

const ROOT = join(process.cwd(), "_site");
const PORT = Number(process.argv[2] || 8099);
const MIME = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".png": "image/png", ".ico": "image/x-icon", ".svg": "image/svg+xml",
  ".xml": "application/xml; charset=utf-8", ".txt": "text/plain; charset=utf-8",
  ".webmanifest": "application/manifest+json",
};

createServer(async (req, res) => {
  const url = decodeURIComponent((req.url || "/").split("?")[0].split("#")[0]);
  const cands = [join(ROOT, url), join(ROOT, url, "index.html"), join(ROOT, url + ".html")];
  for (const p of cands) {
    if (!p.startsWith(ROOT)) continue;
    try {
      const s = await stat(p);
      if (s.isDirectory()) continue;
      const body = await readFile(p);
      res.writeHead(200, { "content-type": MIME[extname(p)] || "application/octet-stream" });
      res.end(body);
      return;
    } catch {}
  }
  try {
    const body = await readFile(join(ROOT, "404.html"));
    res.writeHead(404, { "content-type": MIME[".html"] });
    res.end(body);
  } catch {
    res.writeHead(500); res.end("no site");
  }
}).listen(PORT, "127.0.0.1", () => console.log("serving " + ROOT + " on " + PORT));
