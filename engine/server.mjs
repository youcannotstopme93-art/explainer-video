/* Basira engine — static server.
 * Serves the system root at / and the project directory at /project.
 * No absolute paths: both roots are given by the caller. */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png",
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".mp4": "video/mp4", ".ttf": "font/ttf",
  ".wav": "audio/wav", ".mp3": "audio/mpeg", ".m4a": "audio/mp4", ".md": "text/markdown; charset=utf-8",
};

function safeJoin(root, urlPath) {
  const p = decodeURIComponent(urlPath.split("?")[0]);
  const abs = path.join(root, path.normalize(p).replace(/^(\.\.[/\\])+/, ""));
  return abs.startsWith(root) ? abs : null;
}

export function startServer({ systemRoot, projectDir, port = 0 }) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const url = req.url || "/";
      let file = null;
      if (url.startsWith("/project/")) file = safeJoin(projectDir, url.slice("/project".length));
      else file = safeJoin(systemRoot, url);
      if (!file || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404, { "content-type": "text/plain" }); res.end("not found"); return;
      }
      res.writeHead(200, { "content-type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream", "cache-control": "no-store" });
      fs.createReadStream(file).pipe(res);
    });
    server.listen(port, "127.0.0.1", () => resolve({ server, port: server.address().port }));
  });
}
