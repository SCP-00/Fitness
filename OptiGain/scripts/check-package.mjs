import { readFileSync, readdirSync, lstatSync } from "node:fs";
import { extname, join, relative } from "node:path";

const expected = new Set(["mark.svg"]);
function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((item) => {
    const name = join(dir, item.name);
    if (lstatSync(name).isSymbolicLink()) throw Error("Linked asset " + name);
    return item.isDirectory() ? files(name) : [name];
  });
}
for (const path of files("ui")) {
  const src = relative("ui", path).replaceAll("\\", "/");
  const out = src.replace(/\.ts$/, ".js");
  if (
    !/^(?:index\.html|model\.js|(?:mobile|desktop)\/[\w.-]+\.(?:js|css|html)|portraits\/[mf]-[a-z]+\.png|studio\/(?:[\w.-]+\.js|THREE-LICENSE\.txt|(?:athlete-[fm]|[mf]-[a-z]+|rack)\.glb))$/.test(
      out,
    )
  )
    throw Error("Unapproved asset " + src);
  expected.add(out);
  if (
    extname(path) !== ".ts" &&
    !readFileSync(path).equals(readFileSync(join("dist", out)))
  )
    throw Error("Stale asset " + src);
}
for (const path of files("dist")) {
  const key = relative("dist", path).replaceAll("\\", "/");
  if (!expected.delete(key)) throw Error("Unexpected dist file " + key);
  if (
    /\.(?:html|js|css|svg)$/.test(path) &&
    /(?:BEGIN [A-Z ]*PRIVATE KEY|@icloud\.com|[A-Z]:[\\/]Users[\\/]|"birthDate"\s*:\s*"\d{4}-)/i.test(
      readFileSync(path, "utf8"),
    )
  )
    throw Error("Personal data marker in " + key);
}
if (expected.size) throw Error("Missing files " + Array.from(expected));
console.log(
  "PASS distribution file list, no stale source assets or known private markers",
);
