// 自治体追加基盤(登録表・管理情報・ビルド時検証)のテスト(全自治体共通)。
// 異常系は架空の自治体(test-city)をテストの中だけで組み立てて検証する。本番データには含めない。
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { getMunicipalities, getMunicipalityById, items, getMunicipalityRules, OUT, hasBuild, listOf } from "../helpers.mjs";

const { validateMunicipalityData, getRegisteredDataSet, assertValidMunicipalityData } = await import("@/lib/validateMunicipalities");
const { getMunicipalityProfile } = await import("@/lib/municipalityProfile");
const { getMunicipalityBasicInfo } = await import("@/lib/municipalityInfo");

test("登録済みの自治体データにビルド時検証の問題がない", () => {
  const issues = validateMunicipalityData(getRegisteredDataSet());
  assert.equal(issues.length, 0, listOf(issues.map((i) => i.message)));
  assert.doesNotThrow(() => assertValidMunicipalityData());
});

test("自治体マスターの全自治体に管理情報があり、公開状態が設定されている", () => {
  const missing = getMunicipalities().filter((m) => !["published", "unpublished"].includes(getMunicipalityProfile(m.id)?.publication_status));
  assert.equal(missing.length, 0, listOf(missing.map((m) => m.id)));
});

test("存在しない自治体IDには何も返さない(他の自治体のデータで代わりに表示しない)", () => {
  const id = "no-such-city";
  assert.equal(getMunicipalityById(id), undefined);
  assert.deepEqual(items.getItemsByMunicipality(id), []);
  assert.equal(items.getItemById(id, "bicycle"), undefined);
  assert.equal(getMunicipalityRules(id), undefined);
  assert.equal(getMunicipalityProfile(id), undefined);
  assert.equal(getMunicipalityBasicInfo(id), undefined);
});

test("品目は登録先の自治体のものだけが返る", () => {
  for (const m of getMunicipalities()) {
    const other = items.getItemsByMunicipality(m.id).filter((i) => i.municipality_id !== m.id);
    assert.equal(other.length, 0, `${m.id}: ${listOf(other.map((i) => i.id))}`);
  }
});

test("管理情報はクライアントのJSに含まれていない(ビルド後のみ)", { skip: !hasBuild && "out/ がないためスキップ(npm run build の後に実行)" }, () => {
  const dir = path.join(OUT, "_next/static/chunks");
  const found = readdirSync(dir).filter((f) => f.endsWith(".js") && readFileSync(path.join(dir, f), "utf8").includes("local_government_code"));
  assert.equal(found.length, 0, listOf(found));
});

// ---- 異常系(架空の自治体) ----

function baseDataSet() {
  const item = (id, extra = {}) => ({
    id, name: id, aliases: [], category: "burnable", municipality_id: "test-city", description: "説明",
    notes: "", source_url: "https://example.invalid/", source_checked_at: "2026-01-01", source_refs: ["site"], data_status: "verified", ...extra,
  });
  return {
    prefectures: [{ id: "test-pref", name: "テスト県", name_kana: "てすとけん" }],
    municipalities: [{ id: "test-city", prefecture_id: "test-pref", name: "テスト市", name_kana: "てすとし",
      categories: [{ id: "burnable", name: "燃えるごみ", color: "red" }] }],
    profiles: { "test-city": {
      local_government_code: "999997", official_site_url: "https://example.invalid/", waste_info_url: "https://example.invalid/gomi/",
      contact: { name: "テスト市 環境課" }, publication_status: "published", features: [], popular_item_ids: ["a"],
      data_sources: [{ title: "テスト市 ごみ分別", url: "https://example.invalid/gomi/", kind: "official_site", id: "site", usage_terms: "official_public" }],
    } },
    items: { "test-city": [item("a"), item("b")] },
    ruleChanges: {},
    bulkyFees: {},
    rules: {},
    item,
  };
}

function messagesOf(d) {
  return validateMunicipalityData(d).map((i) => i.message);
}

function expectIssue(d, pattern) {
  const messages = messagesOf(d);
  assert.ok(messages.some((m) => pattern.test(m)), `検出されませんでした。検出結果: ${listOf(messages) || "(なし)"}`);
}

