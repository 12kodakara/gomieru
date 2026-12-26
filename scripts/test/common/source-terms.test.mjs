// 出典・ライセンス管理(AREA-04C-6)のテスト。架空の自治体・資料はテストの中だけで組み立てる(本番データには含めない)。
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { getMunicipalities, items, OUT, hasBuild, listHtml, listOf } from "../helpers.mjs";

const { validateMunicipalityData } = await import("@/lib/validateMunicipalities");
const { getMunicipalityProfile } = await import("@/lib/municipalityProfile");
const { getItemAttributions, toAttributionViews } = await import("@/lib/sourceAttribution");
const { getItemDetail } = await import("@/lib/itemViewData");

const ccBy = (extra = {}) => ({
  id: "handbook", title: "テスト資料", url: "https://example.invalid/data/", kind: "open_data", publisher: "テスト市", usage_terms: "open_license",
  license: "CC BY 4.0", license_url: "https://creativecommons.org/licenses/by/4.0/deed.ja", modified: true, checked_at: "2026-01-01", ...extra,
});
const official = (extra = {}) => ({ id: "site", title: "公式ページ", url: "https://example.invalid/gomi/", kind: "official_site", usage_terms: "official_public", ...extra });
const item = (id, extra = {}) => ({
  id, name: id, aliases: [], category: "burnable", municipality_id: "test-city", description: "説明", notes: "",
  source_url: "https://example.invalid/", source_checked_at: "2026-01-01", source_refs: ["handbook"], data_status: "verified", ...extra,
});

function messagesOf({ sources = [ccBy(), official()], list = [item("a")], profile = {} } = {}) {
  return validateMunicipalityData({
    prefectures: [{ id: "test-pref", name: "テスト県", name_kana: "てすとけん" }],
    municipalities: [{ id: "test-city", prefecture_id: "test-pref", name: "テスト市", name_kana: "てすとし", categories: [{ id: "burnable", name: "燃えるごみ", color: "red" }] }],
    profiles: { "test-city": {
      local_government_code: "999997", official_site_url: "https://example.invalid/", waste_info_url: "https://example.invalid/gomi/", contact: { name: "環境課" },
      publication_status: "published", features: [], popular_item_ids: ["a"], data_sources: sources, ...profile,
    } },
    items: { "test-city": list }, ruleChanges: {}, bulkyFees: {}, rules: {},
  }).map((i) => i.message);
}
function expectIssue(options, pattern) {
  const messages = messagesOf(options);
  assert.ok(messages.some((m) => pattern.test(m)), `${pattern}: ${listOf(messages) || "(なし)"}`);
}

describe("出典(資料単位)の検証", () => {
  test("CC BY 4.0・公式公開情報・利用許可の資料を区別して登録できる", () => {
    assert.deepEqual(messagesOf(), []);
    const permitted = official({ id: "permitted", usage_terms: "permission" });
    assert.deepEqual(messagesOf({ sources: [ccBy(), permitted], list: [item("a", { source_refs: ["handbook", "permitted"] })], profile: { usage_permission: { status: "granted" } } }), []);
  });

  test("オープンライセンスの必須項目の不足", () => {
    for (const field of ["publisher", "license", "license_url", "checked_at"]) expectIssue({ sources: [ccBy({ [field]: undefined })] }, new RegExp(`オープンライセンスですが、${field}`));
    expectIssue({ sources: [ccBy({ modified: undefined })] }, /加工・編集の有無/);
  });

  test("ライセンス名とURL・利用条件の不整合", () => {
    for (const extra of [
      { license_url: "https://creativecommons.org/licenses/by-sa/4.0/" },
      { license_url: "https://example.invalid/licenses/by/4.0/" },
      { license_url: "https://notcreativecommons.org/licenses/by/4.0/" },
      { license: "独自の条件" },
    ]) expectIssue({ sources: [ccBy(extra)] }, /license_url が一致しません/);
    expectIssue({ sources: [ccBy({ license_url: "creativecommons.org" })] }, /license_url がURLの形式/);
    expectIssue({ sources: [ccBy({ usage_terms: "official_public" })] }, /open_license ではありません/);
    expectIssue({ sources: [ccBy({ usage_terms: "free" })] }, /usage_terms "free" が不正/);
  });

  test("自治体の利用許可がなければ permission の資料は使えない。許可があっても資料のライセンスにはならない", () => {
    const sources = [official({ usage_terms: "permission" })];
    const list = [item("a", { source_refs: ["site"] })];
    for (const profile of [{}, { usage_permission: { status: "requested" } }]) expectIssue({ sources, list, profile }, /granted ではありません/);
    expectIssue({ sources: [official({ usage_terms: undefined })], list, profile: { usage_permission: { status: "granted" } } }, /利用条件が未確認の出典 "site"/);
    expectIssue({ profile: { usage_permission: { status: "ok" } } }, /status "ok" が不正/);
  });

  test("不正なURL・日付・IDの重複・メールアドレス", () => {
    expectIssue({ sources: [ccBy({ url: "mailto:a" })] }, /title と URL が必要/);
    for (const checked_at of ["2026-02-30", "2026/01/01", "2999-01-01"]) expectIssue({ sources: [ccBy({ checked_at })] }, /checked_at は、今日まで/);
    expectIssue({ sources: [ccBy({ updated_at: "2026-13-01" })] }, /updated_at は、今日まで/);
    expectIssue({ list: [item("a", { source_checked_at: "2999-01-01" })] }, /"a" の確認日/);
    expectIssue({ sources: [ccBy(), official({ id: "handbook" })] }, /出典ID "handbook" が重複/);
    expectIssue({ sources: [ccBy({ attribution: "someone@example.invalid" })] }, /メールアドレス/);
  });
});

