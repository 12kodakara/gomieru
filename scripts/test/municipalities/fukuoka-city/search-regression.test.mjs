// 福岡市の検索回帰テスト。基準データ(search-baseline.json)と現在の検索結果を、制度変更の前日・当日で比較する。
// 基準データは「これまでの結果からの変化」を検出するためのもので、内容の正しさは search-cases.test.mjs で確かめる。
// 検索結果を意図して変えた場合は npm run test:update-search-baseline で更新し、差分をレビューする。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { items, search, listOf } from "../../helpers.mjs";

const baseline = JSON.parse(readFileSync(new URL("./search-baseline.json", import.meta.url), "utf8"));
const words = Object.keys(baseline.words);
const ids = (w, d) => search.searchItems(w, d).filter((r) => r.item.municipality_id === baseline.municipality_id).map((r) => r.item.id);

test(`基準データの${words.length}語で、検索結果が変わっていない(${baseline.dates.join(" / ")})`, () => {
  const changed = [];
  for (const w of words) baseline.dates.forEach((d, k) => {
    const now = ids(w, d).join(","), was = baseline.words[w][k].join(",");
    if (now !== was) changed.push(`${w}@${d}: [${was}]→[${now}]`);
  });
  assert.equal(changed.length, 0, `検索結果が変わりました。意図した変更なら基準データを更新してください: ${listOf(changed)}`);
});

test("検索結果は施行日の前後で変わらない(分別は変わっても、見つかる品目は同じ)", () => {
  const bad = words.filter((w) => ids(w, baseline.dates[0]).join() !== ids(w, baseline.dates[1]).join());
  assert.equal(bad.length, 0, listOf(bad));
});

test("現在の品目名・別名がすべて基準データに含まれている(未登録なら基準データの更新が必要)", () => {
  const missing = items.getItemsByMunicipality(baseline.municipality_id).flatMap((i) => [i.name, ...i.aliases]).filter((w) => !(w in baseline.words));
  assert.equal(missing.length, 0, listOf(missing));
});
