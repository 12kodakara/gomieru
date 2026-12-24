// 福岡市の検索回帰テストの基準データ(search-baseline.json)を、現在の検索結果から作り直す。
// 検索結果を意図して変えたときだけ実行し、差分をレビューしてからcommitすること。
// 実行: npm run test:update-search-baseline
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { items, search, ruleChange, readMunicipalityData } from "../../helpers.mjs";

const MUNICIPALITY_ID = "fukuoka-city";
// 誤ヒット・検索漏れの修正で確認してきた語(品目名・別名以外)。
const EXTRA_WORDS = ["ストーブ","食用油","加熱式タバコ","加熱式たばこ","眼鏡","めがね","メガネ","ラップ","らっぷ","ラップトップ","ラップの芯","食品用ラップ","石油ストーブ","電気ストーブ","ガスストーブ","ファンヒーター","オイルヒーター","ヒーター","電動自転車","電動自転車のバッテリー","自転車","電池","本","石","土","クーラー","デスク","プレート","スマホ","油","たばこ","サングラス","グラス","コップ","ガラスコップ","老眼鏡","グラスファイバー","ノート","ノートパソコン","パソコン","PC"];

const effectiveFrom = readMunicipalityData("rule-changes", MUNICIPALITY_ID).effective_from;
const dates = [ruleChange.getLastDayBefore(effectiveFrom), effectiveFrom];
const words = new Set(EXTRA_WORDS);
for (const i of items.getItemsByMunicipality(MUNICIPALITY_ID)) for (const w of [i.name, ...i.aliases]) words.add(w);

const results = {};
for (const w of [...words].sort()) results[w] = dates.map((d) => search.searchItems(w, d).filter((r) => r.item.municipality_id === MUNICIPALITY_ID).map((r) => r.item.id));
const file = fileURLToPath(new URL("./search-baseline.json", import.meta.url));
writeFileSync(file, JSON.stringify({ municipality_id: MUNICIPALITY_ID, dates, words: results }, null, 2) + "\n");
console.log(`検索回帰の基準データを更新しました: ${Object.keys(results).length}語 (${dates.join(" / ")})`);
