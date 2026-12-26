// 分別区分の説明・アイコン・出し方の種類(AREA-04C-3)。
// 同じ区分IDでも自治体ごとに中身が違うため、説明・アイコンは自治体ごとの管理情報(category_display)で持ち、
// 他の自治体の説明・アイコンで補わない。異常系は架空の自治体をテストの中だけで組み立てる(本番データに含めない)。
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { ROOT, OUT, hasBuild, getMunicipalities, listOf } from "../helpers.mjs";

const { getCategoryDescriptions, getCategoryIconKeys, getMunicipalityProfile } = await import("@/lib/municipalityProfile");
const { getCollectionMethodLabel } = await import("@/lib/collectionMethod");
const { validateMunicipalityData } = await import("@/lib/validateMunicipalities");
const { getPublishedMunicipalities } = await import("@/lib/publication");
const { CATEGORY_ICON_KEYS } = await import("@/lib/types");

const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");

// 福岡市の表示は AREA-04C-3 の前と同じ(src/lib/categoryDescriptions.ts・iconMap.ts にあった値)
const FUKUOKA_BEFORE = {
  moeru: ["生ごみ、紙くず、木くず等", "flame"],
  plastic: ["プラスチックだけでできた一辺50cm未満のもの（容器包装・製品）", "recycle"],
  moenai: ["金属類、陶器・ガラス類、小型の電化製品等", "trash-bag"],
  recycle: ["飲料・酒類・調味料等の空きびん、ペットボトル", "bottle"],
  sodai: ["指定袋に入らない大きさ・重さの家具・家電等", "sofa"],
  "kogata-kaden": ["小型家電回収ボックスで回収する製品", "plug"],
  "kaden-recycle": ["家電リサイクル法対象の4品目（テレビ・冷蔵庫等）", "recycle"],
  "not-collected": ["事業系ごみ・処理困難物等、市で収集しないもの", "box"],
  koshi: ["新聞・雑誌・段ボール等の古紙類", "newspaper"],
};

describe("分別区分の説明・アイコン(自治体ごと)", () => {
  test("福岡市の説明・アイコンは従来と同じ", () => {
    assert.deepEqual(getCategoryDescriptions("fukuoka-city"), Object.fromEntries(Object.entries(FUKUOKA_BEFORE).map(([k, [d]]) => [k, d])));
    assert.deepEqual(getCategoryIconKeys("fukuoka-city"), Object.fromEntries(Object.entries(FUKUOKA_BEFORE).map(([k, [, i]]) => [k, i])));
  });

  test("管理情報のない自治体・説明のない区分には何も返さない(他の自治体の説明・アイコンで補わない)", () => {
    assert.deepEqual(getCategoryDescriptions("no-such-city"), {});
    assert.deepEqual(getCategoryIconKeys("no-such-city"), {});
    for (const m of getMunicipalities()) {
      const display = getMunicipalityProfile(m.id)?.category_display ?? {};
      const own = new Set(m.categories.map((c) => c.id));
      const foreign = Object.keys(display).filter((id) => !own.has(id));
      assert.equal(foreign.length, 0, `${m.id}: ${listOf(foreign)}`);
      for (const id of Object.keys(getCategoryDescriptions(m.id))) assert.ok(display[id]?.description, `${m.id}/${id}`);
    }
  });

  test("説明・アイコンを区分IDだけで引く仕組み(自治体を区別しない対応表)が残っていない", () => {
    assert.equal(fs.existsSync(path.join(ROOT, "src/lib/categoryDescriptions.ts")), false);
    const iconMap = read("src/lib/iconMap.ts");
    assert.doesNotMatch(iconMap, /categoryIconComponents/);
    assert.match(iconMap, /categoryIconsByKey: Record<CategoryIconKey, IconComponent>/);
    for (const key of CATEGORY_ICON_KEYS) assert.ok(iconMap.includes(key.includes("-") ? `"${key}":` : `${key}:`), key);
    // 部品は、ページ側から渡された自治体の説明・アイコンだけを使う
    assert.match(read("src/components/CategoryTable.tsx"), /descriptions\[category\.id\]/);
    assert.match(read("src/components/HomeCategoryGrid.tsx"), /iconKeys\[category\.id\]/);
    assert.match(read("src/app/[prefecture]/[municipality]/page.tsx"), /descriptions=\{getCategoryDescriptions\(municipality\.id\)\}/);
    const home = read("src/app/page.tsx");
    assert.match(home, /iconKeys=\{getCategoryIconKeys\(regionMunicipality\.id\)\}/);
    assert.match(home, /getCategoryIconKeys\(municipality\.id\)\[category\.id\]/);
  });
});

