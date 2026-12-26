// 公開状態の制御と、自治体間のデータ混在防止のテスト(全自治体共通)。
// 架空の自治体(test-city / prep-city)はテストの中だけで作る。本番データには含めない。
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, existsSync } from "node:fs";
import path from "node:path";
import { ROOT, OUT, hasBuild, getMunicipalities, items, listOf } from "../helpers.mjs";

const pub = await import("@/lib/publication");
const { validateMunicipalityData, getRegisteredDataSet } = await import("@/lib/validateMunicipalities");
const { splitUnlistedFeeNote } = await import("@/lib/features");
const { getMunicipalityProfiles } = await import("@/lib/municipalityProfile");

// ---- 架空の自治体 ----
const prefectures = [
  { id: "test-pref", name: "テスト県", name_kana: "てすとけん" },
  { id: "prep-pref", name: "準備県", name_kana: "じゅんびけん" },
];
const city = (id, prefecture_id) => ({ id, prefecture_id, name: id, name_kana: id, categories: [{ id: "burnable", name: "燃えるごみ", color: "red" }] });
const profile = (status, code = "999997") => ({
  local_government_code: code, official_site_url: "https://example.invalid/", waste_info_url: "https://example.invalid/gomi/",
  contact: { name: "環境課" }, publication_status: status, features: [], popular_item_ids: status === "published" ? ["a"] : [],
  data_sources: [{ title: "出典", url: "https://example.invalid/gomi/", kind: "official_site", id: "site", usage_terms: "official_public" }],
});
const item = (id, municipality_id, extra = {}) => ({
  id, name: id, aliases: [], category: "burnable", municipality_id, description: "説明", notes: "",
  source_url: "https://example.invalid/", source_checked_at: "2026-01-01", source_refs: ["site"], data_status: "verified", ...extra,
});

function dataSet() {
  return {
    prefectures,
    municipalities: [city("test-city", "test-pref"), city("prep-city", "prep-pref"), city("noprofile-city", "test-pref")],
    profiles: { "test-city": profile("published"), "prep-city": profile("unpublished", "999989"), "noprofile-city": undefined },
    items: { "test-city": [item("a", "test-city"), item("b", "test-city", { data_status: "draft", draft_reason: "作成中" })] },
    ruleChanges: {}, bulkyFees: {}, rules: {},
  };
}
function cleanProfiles(d) {
  return { ...d, municipalities: d.municipalities.filter((m) => d.profiles[m.id]), profiles: Object.fromEntries(Object.entries(d.profiles).filter(([, v]) => v)) };
}
const messages = (d) => validateMunicipalityData(cleanProfiles(d)).map((i) => i.message);
function expectIssue(d, re) {
  const m = messages(d);
  assert.ok(m.some((x) => re.test(x)), `検出されませんでした: ${listOf(m) || "(なし)"}`);
}

describe("公開状態の判定(架空の自治体)", () => {
  const d = dataSet();
  const published = pub.selectPublishedMunicipalities(d.municipalities, d.profiles);

  test("公開中の自治体だけが選ばれ、未公開・管理情報なしは除かれる", () => {
    assert.deepEqual(published.map((m) => m.id), ["test-city"]);
  });

  test("公開中の自治体がない都道府県は一覧に出ない", () => {
    assert.deepEqual(pub.selectPublishedPrefectures(d.prefectures, published).map((p) => p.id), ["test-pref"]);
  });

  test("正常な架空データ(公開1・未公開1、未公開はデータ未登録)では問題が出ない", () => {
    assert.deepEqual(messages(d), []);
  });
});

