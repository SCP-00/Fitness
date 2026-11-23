import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));
const types = {
  ".html": "text/html",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".ts": "text/javascript",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
};
const adapterPath = "/src/domain/next-set.ts";
const adapter = stripTypeScriptTypes(await readFile(new URL("." + adapterPath, import.meta.url), "utf8"));

createServer(async (request, response) => {
  try {
    const url = new URL(request.url, "http://localhost");
    const pathname = decodeURIComponent(url.pathname);
    const filename = resolve(root, "." + (pathname === "/" ? "/index.html" : pathname));
    const type = types[extname(filename)];
    if (!filename.startsWith(resolve(root) + sep) || !type || (extname(filename) === ".ts" && pathname !== adapterPath)) {
      response.writeHead(404).end();
      return;
    }
    const content = pathname === adapterPath ? adapter : await readFile(filename);
    response.writeHead(200, { "Content-Type": type, "Cache-Control": "no-store" }).end(content);
  } catch {
    response.writeHead(404).end();
  }
}).listen(Number(process.argv[2] ?? 5270), "127.0.0.1");
