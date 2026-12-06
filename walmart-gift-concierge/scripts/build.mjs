import { mkdir, readFile, writeFile } from "node:fs/promises";

const files = [
  ["/", "index.html", "text/html; charset=utf-8"],
  ["/styles.css", "styles.css", "text/css; charset=utf-8"],
  ["/data.js", "data.js", "text/javascript; charset=utf-8"],
  ["/app.js", "app.js", "text/javascript; charset=utf-8"],
  ["/gift-logic.mjs", "gift-logic.mjs", "text/javascript; charset=utf-8"]
];
const assets = Object.fromEntries(await Promise.all(files.map(async ([route, file, type]) => [
  route,
  [type, await readFile(new URL("../dist/" + file, import.meta.url), "utf8")]
])));
assets["/index.html"] = assets["/"];

const source = await Promise.all(["walmart", "serpapi", "index"].map(name =>
  readFile(new URL("../worker/" + name + ".mjs", import.meta.url), "utf8")
));
await mkdir(new URL("../dist/server/", import.meta.url), { recursive: true });
await writeFile(
  new URL("../dist/server/index.js", import.meta.url),
  "const clientAssets = " + JSON.stringify(assets) + ";\n" + source.join("\n")
);
