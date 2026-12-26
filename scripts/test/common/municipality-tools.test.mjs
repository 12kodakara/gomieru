// 自治体追加の半自動化(AREA-04C-5)のテスト。生成・確認スクリプトの処理(scripts/municipality/lib.mjs)を、
// OSの一時フォルダに作ったデータのコピーで動かす(リポジトリのデータは変えない)。架空の自治体はテストの中だけで使う。
import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ROOT, listOf } from "../helpers.mjs";

const { planNewMunicipality, applyPlan, readState, checkMunicipality, DATA_DIRS } = await import("../../municipality/lib.mjs");
const { validateMunicipalityData, isValidLocalGovernmentCode } = await import("@/lib/validateMunicipalities");

const SRC = path.join(ROOT, "src", "data");
let dir;
const input = (extra = {}) => ({ prefectureId: "fukuoka", id: "zz-new-city", name: "ZZ新市", kana: "ぜっとしんし", code: "999997", ...extra });
const files = () => ["prefectures.json", "municipalities.json", "municipality-profiles.json"].map((f) => fs.readFileSync(path.join(dir, f), "utf8"));

function freshCopy() {
  if (dir) fs.rmSync(dir, { recursive: true, force: true });
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "gomieru-municipality-"));
  for (const f of ["prefectures.json", "municipalities.json", "municipality-profiles.json"]) fs.copyFileSync(path.join(SRC, f), path.join(dir, f));
  for (const d of DATA_DIRS) fs.mkdirSync(path.join(dir, d));
}

describe("全国地方公共団体コードの検証", () => {
  test("検査数字(6桁目)を確かめる", () => {
    for (const code of ["401307", "401005", "131016", "011002"]) assert.ok(isValidLocalGovernmentCode(code), code);
    for (const code of ["401306", "40130", "4013070", "40130a", ""]) assert.ok(!isValidLocalGovernmentCode(code), code);
  });

  test("ビルド時の検証で、検査数字の誤り・コードの重複・都道府県IDの重複を検出する", () => {
    const profile = (code) => ({ local_government_code: code, publication_status: "unpublished", features: [] });
    const d = {
      prefectures: [{ id: "p", name: "県", name_kana: "けん" }, { id: "p", name: "県2", name_kana: "けん" }],
      municipalities: [
        { id: "a", prefecture_id: "p", name: "A市", name_kana: "えーし", categories: [] },
        { id: "b", prefecture_id: "p", name: "B市", name_kana: "びーし", categories: [] },
        { id: "c", prefecture_id: "p", name: "C市", name_kana: "しーし", categories: [] },
      ],
      profiles: { a: profile("999997"), b: profile("999997"), c: profile("401306") },
      items: {}, ruleChanges: {}, bulkyFees: {}, rules: {},
    };
    const messages = validateMunicipalityData(d).map((i) => i.message);
    for (const re of [/コード "999997" が重複/, /"401306" の検査数字/, /都道府県ID "p" が重複/]) assert.ok(messages.some((m) => re.test(m)), `${re}: ${listOf(messages)}`);
  });
});

