import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { extname } from "node:path";
import { pathToFileURL } from "node:url";
export function preview(port = 4176) {
  const types = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript",
    ".glb": "model/gltf-binary",
    ".png":"image/png",
    ".svg": "image/svg+xml",
    ".css": "text/css",
  };
  return createServer((req, res) => {
    const url = req.url === "/" ? "/index.html" : req.url;
    if (req.headers.host !== "127.0.0.1:" + req.socket.localPort) {
      res.writeHead(403);
      res.end();
      return;
    }
    if (
      req.method === "POST" &&
      url === "/plan" &&
      req.headers["content-type"] === "application/json"
    ) {
      let data = "";
      req.setEncoding("utf8");
      req.on("data", (x) => {
        data += x;
        if (data.length > 2000000) req.destroy();
      });
      req.on("end", () => {
        const r = spawnSync("./target/debug/planner", {
          input: data,
          encoding: "utf8",
          timeout: 5000,
          windowsHide: true,
        });
        res.writeHead(r.status === 0 ? 200 : 400, {
          "Content-Type": "application/json",
        });
        res.end(r.stdout || "{}");
      });
      return;
    }
    try {
      if (!/^\/[\w/-]+(?:\.(?:module|core))?\.(html|js|css|svg|png|glb)$/.test(url)) throw Error();
      const file = readFileSync("dist" + url);
      res.writeHead(200, { "Content-Type": types[extname(url)] });
      res.end(file);
    } catch {
      res.writeHead(404);
      res.end();
    }
  }).listen(port, "127.0.0.1");
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  preview();
  console.log("http://127.0.0.1:4176/ · /mobile/index.html");
}
