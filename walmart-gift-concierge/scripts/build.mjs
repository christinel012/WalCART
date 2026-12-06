import { mkdir, readFile, writeFile } from "node:fs/promises";

import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const catalog = execFileSync("python3", [fileURLToPath(new URL("catalog-assets.py", import.meta.url))], {encoding: "utf8"});
const research = execFileSync("python3", [fileURLToPath(new URL("research-assets.py", import.meta.url))], {encoding: "utf8"});
const questionnaire = await readFile(new URL("../../questionnaire_config.json", import.meta.url), "utf8");
for (const [file, contents] of [["team-catalog.json", catalog], ["questionnaire.json", questionnaire], ["research-data.mjs", "export default " + research]]) {
  await writeFile(new URL("../dist/" + file, import.meta.url), contents);
}
const files = [
  ["/team-catalog.json", "team-catalog.json", "application/json"],
  ["/questionnaire.json", "questionnaire.json", "application/json"],
  ["/questionnaire.mjs", "questionnaire.mjs", "text/javascript"],
  ["/research-data.mjs", "research-data.mjs", "text/javascript"],
  ["/research.mjs", "research.mjs", "text/javascript"],
  ["/stories.mjs", "stories.mjs", "text/javascript"],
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