describe("自治体のひな形の生成(municipality:new)", () => {
  before(freshCopy);
  after(() => fs.rmSync(dir, { recursive: true, force: true }));

  test("dry-run はファイルを変えない", () => {
    const beforeFiles = files();
    const plan = planNewMunicipality(input(), readState(dir));
    assert.deepEqual(plan.errors, []);
    const outputs = applyPlan(plan, dir, { dryRun: true });
    assert.equal(outputs.length, 3);
    assert.deepEqual(files(), beforeFiles);
    assert.equal(fs.existsSync(path.join(dir, "items", "zz-new-city.json")), false);
  });

  test("未公開・分別区分なし・機能なしで作り、公式情報や福岡市のデータを入れない。既存の項目は書式も含めて変えない", () => {
    const [prefBefore, munBefore, profBefore] = files();
    applyPlan(planNewMunicipality(input(), readState(dir)), dir);
    const [pref, mun, prof] = files();
    assert.equal(pref, prefBefore);
    assert.ok(mun.startsWith(munBefore.slice(0, munBefore.lastIndexOf("}") + 1)), "既存の自治体の書式が変わっています");
    assert.ok(prof.startsWith(profBefore.slice(0, profBefore.lastIndexOf("}", profBefore.lastIndexOf("}") - 1) + 1)), "既存の管理情報の書式が変わっています");
    const m = JSON.parse(mun).find((x) => x.id === "zz-new-city");
    const p = JSON.parse(prof)["zz-new-city"];
    assert.deepEqual(m, { id: "zz-new-city", prefecture_id: "fukuoka", name: "ZZ新市", name_kana: "ぜっとしんし", categories: [] });
    assert.deepEqual(p, { local_government_code: "999997", publication_status: "unpublished", features: [], popular_item_ids: [], data_sources: [] });
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, "items", "zz-new-city.json"), "utf8")), []);
    for (const d of DATA_DIRS.filter((x) => x !== "items")) assert.equal(fs.existsSync(path.join(dir, d, "zz-new-city.json")), false, d);
  });

  test("生成スクリプトは、データの登録表(公開用)に書き込まない", () => {
    const src = fs.readFileSync(path.join(ROOT, "scripts", "municipality", "lib.mjs"), "utf8");
    assert.doesNotMatch(src, /writeFileSync\([^)]*(municipalityData|municipalityRules|searchExclusions)/);
    assert.doesNotMatch(src, /fukuoka-city/);
  });

  test("同じID・同じコード・同じ県の同じ名前は拒否する", () => {
    const state = readState(dir);
    assert.ok(planNewMunicipality(input({ name: "別名市", code: "999989" }), state).errors.some((e) => /すでに自治体マスターにあります/.test(e)));
    assert.ok(planNewMunicipality(input({ id: "zz-other", name: "別名市", code: "401307" }), state).errors.some((e) => /fukuoka-city に使われています/.test(e)));
    assert.ok(planNewMunicipality(input({ id: "zz-other", code: "999989" }), state).errors.some((e) => /同じ名前の自治体/.test(e)));
  });

  test("不正なID・パス・名前・よみ・コード、名前のない新しい都道府県は拒否する", () => {
    const state = readState(dir);
    const errorsOf = (extra) => planNewMunicipality(input({ id: "zz-x", name: "X市", code: "999989", ...extra }), state).errors;
    for (const id of ["../evil", "Kita_City", "a//b", "-a", ""]) assert.ok(errorsOf({ id }).some((e) => /自治体ID/.test(e)), id);
    assert.ok(errorsOf({ name: "a/b" }).some((e) => /使えない文字/.test(e)));
    assert.ok(errorsOf({ kana: "カタカナ" }).some((e) => /ひらがな/.test(e)));
    assert.ok(errorsOf({ code: "401306" }).some((e) => /検査数字/.test(e)));
    assert.ok(errorsOf({ prefectureId: "zz-pref" }).some((e) => /名前\(--prefecture-name\)が必要/.test(e)));
    assert.ok(errorsOf({ prefectureId: "fukuoka", prefectureName: "佐賀県" }).some((e) => /一致しません/.test(e)));
    assert.throws(() => applyPlan({ errors: [], changes: [{ file: "../outside.json", action: "create", entry: [] }] }, dir), /データフォルダの外/);
  });

  test("その自治体IDのデータファイルがすでにあれば拒否し、ファイルを残す", () => {
    fs.writeFileSync(path.join(dir, "search-exclusions", "zz-keep.json"), "KEEP");
    const errors = planNewMunicipality(input({ id: "zz-keep", name: "ZZ保護市", code: "999989" }), readState(dir)).errors;
    assert.ok(errors.some((e) => /上書きしません/.test(e)), listOf(errors));
    assert.equal(fs.readFileSync(path.join(dir, "search-exclusions", "zz-keep.json"), "utf8"), "KEEP");
  });

  test("新しい都道府県は、名前・よみがあれば一緒に追加する", () => {
    const plan = planNewMunicipality(input({ prefectureId: "zz-pref", prefectureName: "ZZ県", prefectureKana: "ぜっとけん", id: "zz-pref-city", name: "ZZ県市", code: "999989" }), readState(dir));
    assert.deepEqual(plan.errors, []);
    assert.deepEqual(plan.changes[0], { file: "prefectures.json", action: "append", entry: { id: "zz-pref", name: "ZZ県", name_kana: "ぜっとけん" } });
  });
});