describe("ビルド時検証の異常系(架空の自治体)", () => {
  test("正常な架空の自治体では問題が出ない", () => {
    assert.deepEqual(messagesOf(baseDataSet()), []);
  });

  test("自治体IDの重複", () => {
    const d = baseDataSet();
    d.municipalities.push({ ...d.municipalities[0] });
    expectIssue(d, /自治体ID "test-city" が重複/);
  });

  test("存在しない都道府県ID", () => {
    const d = baseDataSet();
    d.municipalities[0].prefecture_id = "no-pref";
    expectIssue(d, /都道府県ID "no-pref" が存在しません/);
  });

  test("公開する自治体の必須データの欠落", () => {
    const d = baseDataSet();
    const p = d.profiles["test-city"];
    delete p.local_government_code; delete p.contact; p.data_sources = [];
    const messages = messagesOf(d);
    for (const re of [/全国地方公共団体コードがありません/, /問い合わせ先がありません/, /出典\(data_sources\)がありません/]) {
      assert.ok(messages.some((m) => re.test(m)), `${re} が検出されませんでした`);
    }
  });

  test("公開する自治体に公開できる品目がない", () => {
    const d = baseDataSet();
    d.items["test-city"] = [];
    d.profiles["test-city"].popular_item_ids = [];
    expectIssue(d, /公開できる\(verified\)品目がありません/);
  });

  test("非公開の自治体は公開用の必須項目を求めない(データは公開するときに登録する)", () => {
    const d = baseDataSet();
    const p = d.profiles["test-city"];
    p.publication_status = "unpublished"; delete p.local_government_code; delete p.contact; p.data_sources = []; p.popular_item_ids = [];
    delete d.items["test-city"];
    assert.deepEqual(messagesOf(d), []);
  });

  test("管理情報がない自治体", () => {
    const d = baseDataSet();
    d.profiles = {};
    expectIssue(d, /管理情報\(municipality-profiles\)がありません/);
  });

  test("自治体マスターにない自治体IDのデータ登録", () => {
    const d = baseDataSet();
    d.items["ghost-city"] = [d.item("x", { municipality_id: "ghost-city" })];
    expectIssue(d, /品目データの自治体ID "ghost-city" が自治体マスターにありません/);
  });

  test("他の自治体の品目の混在(municipality_id の不一致)", () => {
    const d = baseDataSet();
    d.items["test-city"].push(d.item("c", { municipality_id: "fukuoka-city" }));
    expectIssue(d, /品目 "c" の municipality_id が "fukuoka-city"/);
  });

  test("品目IDの重複", () => {
    const d = baseDataSet();
    d.items["test-city"].push(d.item("a"));
    expectIssue(d, /品目ID "a" が重複/);
  });

  test("存在しない分別区分への参照", () => {
    const d = baseDataSet();
    d.items["test-city"][1].category = "moeru";
    expectIssue(d, /分別区分 "moeru" は test-city に定義されていません/);
  });

  test("制度変更データが他の自治体の品目・未定義の区分を参照", () => {
    const d = baseDataSet();
    d.ruleChanges["test-city"] = { effective_from: "2027-02-01", items: {
      bicycle: { kind: "excluded", note: "x" },
      a: { kind: "changed", before: "x", after: "y", patch: { category: "plastic" } },
    } };
    d.profiles["test-city"].features = ["rule-changes"];
    const messages = messagesOf(d);
    assert.ok(messages.some((m) => /制度変更データの品目 "bicycle" が test-city の品目にありません/.test(m)), listOf(messages));
    assert.ok(messages.some((m) => /制度変更後の分別区分 "plastic"/.test(m)), listOf(messages));
  });

  test("粗大ごみ料金データが存在しない品目を参照", () => {
    const d = baseDataSet();
    d.bulkyFees["test-city"] = { items: { sofa: { fees: [{ fee: 300 }] } } };
    d.profiles["test-city"].features = ["bulky-waste-fees"];
    expectIssue(d, /粗大ごみ料金データの品目 "sofa" が test-city の品目にありません/);
  });

  test("共通ルールへの参照がその自治体にない", () => {
    const d = baseDataSet();
    d.items["test-city"][0].municipality_rule_refs = ["bulkyWaste"];
    expectIssue(d, /共通ルール "bulkyWaste" が test-city のルールにありません/);
  });

  test("よく調べる品目が存在しない品目・下書きの品目を参照", () => {
    const d = baseDataSet();
    d.items["test-city"][1].data_status = "draft";
    d.profiles["test-city"].popular_item_ids = ["a", "b", "zzz"];
    const messages = messagesOf(d);
    assert.ok(messages.some((m) => /よく調べる品目 "b"/.test(m)) && messages.some((m) => /よく調べる品目 "zzz"/.test(m)), listOf(messages));
  });

  test("有効にした機能のデータがない・データがあるのに機能が無効", () => {
    const d = baseDataSet();
    d.profiles["test-city"].features = ["plastic-checker"];
    d.rules["test-city"] = { bulkyWaste: { steps: ["申込む"] } };
    const messages = messagesOf(d);
    assert.ok(messages.some((m) => /機能 "plastic-checker" が有効ですが/.test(m)), listOf(messages));
    assert.ok(messages.some((m) => /機能 "bulky-waste-guide" のデータがありますが/.test(m)), listOf(messages));
  });

  test("未知の機能・不正な公開状態・不正な団体コード", () => {
    const d = baseDataSet();
    const p = d.profiles["test-city"];
    p.features = ["unknown-feature"]; p.publication_status = "public"; p.local_government_code = "40130";
    const messages = messagesOf(d);
    for (const re of [/未知の機能 "unknown-feature"/, /publication_status "public" が不正/, /6桁の数字/]) {
      assert.ok(messages.some((m) => re.test(m)), `${re} が検出されませんでした`);
    }
  });
});
