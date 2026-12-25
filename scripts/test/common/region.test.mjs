// 共通部品の地域(region.ts)のテスト(全自治体共通)。
// 架空の自治体(test-city)はテストの中だけで作る。本番データには含めない。
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { ROOT, listOf } from "../helpers.mjs";

const { DEFAULT_MUNICIPALITY_ID, buildRegionLinks, getRegionLinks } = await import("@/lib/region");
const { buildRegionNav } = await import("@/lib/regionNav");
const { validateDefaultRegion, getRegisteredDataSet, validateMunicipalityData } = await import("@/lib/validateMunicipalities");
const { getPopularItemIds } = await import("@/lib/municipalityProfile");

const fictional = {
  municipality: { id: "test-city", prefecture_id: "test-pref", name: "テスト市", name_kana: "てすとし", categories: [] },
  prefecture: { id: "test-pref", name: "テスト県", name_kana: "てすとけん" },
};

test("既定の地域が、自治体マスターにある公開中の自治体", () => {
  assert.deepEqual(validateDefaultRegion(getRegisteredDataSet(), DEFAULT_MUNICIPALITY_ID), []);
  assert.ok(getRegionLinks());
});

describe("架空の自治体では、その自治体の値だけが使われる", () => {
  const region = buildRegionLinks(fictional.municipality, fictional.prefecture);
  const nav = buildRegionNav(region);
  const text = JSON.stringify({ region, nav });

  test("リンクと表示名が架空の自治体のもの", () => {
    assert.deepEqual(region, {
      municipalityId: "test-city",
      municipalityName: "テスト市",
      prefectureName: "テスト県",
      prefecturePath: "/test-pref/",
      municipalityPath: "/test-pref/test-city/",
      listPath: "/test-pref/test-city/list/",
    });
    assert.deepEqual(nav.current.map((i) => i.label), ["テスト市トップ", "よく調べる品目"]);
    assert.ok([...nav.base, ...nav.current].every((i) => i.href.startsWith("/test-pref/test-city/")));
  });

  test("福岡市の名前・URLが混ざらない", () => {
    assert.ok(!/福岡|fukuoka/.test(text), text);
  });
});

test("存在しない自治体には地域のリンク・よく調べる品目を返さない(福岡市で補わない)", () => {
  assert.equal(getRegionLinks("no-such-city"), undefined);
  assert.deepEqual(getPopularItemIds("no-such-city"), []);
});

test("既定の地域が存在しない・非公開ならビルド時検証で検出する", () => {
  const d = getRegisteredDataSet();
  assert.match(validateDefaultRegion(d, "no-such-city")[0]?.message ?? "", /自治体マスターにありません/);
  const unpublished = { ...d, profiles: { ...d.profiles, [DEFAULT_MUNICIPALITY_ID]: { ...d.profiles[DEFAULT_MUNICIPALITY_ID], publication_status: "unpublished" } } };
  assert.match(validateDefaultRegion(unpublished, DEFAULT_MUNICIPALITY_ID)[0]?.message ?? "", /公開中\(published\)ではありません/);
});

test("公開する自治体に、よく調べる品目の設定がなければ検出する", () => {
  const d = getRegisteredDataSet();
  const noPopular = { ...d, profiles: { ...d.profiles, [DEFAULT_MUNICIPALITY_ID]: { ...d.profiles[DEFAULT_MUNICIPALITY_ID], popular_item_ids: [] } } };
  assert.ok(validateMunicipalityData(noPopular).some((i) => /よく調べる品目\(popular_item_ids\)がありません/.test(i.message)));
});

test("共通部品のソースに、福岡市の名前・URLを直接書いていない", () => {
  const files = [
    "src/components/PageShell.tsx", "src/components/PageShellFrame.tsx", "src/lib/regionNav.ts", "src/components/Footer.tsx",
    "src/components/HomeCategoryGrid.tsx", "src/components/PlasticSortingBanner.tsx", "src/components/SearchResults.tsx",
    "src/components/BulkyWasteGuide.tsx", "src/components/MunicipalityItemsSection.tsx", "src/app/not-found.tsx",
    "src/app/page.tsx", "src/app/search/page.tsx",
  ];
  const bad = files.filter((f) => /福岡|fukuoka/.test(readFileSync(path.join(ROOT, f), "utf8")));
  assert.equal(bad.length, 0, listOf(bad));
});

test("粗大ごみの案内部品に、福岡市の代表品目IDや受付方法の文面を直接書いていない", () => {
  const bad = ["src/components/PracticalGuides.tsx", "src/components/BulkyWasteGuide.tsx"].filter((f) =>
    /インターネット・LINEでは申し込めず|\["sofa"/.test(readFileSync(path.join(ROOT, f), "utf8")),
  );
  assert.equal(bad.length, 0, listOf(bad));
});
