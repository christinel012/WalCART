import { mkdir, readFile, writeFile } from "node:fs/promises";

const files = [
  ["/", "index.html", "text/html; charset=utf-8"],
  ["/styles.css", "styles.css", "text/css; charset=utf-8"],
  ["/saira-latin.woff2", "saira-latin.woff2", "font/woff2", true],
  ["/saira-OFL.txt", "saira-OFL.txt", "text/plain; charset=utf-8"],
  ["/data.js", "data.js", "text/javascript; charset=utf-8"],
  ["/appearance.js", "appearance.js", "text/javascript; charset=utf-8"],
  ["/app.js", "app.js", "text/javascript; charset=utf-8"],
  ...["gift-logic", "interest-options", "questionnaire", "ranking-settings", "refinement", "trends", "trend-research",
    "trend-map", "trend-context", "trend-observations", "trend-galaxy",
    "gift-schedule", "gift-planner", "recipient-memory", "gift-comparison", "endfield-scroll"].map(name =>
    ["/" + name + ".mjs", name + ".mjs", "text/javascript; charset=utf-8"])
];
const assets = Object.fromEntries(await Promise.all(files.map(async ([route, file, type, binary = false]) => [
  route,
  [type, await readFile(new URL("../dist/" + file, import.meta.url), binary ? "base64" : "utf8"), binary]
])));
assets["/index.html"] = assets["/"];

const serverModules = [
  "dist/interest-options", "dist/questionnaire", "dist/refinement",
  "worker/walmart", "worker/serpapi", "worker/provider-settings", "worker/openai-chat", "worker/index"
];
const source = await Promise.all(serverModules.map(async name => {
  const sourceText = await readFile(new URL("../" + name + ".mjs", import.meta.url), "utf8");
  return sourceText.replace(/^import \{ [^\n]+ \} from "(?:\.\/|\.\.\/dist\/)(?:interest-options|questionnaire|refinement|provider-settings)\.mjs";\r?\n/gm, "");
}));
await mkdir(new URL("../dist/server/", import.meta.url), { recursive: true });
await writeFile(
  new URL("../dist/server/index.js", import.meta.url),
  "const clientAssets = " + JSON.stringify(assets) + ";\n" + source.join("\n")
);