describe("公開・混在防止のビルド時検証(架空の自治体)", () => {
  test("未公開の自治体のデータを登録表に入れると検出する", () => {
    const d = dataSet();
    d.items["prep-city"] = [item("x", "prep-city")];
    d.rules["prep-city"] = {};
    expectIssue(d, /未公開の自治体 "prep-city" の品目データが登録表にあります/);
    expectIssue(d, /未公開の自治体 "prep-city" の共通ルールデータが登録表にあります/);
  });

  test("公開に必要なデータが欠けた自治体を公開にすると検出する", () => {
    const d = dataSet();
    d.profiles["prep-city"] = { ...profile("published", "999989"), popular_item_ids: [] };
    expectIssue(d, /公開できる\(verified\)品目がありません/);
  });

  test("verified 以外の品目に理由がない・不正な状態", () => {
    const d = dataSet();
    d.items["test-city"].push(item("c", "test-city", { data_status: "unverified" }), item("e", "test-city", { data_status: "public" }));
    expectIssue(d, /品目 "c" は unverified ですが、公開できない理由/);
    expectIssue(d, /品目 "e" の data_status "public" が不正/);
  });

  test("公開する品目の出典URL・確認日の形式", () => {
    const d = dataSet();
    d.items["test-city"].push(item("u", "test-city", { source_url: "example.invalid" }), item("t", "test-city", { source_checked_at: "2026-02-30" }));
    expectIssue(d, /品目 "u" の出典URLがURLの形式ではありません/);
    expectIssue(d, /品目 "t" の確認日は実在する日付/);
  });

  test("未公開(draft)の品目へのリンクを検出する(よく調べる品目・電池・判定結果・粗大ごみの代表品目)", () => {
    const d = dataSet();
    d.profiles["test-city"].popular_item_ids = ["a", "b"];
    d.profiles["test-city"].features = ["battery-devices-guide", "bulky-waste-guide"];
    d.rules["test-city"] = {
      batteryDevices: { rows: [], notes: "", item_ids: ["b"], source_title: "", source_url: "https://example.invalid/", source_checked_at: "2026-01-01" },
      bulkyWaste: { steps: ["申込む"], guide_example_item_ids: ["a", "b"] },
    };
    for (const re of [/よく調べる品目 "b"/, /電池の案内の品目 "b"/, /粗大ごみガイドの代表品目 "b"/]) expectIssue(d, re);
  });

  test("他の自治体の分別区分・料金・制度の参照を検出する", () => {
    const d = dataSet();
    d.items["test-city"].push(item("f", "test-city", { category: "moeru" }));
    d.bulkyFees["test-city"] = { items: { bicycle: { fees: [{ fee: 300 }] } } };
    d.ruleChanges["test-city"] = { effective_from: "2027-02-01", items: { "plastic-container": { kind: "excluded", note: "x" } } };
    d.profiles["test-city"].features = ["bulky-waste-fees", "rule-changes"];
    expectIssue(d, /分別区分 "moeru" は test-city に定義されていません/);
    expectIssue(d, /粗大ごみ料金データの品目 "bicycle" が test-city の品目にありません/);
    expectIssue(d, /制度変更データの品目 "plastic-container" が test-city の品目にありません/);
  });

  test("収集品目一覧にない品目の料金があるのに、その自治体の案内文がなければ検出する", () => {
    const d = dataSet();
    d.bulkyFees["test-city"] = { items: { a: { unlisted: true } } };
    d.rules["test-city"] = { bulkyWaste: { steps: ["申込む"] } };
    d.profiles["test-city"].features = ["bulky-waste-fees", "bulky-waste-guide"];
    expectIssue(d, /unlisted_fee_note\)がありません/);
  });
});

describe("粗大ごみの案内文は自治体のルールデータだけから作る", () => {
  test("案内文がない自治体には出さない(福岡市の文面で補わない)", () => {
    assert.equal(splitUnlistedFeeNote({ steps: [] }), undefined);
  });
  test("架空の自治体の文面と電話番号で組み立てる", () => {
    assert.deepEqual(splitUnlistedFeeNote({ steps: [], phone: "000-0000", unlisted_fee_note: "テスト市では電話（{phone}）で受け付けます。" }),
      { before: "テスト市では電話（", after: "）で受け付けます。" });
  });
});

