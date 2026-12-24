// 福岡市の管理情報(municipality-profiles)が、移行前の表示内容と一致していること。
import { test } from "node:test";
import assert from "node:assert/strict";
import { items } from "../../helpers.mjs";

const { getMunicipalityProfile } = await import("@/lib/municipalityProfile");
const { getMunicipalityBasicInfo } = await import("@/lib/municipalityInfo");
const ID = "fukuoka-city";

test("基本情報の表示内容が移行前(municipalityInfo.ts の固定値)と同じ", () => {
  assert.deepEqual(getMunicipalityBasicInfo(ID), {
    officialSiteUrl: "https://www.city.fukuoka.lg.jp/",
    wasteSortingSiteUrl: "https://kateigomi-bunbetsu.city.fukuoka.lg.jp/",
    wasteSortingSiteName: "福岡市ごみと資源の分け方・出し方情報サイト",
    contactName: "福岡市 環境局 ごみ減量推進課",
    contactPhone: "092-711-4039",
  });
});

test("公開状態が published で、全国地方公共団体コードが 401307", () => {
  const p = getMunicipalityProfile(ID);
  assert.equal(p.publication_status, "published");
  assert.equal(p.local_government_code, "401307");
});

test("よく調べる品目が、移行前の表示(公開品目の先頭8件)と同じ並び", () => {
  // AREA-02C で表示をマスターの値に切り替えた。切替前に表示していた8件と同じであることを固定で確かめる。
  assert.deepEqual(getMunicipalityProfile(ID).popular_item_ids, [
    "bicycle", "microwave", "futon", "tv", "refrigerator", "washing-machine", "air-conditioner", "pc",
  ]);
  const published = new Set(items.getItemsByMunicipality(ID).map((i) => i.id));
  assert.ok(getMunicipalityProfile(ID).popular_item_ids.every((id) => published.has(id)));
});
