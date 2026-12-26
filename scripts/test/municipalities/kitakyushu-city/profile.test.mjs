// 北九州市(未公開、AREA-04D-1)の自治体設定・分別区分・出典。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { getMunicipalityById, items, getMunicipalityRules, OUT, hasBuild, listOf } from "../../helpers.mjs";

const { getMunicipalityProfile } = await import("@/lib/municipalityProfile");
const { isMunicipalityPublished } = await import("@/lib/publication");
const { ITEM_DATA } = await import("@/lib/municipalityData");
const ID = "kitakyushu-city";

test("分別区分は公式の16区分で、すべてに説明がある", () => {
  const m = getMunicipalityById(ID);
  assert.deepEqual(m.categories.map((c) => c.name), [
    "家庭ごみ", "かん・びん", "ペットボトル", "プラスチック", "粗大ごみ", "紙パック", "トレイ", "小物金属", "蛍光管",
    "水銀体温計・水銀血圧計・水銀温度計", "小型電子機器", "電池類", "食用油", "古着", "古紙", "市が収集しないもの",
  ]);
  const display = getMunicipalityProfile(ID).category_display;
  assert.deepEqual(Object.keys(display), m.categories.map((c) => c.id));
  assert.ok(Object.values(display).every((d) => d.description));
});

test("福岡市の区分の説明・制度変更・機能・共通ルールを引き継いでいない", () => {
  const fukuoka = new Set(Object.values(getMunicipalityProfile("fukuoka-city").category_display).map((d) => d.description));
  assert.deepEqual(Object.values(getMunicipalityProfile(ID).category_display).filter((d) => fukuoka.has(d.description)), []);
  assert.ok(getMunicipalityById(ID).categories.every((c) => c.effective_from === undefined));
  assert.deepEqual(getMunicipalityProfile(ID).features, []);
  assert.equal(getMunicipalityRules(ID), undefined);
});

test("オープンデータの分別大事典は CC BY 4.0。市サイトの資料は、利用条件を確認するまで unconfirmed", () => {
  const terms = Object.fromEntries(getMunicipalityProfile(ID).data_sources.map((s) => [s.id, [s.usage_terms, s.license]]));
  assert.deepEqual(terms["daijiten-2018-opendata"], ["open_license", "CC BY 4.0"]);
  for (const s of getMunicipalityProfile(ID).data_sources.filter((x) => x.usage_terms !== "open_license")) assert.equal(s.license, undefined);
});

test("未公開の間は、登録表・公開対象のファイルに入らない", () => {
  if (isMunicipalityPublished(ID)) return;
  assert.equal(ITEM_DATA[ID], undefined);
  assert.deepEqual(items.getItemsByMunicipality(ID), []);
  if (!hasBuild) return;
  const found = readdirSync(OUT, { recursive: true }).map(String).filter((f) => f.includes(ID) || (/\.(html|js|json|txt|xml)$/.test(f) && /北九州市|kitakyushu/.test(readFileSync(path.join(OUT, f), "utf8"))));
  assert.equal(found.length, 0, listOf(found));
});