describe("出し方の種類(collection_method)", () => {
  test("種類ごとの表示名。設定がなければ何も表示しない", () => {
    assert.equal(getCollectionMethodLabel("station", "テスト市"), "ごみステーションに出す");
    assert.equal(getCollectionMethodLabel("collection_box", "テスト市"), "回収ボックスへ持ち込む");
    assert.equal(getCollectionMethodLabel("application", "テスト市"), "申込みが必要");
    assert.equal(getCollectionMethodLabel("not_collected", "テスト町"), "テスト町では収集しない");
    assert.equal(getCollectionMethodLabel(undefined, "テスト市"), "");
    assert.equal(getCollectionMethodLabel("unknown", "テスト市"), "");
  });

  test("自治体ページの表と品目ページの表は、設定がある区分だけに出し方を表示する", () => {
    const table = read("src/components/CategoryTable.tsx");
    assert.match(table, /getCollectionMethodLabel\(category\.collection_method, municipality\.name\)/);
    assert.match(table, /\{method && </);
    const conclusion = read("src/components/ItemConclusion.tsx");
    assert.match(conclusion, /getCollectionMethodLabel\(category\?\.collection_method, municipality\.name\)/);
    assert.match(conclusion, /\{collectionMethod && \(/);
  });
});

// ---- ビルド時検証の異常系(架空の自治体) ----

function twoCities() {
  const item = (m, id, category) => ({
    id, name: id, aliases: [], category, municipality_id: m, description: "説明", notes: "",
    source_url: "https://example.invalid/", source_checked_at: "2026-01-01", source_refs: ["site"], data_status: "verified",
  });
  const profile = (display, code) => ({
    local_government_code: code, official_site_url: "https://example.invalid/", waste_info_url: "https://example.invalid/gomi/",
    contact: { name: "環境課" }, publication_status: "published", features: [], popular_item_ids: ["a"],
    data_sources: [{ title: "ごみ分別", url: "https://example.invalid/gomi/", kind: "official_site", id: "site", usage_terms: "official_public" }],
    category_display: display,
  });
  return {
    prefectures: [{ id: "test-pref", name: "テスト県", name_kana: "てすとけん" }],
    municipalities: [
      { id: "test-a", prefecture_id: "test-pref", name: "テストA市", name_kana: "てすとえーし",
        categories: [{ id: "sodai", name: "粗大ごみ", color: "orange", collection_method: "application" }] },
      { id: "test-b", prefecture_id: "test-pref", name: "テストB市", name_kana: "てすとびーし",
        categories: [{ id: "sodai", name: "大型ごみ", color: "orange" }, { id: "box", name: "小物金属", color: "blue", collection_method: "collection_box" }] },
    ],
    profiles: {
      "test-a": profile({ sodai: { description: "ZZA市の粗大ごみの説明", icon: "sofa" } }, "999997"),
      "test-b": profile({ sodai: { description: "ZZB市の大型ごみの説明" }, box: { icon: "trash-bag" } }, "999989"),
    },
    items: { "test-a": [item("test-a", "a", "sodai")], "test-b": [item("test-b", "a", "sodai")] },
    ruleChanges: {}, bulkyFees: {}, rules: {},
  };
}
const messagesOf = (d) => validateMunicipalityData(d).map((i) => i.message);

describe("分別区分の表示・出し方の検証(架空の自治体)", () => {
  test("同じ区分IDに自治体ごとに違う説明・アイコン・出し方を設定できる(問題なし)", () => {
    assert.deepEqual(messagesOf(twoCities()), []);
  });

  test("他の自治体にしかない区分への説明・アイコンは検出する", () => {
    const d = twoCities();
    d.profiles["test-a"].category_display.box = { description: "B市の区分" };
    assert.ok(messagesOf(d).some((m) => /category_display\)の区分 "box" は test-a に定義されていません/.test(m)), listOf(messagesOf(d)));
  });

  test("空の説明・未知のアイコン・不正な出し方の種類は検出する", () => {
    const d = twoCities();
    d.profiles["test-b"].category_display.sodai = { description: " ", icon: "unknown-icon" };
    d.municipalities[0].categories[0].collection_method = "door_to_door";
    const messages = messagesOf(d);
    for (const re of [/分別区分 "sodai" の説明が空です/, /アイコン "unknown-icon" は未知の種類/, /出し方の種類 "door_to_door" が不正/]) {
      assert.ok(messages.some((m) => re.test(m)), `${re} が検出されませんでした: ${listOf(messages)}`);
    }
  });
});

// ---- ビルドの成果物 ----

describe("ビルドの成果物(分別区分の説明・出し方)", { skip: hasBuild ? false : "out/ がありません(先に npm run build)" }, () => {
  const published = hasBuild ? getPublishedMunicipalities() : [];
  const page = (...p) => fs.readFileSync(path.join(OUT, ...p, "index.html"), "utf8");
  const visible = (html) => html.replace(/<script[\s\S]*?<\/script>/g, "");

  test("自治体ページには、その自治体の説明だけが出る(他の自治体の説明が混ざらない)", () => {
    for (const m of published) {
      const html = visible(page(m.prefecture_id, m.id));
      // 施行日のある区分(例: 福岡市のプラスチック)は、静的HTMLでは施行日まで出ないため対象外
      const dated = new Set(m.categories.filter((c) => c.effective_from).map((c) => c.id));
      for (const [id, d] of Object.entries(getCategoryDescriptions(m.id))) if (!dated.has(id)) assert.ok(html.includes(d), `${m.id}: ${d}`);
      for (const other of getMunicipalities().filter((x) => x.id !== m.id)) {
        const own = new Set(Object.values(getCategoryDescriptions(m.id)));
        const leaked = Object.values(getCategoryDescriptions(other.id)).filter((d) => !own.has(d) && html.includes(d));
        assert.equal(leaked.length, 0, `${m.id} に ${other.id} の説明: ${listOf(leaked)}`);
      }
    }
  });

  test("出し方の種類は、設定のある区分の品目ページにだけ出る", () => {
    for (const m of published) {
      const methodByCategory = new Map(m.categories.map((c) => [c.id, c.collection_method]));
      const dir = path.join(OUT, m.prefecture_id, m.id);
      const itemDirs = fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory() && e.name !== "list" && fs.existsSync(path.join(dir, e.name, "index.html")));
      const items = JSON.parse(read(`src/data/items/${m.id}.json`));
      const bad = itemDirs.filter((e) => {
        const item = items.find((i) => i.id === e.name);
        const shown = visible(page(m.prefecture_id, m.id, e.name)).includes("出し方の種類");
        return Boolean(methodByCategory.get(item?.category)) !== shown;
      });
      assert.ok(itemDirs.length > 0, m.id);
      assert.equal(bad.length, 0, `${m.id}: ${listOf(bad.map((e) => e.name))}`);
    }
  });

  test("区分の説明はクライアントのJSに入っていない(説明を出す自治体ページのデータにだけ入る)", () => {
    const dir = path.join(OUT, "_next/static/chunks");
    const js = fs.readdirSync(dir, { recursive: true }).map(String).filter((f) => f.endsWith(".js")).map((f) => fs.readFileSync(path.join(dir, f), "utf8"));
    const all = getMunicipalities().flatMap((m) => Object.values(getCategoryDescriptions(m.id)));
    const found = all.filter((d) => js.some((s) => s.includes(d)));
    assert.equal(found.length, 0, listOf(found));
  });
});

// ---- 粗大ごみの案内(AREA-04C-4): 粗大ごみの区分・説明文を自治体ごとの共通ルールで持つ ----

const { getMunicipalityRules } = await import("@/lib/municipalityRules");

describe("粗大ごみの案内(自治体ごと)", () => {
  test("福岡市の粗大ごみの区分・説明文は従来と同じ", () => {
    const rule = getMunicipalityRules("fukuoka-city").bulkyWaste;
    assert.equal(rule.category_id, "sodai");
    assert.equal(rule.definition, "指定袋に入らない大きさ・重さのものが「粗大ごみ」です。料金は品目や大きさで異なるため、品目ページで確認してから申し込んでください。");
    assert.equal(rule.conditional_note, "指定袋に入れて口が結べない大きさのものや、重さで袋が破れるものなど、「粗大ごみ」になる場合だけ申し込みが必要です。");
  });

  test("共通の部品・ページに、分別区分IDや粗大ごみの説明文を決め打ちしていない", () => {
    const files = ["src/components", "src/app"].flatMap((d) =>
      fs.readdirSync(path.join(ROOT, d), { recursive: true }).map(String).filter((f) => f.endsWith(".tsx")).map((f) => path.join(d, f)));
    const ids = getMunicipalities().flatMap((m) => m.categories.map((c) => c.id));
    // プラスチック分別は福岡市の機能(plastic-sorting)の中だけで使う(機能が無効な自治体には出ない)
    const pluginOnly = /PlasticChecker|PlasticSortingSection|[\\/]app[\\/]page\.tsx$/;
    const bad = [];
    for (const f of files) {
      const src = read(f);
      for (const id of new Set(ids)) {
        if (src.includes(`"${id}"`) && !(id === "plastic" && pluginOnly.test(f))) bad.push(`${f}: "${id}"`);
      }
      if (/指定袋/.test(src)) bad.push(`${f}: 指定袋`);
    }
    assert.deepEqual(bad, []);
    assert.match(read("src/components/ItemConclusion.tsx"), /conditional=\{item\.category !== guides\.bulkyWaste\.category_id\}/);
    assert.match(read("src/components/BulkyWasteGuide.tsx"), /\{conditional && rule\.conditional_note && \(/);
    assert.match(read("src/components/PracticalGuides.tsx"), /\{bulky\.definition && </);
  });

  test("粗大ごみの区分がない・その自治体にない区分の指定は検出する(架空の自治体)", () => {
    const rule = { steps: ["手順"], source_title: "t", source_url: "https://example.invalid/", source_checked_at: "2026-01-01" };
    const d = twoCities();
    d.rules = { "test-a": { bulkyWaste: { ...rule } }, "test-b": { bulkyWaste: { ...rule, category_id: "moeru" } } };
    const messages = messagesOf(d);
    assert.ok(messages.some((m) => /粗大ごみの分別区分\(category_id\)がありません/.test(m)), listOf(messages));
    assert.ok(messages.some((m) => /粗大ごみの分別区分 "moeru" は test-b に定義されていません/.test(m)), listOf(messages));
    d.rules = { "test-a": { bulkyWaste: { ...rule, category_id: "sodai" } }, "test-b": { bulkyWaste: { ...rule, category_id: "box" } } };
    assert.ok(!messagesOf(d).some((m) => /粗大ごみの分別区分/.test(m)), listOf(messagesOf(d)));
  });

  test("ビルド後: 粗大ごみの区分の品目だけが「粗大ごみの料金と申込方法」、他は「粗大ごみになる場合の…」", { skip: hasBuild ? false : "out/ がありません(先に npm run build)" }, () => {
    for (const m of getPublishedMunicipalities()) {
      const bulkyCategory = getMunicipalityRules(m.id)?.bulkyWaste?.category_id;
      if (!bulkyCategory) continue;
      const items = JSON.parse(read(`src/data/items/${m.id}.json`)).filter((i) => i.data_status === "verified");
      const bad = [];
      let direct = 0, conditional = 0;
      for (const item of items) {
        const file = path.join(OUT, m.prefecture_id, m.id, item.id, "index.html");
        if (!fs.existsSync(file)) continue;
        const html = fs.readFileSync(file, "utf8").replace(/<script[\s\S]*?<\/script>/g, "");
        const d = html.includes("粗大ごみの料金と申込方法</h2>"), c = html.includes("粗大ごみになる場合の料金と申込方法</h2>");
        if (d) direct++;
        if (c) conditional++;
        if ((d && item.category !== bulkyCategory) || (c && item.category === bulkyCategory)) bad.push(item.id);
      }
      assert.ok(direct > 0 && conditional > 0, `${m.id}: ${direct}/${conditional}`);
      assert.equal(bad.length, 0, `${m.id}: ${listOf(bad)}`);
    }
  });
});