describe("作成途中の自治体データの確認(municipality:check)", () => {
  before(() => {
    freshCopy();
    applyPlan(planNewMunicipality(input(), readState(dir)), dir);
  });
  after(() => fs.rmSync(dir, { recursive: true, force: true }));

  test("生成直後は作成途中として問題なし。公開を仮定すると不足を出す", () => {
    const draft = checkMunicipality("zz-new-city", dir);
    assert.deepEqual(draft.errors, []);
    assert.equal(draft.summary.status, "unpublished");
    const publish = checkMunicipality("zz-new-city", dir, { asPublished: true });
    for (const re of [/公式サイトがありません/, /分別区分がありません/, /出典\(data_sources\)がありません/, /公開できる\(verified\)品目がありません/, /よく調べる品目/]) {
      assert.ok(publish.publishBlockers.some((m) => re.test(m)), `${re}: ${listOf(publish.publishBlockers)}`);
    }
    assert.ok(publish.notes.some((n) => /登録表/.test(n)));
  });

  test("登録表にない作成途中の品目ファイルを読み、区分の参照・混在・出典・下書きの理由を検査する", () => {
    const munFile = path.join(dir, "municipalities.json");
    const mun = JSON.parse(fs.readFileSync(munFile, "utf8"));
    mun.find((m) => m.id === "zz-new-city").categories = [{ id: "katei", name: "家庭ごみ", color: "red" }];
    fs.writeFileSync(munFile, JSON.stringify(mun, null, 2));
    const item = (id, extra) => ({ id, name: id, aliases: [], category: "katei", municipality_id: "zz-new-city", description: "x", notes: "", source_url: "https://example.invalid/", source_checked_at: "2026-12-01", data_status: "verified", ...extra });
    fs.writeFileSync(path.join(dir, "items", "zz-new-city.json"), JSON.stringify([
      item("ok"), item("nosrc", { source_url: undefined, source_checked_at: undefined }), item("foreign-cat", { category: "moeru" }),
      item("other-city", { municipality_id: "fukuoka-city" }), item("draft", { data_status: "draft" }),
    ]));
    const result = checkMunicipality("zz-new-city", dir);
    assert.deepEqual(result.summary.readFromFiles, ["品目データ"]);
    for (const re of [/source_url/, /source_checked_at/, /分別区分 "moeru" は zz-new-city に定義されていません/, /municipality_id が "fukuoka-city"/, /"draft" は draft ですが、公開できない理由/]) {
      assert.ok(result.errors.some((m) => re.test(m)), `${re}: ${listOf(result.errors)}`);
    }
    // 登録表にない作成途中のデータなので、「未公開の自治体のデータが登録表にある」とは言わない
    assert.ok(!result.errors.some((m) => /登録表にあります/.test(m)), listOf(result.errors));
    assert.ok(result.notes.some((n) => /分別区分 "katei" の説明/.test(n)));
  });

  test("存在しない自治体IDは拒否する", () => {
    assert.ok(checkMunicipality("no-such-city", dir).errors.some((e) => /自治体マスターにありません/.test(e)));
  });
});

test("生成・確認スクリプトはビルド成果物(ブラウザに配信するもの)に含まれない", () => {
  const out = path.join(ROOT, "out");
  if (!fs.existsSync(out)) return;
  const js = fs.readdirSync(path.join(out, "_next", "static", "chunks"), { recursive: true }).map(String).filter((f) => f.endsWith(".js"));
  const found = js.filter((f) => /planNewMunicipality|municipality:check|isValidLocalGovernmentCode/.test(fs.readFileSync(path.join(out, "_next", "static", "chunks", f), "utf8")));
  assert.deepEqual(found, []);
});
