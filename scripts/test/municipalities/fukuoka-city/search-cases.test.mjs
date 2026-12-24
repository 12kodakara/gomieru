// 福岡市で意図して決めた検索結果(誤ヒットの防止・検索漏れの修正)を、語ごとに明示的に確かめる。
import { test } from "node:test";
import assert from "node:assert/strict";
import { search, ruleChange } from "../../helpers.mjs";

const today = ruleChange.todayInJapan();
const ids = (w) => search.searchItems(w, today).filter((r) => r.item.municipality_id === "fukuoka-city").map((r) => r.item.id);

// [検索語, 結果がこの品目だけ(1件)]
const ONE = [
  ["テレビ", "tv"], ["てれび", "tv"], ["TV", "tv"], ["ｔｖ", "tv"],
  ["ラップトップ", "pc"], ["ノートパソコン", "pc"], ["グラス", "cup"], ["コップ", "cup"],
  ["眼鏡", "glasses"], ["メガネ", "glasses"], ["鏡", "mirror"], ["石", "stone"],
  ["石油ストーブ", "kerosene-stove"], ["食用油", "cooking-oil"], ["サラダ油", "cooking-oil"],
  ["加熱式たばこ", "heated-tobacco"], ["加熱式タバコ", "heated-tobacco"], ["電子たばこ", "heated-tobacco"],
  ["スマホ", "mobile-phone"], ["チャリ", "bicycle"],
];
// 誤ヒットを防いだ語: 結果0件
const NONE = ["ラップ", "らっぷ", "サングラス", "グラスファイバー"];
// 複数件: [検索語, 含むべき品目, 含まないべき品目]
const MANY = [
  ["ストーブ", ["oil-heater", "fan-heater", "kerosene-stove"], []],
  ["電池", ["dry-battery", "rechargeable-battery", "button-battery"], []],
  ["油", ["kerosene", "cooking-oil"], []],
];
// 除外の対象: [検索語, 含まないべき品目]
const EXCLUDED = [
  ["デスク", "pc"], ["ノート", "pc"], ["さら", "cooking-oil"], ["サラダ油", "plate"], ["石", "kerosene-stove"],
  ["鏡", "glasses"], ["サングラス", "cup"], ["グラスファイバー", "cup"], ["ラップ", "pc"],
];

for (const [w, id] of ONE) test(`「${w}」は ${id} の1件`, () => assert.deepEqual(ids(w), [id]));
for (const w of NONE) test(`「${w}」は0件(誤ヒット防止)`, () => assert.deepEqual(ids(w), []));
for (const [w, must] of MANY) test(`「${w}」は複数件で ${must.join("・")} を含む`, () => {
  const r = ids(w); assert.ok(r.length > 1 && must.every((id) => r.includes(id)), `[${r.join(",")}]`);
});
for (const [w, id] of EXCLUDED) test(`「${w}」に ${id} が混ざらない(除外条件)`, () => assert.ok(!ids(w).includes(id), `[${ids(w).join(",")}]`));
