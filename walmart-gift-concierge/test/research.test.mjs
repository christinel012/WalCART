import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import test from "node:test";
import {applyGiftResearch} from "../dist/research.mjs";

const data = JSON.parse(execFileSync("python3", [fileURLToPath(new URL("../scripts/research-assets.py", import.meta.url))]));
const prefs = {paths: ["Arts & crafts"], years: 8, notes: "", shoppingDay: "2026-12-15"};
function item(id, name, path) {
  return {id, name, tags: ["q:" + path]};
}
test("research narrows an explicit craft preference without guessing interests from age", () => {
  const drawing = item("1", "Drawing pencils", prefs.paths[0]);
  const paint = item("2", "Paint set", prefs.paths[0]);
  const ids = (answers, items = [drawing, paint]) => applyGiftResearch(items, answers, data).map(x => x.id);
  assert.deepEqual(ids(prefs), ["1", "2"]);
  assert.deepEqual(ids({...prefs, notes:"Loves drawing"}), ["1"]);
  assert.deepEqual(ids({...prefs, notes:"Loves drawing", years:null}), ["1", "2"]);
  assert.deepEqual(ids({...prefs, notes:"Loves drawing"}, [paint]), ["2"]);
  const child = "Arts & crafts/Drawing";
  assert.deepEqual(ids({...prefs, paths:[child]}, [drawing, paint].map(p=>({...p,tags:["q:"+child]}))), ["1"]);
});
test("dated trend explanations require exact product identity, relevant interest and strong evidence", () => {
  const path = "Gaming/Accessories";
  const headset = item("829750319", "SteelSeries Arctis Nova 1 Gaming Headset", path);
  const evidence = (p, items = [headset]) => applyGiftResearch(items, p, data)[0].researchReasons.filter(s=>s.startsWith("Google Trends"));
  const buyer = {...prefs, paths:[path], years:22};
  assert.match(evidence(buyer)[0], /gaming headset.*2026-11-22/);
  assert.equal(evidence({...buyer, paths:["Arts & crafts"]}).length,0);
  assert.equal(evidence({...buyer, shoppingDay:"2027-05-02"}).length,0);
  assert.equal(evidence(buyer,[{...headset,id:"uncatalogued"}]).length,0);
  assert.equal(evidence(prefs,[item("20243965592","Unicorn Watercolor Book",prefs.paths[0])]).length,0);
  assert.match(evidence(prefs,[item("15087559091","Create It Crochet Kit",prefs.paths[0])])[0],/crochet kit/);
});