// ---- 登録済みの自治体 ----

test("公開中の自治体は、管理情報が published の自治体と一致する", () => {
  const profiles = getMunicipalityProfiles();
  assert.deepEqual(pub.getPublishedMunicipalities().map((m) => m.id), getMunicipalities().filter((m) => profiles[m.id]?.publication_status === "published").map((m) => m.id));
});

test("URLの都道府県と自治体が対応しない・存在しない自治体は 404 扱い(undefined)", () => {
  for (const m of pub.getPublishedMunicipalities()) {
    assert.equal(pub.getPublishedMunicipality(m.prefecture_id, m.id)?.id, m.id);
    assert.equal(pub.getPublishedMunicipality("no-pref", m.id), undefined);
  }
  assert.equal(pub.getPublishedMunicipality("fukuoka", "no-such-city"), undefined);
  assert.equal(pub.getPublishedPrefecture("no-pref"), undefined);
});

test("src/data 以下のデータファイルは自治体マスターの自治体のもので、公開中の自治体のものは登録表に登録されている", () => {
  const registered = getRegisteredDataSet();
  const dirs = { items: registered.items, "rule-changes": registered.ruleChanges, "bulky-waste-fees": registered.bulkyFees, "municipality-rules": registered.rules };
  const master = new Set(getMunicipalities().map((m) => m.id));
  const bad = [];
  for (const [dir, registry] of Object.entries(dirs)) {
    for (const file of readdirSync(path.join(ROOT, "src", "data", dir)).filter((f) => f.endsWith(".json"))) {
      const id = file.replace(/\.json$/, "");
      if (!master.has(id)) bad.push(`${dir}/${file}: 自治体マスターにない`);
      else if (pub.isMunicipalityPublished(id) && !registry[id]) bad.push(`${dir}/${file}: 公開中なのに登録表にない`);
    }
  }
  assert.equal(bad.length, 0, listOf(bad));
});

test("生成されたページは、公開中の自治体と公開できる品目のものだけ(ビルド後のみ)", { skip: !hasBuild && "out/ がないためスキップ(npm run build の後に実行)" }, () => {
  const bad = [];
  const published = new Map(pub.getPublishedMunicipalities().map((m) => [m.id, m]));
  const publishedPrefectures = new Set(pub.getPublishedPrefectures().map((p) => p.id));
  const reserved = new Set(["_next", "_not-found", "404", "about", "contact", "privacy", "search", "search-index", "search-detail"]);
  for (const e of readdirSync(OUT, { withFileTypes: true })) {
    if (!e.isDirectory() || reserved.has(e.name) || e.name.startsWith("__next")) continue;
    if (!publishedPrefectures.has(e.name)) { bad.push(`${e.name}/: 公開中の自治体がない都道府県`); continue; }
    for (const c of readdirSync(path.join(OUT, e.name), { withFileTypes: true })) {
      if (!c.isDirectory() || c.name.startsWith("__next")) continue;
      const m = published.get(c.name);
      if (!m || m.prefecture_id !== e.name) { bad.push(`${e.name}/${c.name}/: 公開中の自治体ではない`); continue; }
      const verified = new Set(items.getItemsByMunicipality(m.id).map((i) => i.id));
      for (const p of readdirSync(path.join(OUT, e.name, c.name), { withFileTypes: true })) {
        if (!p.isDirectory() || p.name === "list" || p.name.startsWith("__next")) continue;
        if (!verified.has(p.name)) bad.push(`${e.name}/${c.name}/${p.name}/: 公開できる品目ではない`);
      }
      for (const id of verified) if (!existsSync(path.join(OUT, e.name, c.name, id, "index.html"))) bad.push(`${c.name}/${id}: ページがない`);
    }
  }
  assert.equal(bad.length, 0, listOf(bad));
});