describe("品目の根拠(source_refs)の検証", () => {
  test("存在しない出典・根拠なし・利用条件が未確認の資料では公開できない", () => {
    expectIssue({ list: [item("a", { source_refs: ["none"] })] }, /出典 "none" が test-city の出典/);
    expectIssue({ list: [item("a", { source_refs: undefined })] }, /source_refs\)がありません/);
    for (const usage_terms of ["unconfirmed", undefined]) {
      const sources = [ccBy(), official({ usage_terms })];
      expectIssue({ sources, list: [item("a", { source_refs: ["handbook", "site"] })] }, /利用条件が未確認の出典 "site"/);
      expectIssue({ sources }, /公開する自治体の出典「公式ページ」の利用条件/);
    }
  });

  test("未公開の自治体では、未確認の資料を根拠にした下書き・食い違い(unverified)を登録できる", () => {
    const list = ["draft", "unverified"].map((data_status) => item(data_status, { data_status, draft_reason: "理由", source_refs: ["site"] }));
    const messages = messagesOf({ sources: [official({ usage_terms: "unconfirmed" })], list, profile: { publication_status: "unpublished", popular_item_ids: [] } });
    assert.deepEqual(messages.filter((m) => /出典|source_refs/.test(m)), []);
  });
});

describe("帰属表示", () => {
  test("品目が参照するオープンライセンスの資料だけを、表示に必要な項目だけで返す", () => {
    const sources = [ccBy({ attribution: "指定の表示" }), ccBy({ id: "other" }), official(), official({ id: "permitted", usage_terms: "permission" })];
    assert.deepEqual(getItemAttributions({ source_refs: ["handbook", "site", "permitted"] }, sources), [{
      title: "テスト資料", url: "https://example.invalid/data/", publisher: "テスト市", license: "CC BY 4.0",
      license_url: "https://creativecommons.org/licenses/by/4.0/deed.ja", modified: true, attribution: "指定の表示",
    }]);
    assert.equal(getItemAttributions({ source_refs: ["site"] }, sources), undefined);
    assert.equal(getItemAttributions({}, sources), undefined);
    assert.deepEqual(toAttributionViews([ccBy({ modified: undefined })]), []);
  });

  test("登録済みの自治体: 帰属表示は、対象の出典を参照する品目のデータにだけ入る", () => {
    for (const m of getMunicipalities()) {
      for (const i of items.getItemsByMunicipality(m.id)) {
        const detail = getItemDetail(m.id, i.id);
        assert.deepEqual(detail?.attributions, detail && getItemAttributions(i, getMunicipalityProfile(m.id)?.data_sources), `${m.id}/${i.id}`);
        assert.equal(detail ? "attributions" in detail : false, detail?.attributions !== undefined);
      }
    }
  });

  test("ビルド後: ライセンスの表示は、オープンライセンスの出典がある自治体のページだけに出る", { skip: !hasBuild && "out/ がないためスキップ(npm run build の後に実行)" }, () => {
    const licensed = getMunicipalities().filter((m) => toAttributionViews(getMunicipalityProfile(m.id)?.data_sources ?? []).length > 0).map((m) => `${m.prefecture_id}/${m.id}/`);
    const bad = listHtml().filter((f) => !licensed.some((p) => f.startsWith(p)) && /creativecommons\.org|出典・ライセンス/.test(readFileSync(path.join(OUT, f), "utf8")));
    assert.equal(bad.length, 0, listOf(bad));
  });
});
