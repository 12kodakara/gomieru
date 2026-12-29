// 検索の自治体別分離と検索索引(/search-index/<自治体ID>.json)のテスト(全自治体共通)。
// 架空の自治体(north-city / south-city)はテストの中だけで作る。本番データには含めない。
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { ROOT, OUT, hasBuild, getMunicipalities, items, search, listOf } from "../helpers.mjs";

const core = await import("@/lib/searchCore");
const searchLayout = await import("@/components/searchLayout");
const client = await import("@/lib/searchIndexClient");
const pub = await import("@/lib/publication");
const { validateMunicipalityData, getRegisteredDataSet } = await import("@/lib/validateMunicipalities");

// ---- 架空の自治体 ----
const categories = [
  { id: "burnable", name: "燃えるごみ", color: "red" },
  { id: "resin", name: "プラ資源", color: "sky" },
  { id: "large", name: "粗大ごみ", color: "orange" },
];
const header = (id) => ({ id, prefecture_id: "test-pref", name: `${id}市`, name_kana: id, categories, features: [] });
const item = (id, extra = {}) => ({
  id, name: id, aliases: [], category: "burnable", disposal_method: "燃えるごみ", municipality_id: "x",
  description: "本文の説明", notes: "注意点", source_url: "https://example.invalid/", source_checked_at: "2026-01-01", data_status: "verified", ...extra,
});
// 同じ品目名「バケツ」で分別が違う。同じ別名「ポリ」で別の品目になる。除外条件は north-city だけ。
const north = core.createSearchIndex(
  header("north-city"),
  [
    item("bucket", { name: "バケツ", aliases: ["ポリ"], category: "resin", disposal_method: "プラ資源" }),
    item("chair", { name: "いす", aliases: ["チェア"], category: "large", disposal_method: "粗大ごみ" }),
    item("tray", { name: "トレー", aliases: [], rule_change: { kind: "changed", effective_from: "2027-04-01", patch: { category: "resin", disposal_method: "プラ資源", description: "変わる本文" } } }),
  ],
  [{ query: "チェア", exclude_item_ids: ["chair"] }],
);
const south = core.createSearchIndex(
  header("south-city"),
  [
    item("bucket", { name: "バケツ", aliases: [], category: "burnable", disposal_method: "燃えるごみ" }),
    item("poly-tank", { name: "灯油タンク", aliases: ["ポリ"], category: "large", disposal_method: "粗大ごみ" }),
    item("chair", { name: "いす", aliases: ["チェア"], category: "large", disposal_method: "粗大ごみ" }),
  ],
  [],
);
const ids = (results) => results.map((r) => r.id);
const TODAY = "2026-12-25";

describe("検索の中核(架空の2自治体)", () => {
  test("同じ品目名でも、自治体ごとの分別を返す", () => {
    const n = core.searchIndex(north, "バケツ", TODAY);
    const s = core.searchIndex(south, "ばけつ", TODAY);
    assert.deepEqual([n[0].category?.id, n[0].disposalMethod, n[0].municipalityName], ["resin", "プラ資源", "north-city市"]);
    assert.deepEqual([s[0].category?.id, s[0].disposalMethod, s[0].municipalityName], ["burnable", "燃えるごみ", "south-city市"]);
    assert.equal(n[0].href, "/test-pref/north-city/bucket/");
    assert.equal(s[0].href, "/test-pref/south-city/bucket/");
  });

  test("同じ別名でも、自治体ごとに別の品目になる(他の自治体の品目が混ざらない)", () => {
    assert.deepEqual(ids(core.searchIndex(north, "ポリ", TODAY)), ["bucket"]);
    assert.deepEqual(ids(core.searchIndex(south, "ポリ", TODAY)), ["poly-tank"]);
    assert.ok(core.searchIndex(north, "灯油タンク", TODAY).length === 0);
  });

  test("除外条件はその自治体だけに効く(検索結果・検索候補とも)", () => {
    assert.deepEqual(ids(core.searchIndex(north, "チェア", TODAY)), []);
    assert.deepEqual(ids(core.suggestFromIndex(north, "チェア", TODAY, 8)), []);
    assert.deepEqual(ids(core.searchIndex(south, "チェア", TODAY)), ["chair"]);
    assert.deepEqual(ids(core.suggestFromIndex(south, "チェア", TODAY, 8)), ["chair"]);
  });

  test("施行日から分別が切り替わる(前日までは今の分別)", () => {
    assert.equal(core.searchIndex(north, "トレー", "2027-03-31")[0].category?.id, "burnable");
    assert.equal(core.searchIndex(north, "トレー", "2027-04-01")[0].category?.id, "resin");
  });

  test("索引には検索に必要な項目だけが入る(本文・注意点・出典・制度変更の本文は入らない)", () => {
    const json = JSON.stringify(north);
    for (const word of ["本文の説明", "注意点", "example.invalid", "変わる本文", "source_checked_at", "data_status"]) assert.ok(!json.includes(word), word);
    assert.deepEqual(Object.keys(north.items[2]).sort(), ["aliases", "category", "change", "disposal_method", "id", "name"]);
  });

  test("検索候補の並び順(品目名の完全一致 → 前方一致 → 部分一致 → 別名)と件数の上限", () => {
    const idx = core.createSearchIndex(header("order-city"), [
      item("c", { name: "大きいかご" }), item("d", { name: "ふた", aliases: ["かごのふた"] }), item("b", { name: "かごバッグ" }), item("a", { name: "かご" }),
    ], []);
    assert.deepEqual(ids(core.suggestFromIndex(idx, "かご", TODAY, 8)), ["a", "b", "c", "d"]);
    assert.equal(core.suggestFromIndex(idx, "かご", TODAY, 2).length, 2);
    assert.deepEqual(core.suggestFromIndex(idx, " ", TODAY, 8), []);
  });
});

describe("検索語の扱い(架空の自治体)", () => {
  const idx = core.createSearchIndex(header("term-city"), [
    item("electric-table", { name: "電動テーブル" }), item("table", { name: "テーブル" }), item("gas-table", { name: "コンロ", aliases: ["ガステーブル"] }),
    item("bike", { name: "自転車", aliases: ["自転車の処分"] }), item("waste", { name: "生ごみ" }), item("can", { name: "アルミ缶", aliases: ["アルミ空き缶"] }),
  ], [{ query: "テーブル", exclude_item_ids: ["electric-table"] }]);
  const find = (w) => ids(core.searchIndex(idx, w, TODAY));
  const suggest = (w) => ids(core.suggestFromIndex(idx, w, TODAY, 8));

  test("末尾の「の捨て方」「の処分方法」などは、品目名だけのときと同じ結果になる(除外条件も同じ)", () => {
    for (const w of ["テーブル", "ガステーブル", "空き缶", "生ごみ"]) {
      for (const suffix of ["の捨て方", "捨て方", "の処分方法", "処分方法", "の出し方", " の捨て方"]) {
        assert.deepEqual(find(w + suffix), find(w), w + suffix);
        assert.deepEqual(suggest(w + suffix), suggest(w), w + suffix);
      }
    }
    assert.deepEqual(find("テーブルの捨て方"), ["table", "gas-table"]);
  });

  test("別名そのもの・末尾だけの語は、そのまま照合する", () => {
    assert.deepEqual(find("自転車の処分"), ["bike"]);
    for (const w of ["の捨て方", "ごみの分別", "そんざいしない品目の捨て方", ""]) assert.deepEqual(find(w), [], w);
  });

  test("長い名前の中の短い名前だけで一致した品目は出さない(外側にもあれば出す)", () => {
    assert.deepEqual(find("ガステーブル"), ["gas-table"]);
    assert.deepEqual(find("ガステーブルとテーブル").sort(), ["gas-table", "table"]);
  });

  test("品目名の完全一致、別名の完全一致、部分一致の順に並べる", () => {
    const order = core.createSearchIndex(header("rank-city"), [
      item("part", { name: "子供ベッド" }), item("alias", { name: "寝台", aliases: ["ベッド"] }), item("exact", { name: "ベッド" }),
    ], []);
    assert.deepEqual(ids(core.searchIndex(order, "ベッド", TODAY)), ["exact", "alias", "part"]);
    assert.deepEqual(ids(core.suggestFromIndex(order, "ベッド", TODAY, 8)), ["exact", "alias", "part"]);
  });
});

describe("2文字のかなの別名(架空の自治体)", () => {
  const idx = core.createSearchIndex(header("kana-city"), [
    item("stone", { name: "石", aliases: ["いし"] }), item("bottle", { name: "ガラスびん", aliases: ["びん"] }),
    item("chair", { name: "椅子", aliases: ["イス"] }), item("short-name", { name: "のり" }), item("kanji", { name: "敷物", aliases: ["畳表", "CD"] }),
  ], []);
  const find = (w) => ids(core.searchIndex(idx, w, TODAY));

  test("別の語の途中や先頭にあるだけでは一致しない", () => {
    for (const w of ["おいしいもの", "そんざいしない", "おいしい", "いすカバー", "びんせん"]) assert.deepEqual(find(w), [], w);
  });

  test("別名そのもの・語の末尾・区切りの末尾・直後が助詞の場合は一致する", () => {
    for (const w of ["いし", "いしの捨て方", "庭のいし", "いしを捨てたい", "いしは何ごみ", "庭いし 何ごみ"]) assert.deepEqual(find(w), ["stone"], w);
    for (const w of ["一升びん", "びん・缶", "ビールびんの処分方法"]) assert.deepEqual(find(w), ["bottle"], w);
    assert.deepEqual(find("パイプイス"), ["chair"]);
    assert.deepEqual(find("いす 粗大ごみ"), ["chair"]);
  });

  test("品目名と、漢字・英数字の別名には条件を付けない", () => {
    assert.deepEqual(find("のりの容器"), ["short-name"]);
    for (const w of ["畳表の切れ端", "CDケース"]) assert.deepEqual(find(w), ["kanji"], w);
  });
});

describe("登録データから作る索引", () => {
  const published = pub.getPublishedMunicipalities();

  test("索引を作るのは公開中の自治体だけ(未公開・存在しない自治体は作らない)", () => {
    assert.deepEqual(search.getSearchIndexMunicipalityIds().sort(), published.map((m) => m.id).sort());
    for (const m of getMunicipalities().filter((m) => !pub.isMunicipalityPublished(m.id))) assert.equal(search.buildSearchIndex(m.id), undefined, m.id);
    assert.equal(search.buildSearchIndex("no-such-city"), undefined);
    assert.equal(search.getSearchIndexJson("no-such-city"), undefined);
  });

  for (const m of published) {
    test(`${m.id}: 索引の品目は公開できる品目と一致し、他の自治体の品目・下書きを含まない`, () => {
      const index = search.buildSearchIndex(m.id);
      assert.equal(index.municipality.id, m.id);
      assert.deepEqual(index.items.map((i) => i.id), items.getItemsByMunicipality(m.id).map((i) => i.id));
      const drafts = items.getAllItems().filter((i) => i.municipality_id === m.id && i.data_status !== "verified").map((i) => i.id);
      const leaked = index.items.filter((i) => drafts.includes(i.id)).map((i) => i.id);
      assert.equal(leaked.length, 0, listOf(leaked));
    });

    test(`${m.id}: 除外条件の品目は、この自治体の品目データにある`, () => {
      const index = search.buildSearchIndex(m.id);
      const known = new Set(items.getAllItems().filter((i) => i.municipality_id === m.id).map((i) => i.id));
      const bad = Object.entries(index.exclusions).flatMap(([q, list]) => list.filter((id) => !known.has(id)).map((id) => `${q}:${id}`));
      assert.equal(bad.length, 0, listOf(bad));
    });
  }
});

describe("検索の除外条件のビルド時検証", () => {
  const base = getRegisteredDataSet();
  const id = base.municipalities.find((m) => pub.isMunicipalityPublished(m.id))?.id;
  const withExclusions = (file) => ({ ...base, searchExclusions: { ...base.searchExclusions, [id]: file } });
  const messages = (d) => validateMunicipalityData(d).map((i) => i.message);

  test("登録データは検証に合格する", () => {
    assert.deepEqual(messages(base), []);
  });
  test("存在しない品目・自治体IDの不一致・検索語の重複を検出する", () => {
    const issues = messages(withExclusions({ municipality_id: "other-city", exclusions: [{ query: "ア", exclude_item_ids: ["no-such-item"] }, { query: "あ", exclude_item_ids: [] }] }));
    assert.ok(issues.some((m) => m.includes("no-such-item")), "存在しない品目");
    assert.ok(issues.some((m) => m.includes("other-city")), "自治体IDの不一致");
    assert.ok(issues.some((m) => m.includes("重複")), "検索語の重複");
  });
  test("自治体マスターにない自治体の除外条件を検出する", () => {
    const issues = messages({ ...base, searchExclusions: { ...base.searchExclusions, "ghost-city": { municipality_id: "ghost-city", exclusions: [] } } });
    assert.ok(issues.some((m) => m.includes("ghost-city")));
  });
});

describe("索引の読み込み(ブラウザ側、fetch を差し替えて確認)", () => {
  const realFetch = globalThis.fetch;
  const withFetch = async (impl, fn) => {
    globalThis.fetch = impl;
    try {
      await fn();
    } finally {
      globalThis.fetch = realFetch;
    }
  };
  const ok = (body) => new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });

  test("同じ自治体・同じ版の索引は1回だけ取得する", async () => {
    const calls = [];
    await withFetch(async (url) => (calls.push(url), ok(north)), async () => {
      const a = await client.loadSearchIndex("north-city", "v1");
      const b = await client.loadSearchIndex("north-city", "v1");
      assert.equal(a, b);
    });
    assert.deepEqual(calls, ["/search-index/north-city.json?v=v1"]);
  });

  test("取得に失敗したら network、次の呼び出しで取得し直す", async () => {
    let n = 0;
    await withFetch(async () => {
      n += 1;
      if (n === 1) throw new TypeError("offline");
      return ok(south);
    }, async () => {
      await assert.rejects(client.loadSearchIndex("south-city", "r1"), (e) => e.reason === "network");
      assert.equal((await client.loadSearchIndex("south-city", "r1")).municipality.id, "south-city");
    });
    assert.equal(n, 2);
  });

  test("404・別の自治体の索引・不正な自治体IDは unsupported(他の自治体で補わない)", async () => {
    const calls = [];
    await withFetch(async (url) => {
      calls.push(url);
      return url.includes("gone-city") ? new Response("Not Found", { status: 404 }) : ok(north);
    }, async () => {
      await assert.rejects(client.loadSearchIndex("gone-city"), (e) => e.reason === "unsupported");
      await assert.rejects(client.loadSearchIndex("south-city", "x9"), (e) => e.reason === "unsupported");
      await assert.rejects(client.loadSearchIndex("../etc"), (e) => e.reason === "unsupported");
      await assert.rejects(client.loadSearchIndex("Fukuoka City"), (e) => e.reason === "unsupported");
    });
    assert.deepEqual(calls, ["/search-index/gone-city.json", "/search-index/south-city.json?v=x9"]);
  });

  test("サーバーの 500 や壊れたJSONは network", async () => {
    await withFetch(async () => new Response("err", { status: 500 }), async () => {
      await assert.rejects(client.loadSearchIndex("north-city", "e1"), (e) => e.reason === "network");
    });
    await withFetch(async () => new Response("{", { status: 200 }), async () => {
      await assert.rejects(client.loadSearchIndex("north-city", "e2"), (e) => e.reason === "network");
    });
  });
});

describe("ビルド成果物の索引と公開範囲", { skip: hasBuild ? false : "out/ がありません(先に npm run build)" }, () => {
  const dir = path.join(OUT, "search-index");
  const published = pub.getPublishedMunicipalities();

  test("索引ファイルは公開中の自治体の分だけで、中身はビルド時の索引と一致する", () => {
    const files = existsSync(dir) ? readdirSync(dir).sort() : [];
    assert.deepEqual(files, published.map((m) => `${m.id}.json`).sort());
    for (const m of published) assert.equal(readFileSync(path.join(dir, `${m.id}.json`), "utf8"), search.getSearchIndexJson(m.id), m.id);
  });

  test("各ページに埋め込む索引の版は、索引の中身と一致する", () => {
    const html = readFileSync(path.join(OUT, "index.html"), "utf8");
    for (const m of published) {
      const version = search.getSearchIndexVersion(m.id);
      assert.ok(html.includes(version), `${m.id} の版 ${version} がトップページにありません`);
    }
  });

  test("トップページと検索結果ページの最初に読み込むJSに、品目の本文データが入っていない", () => {
    const samples = items.getAllItems().filter((i) => (i.description ?? "").length >= 20).slice(0, 5).map((i) => i.description.slice(0, 20));
    const bad = [];
    for (const page of ["index.html", "search/index.html"]) {
      const html = readFileSync(path.join(OUT, page), "utf8");
      const chunks = [...new Set(html.match(/\/_next\/[^"']+?\.js/g) ?? [])];
      for (const c of chunks) {
        const js = readFileSync(path.join(OUT, c), "utf8");
        if (samples.some((s) => js.includes(s))) bad.push(`${page}: ${c}`);
      }
    }
    assert.equal(bad.length, 0, listOf(bad));
  });
});

describe("検索ページの表示ずれ対策(PERF-04)", () => {
  const { SEARCH_PAGE_MIN_HEIGHT } = searchLayout;
  test("読み込み中の表示と結果の表示が、同じ最小の高さ(画面の高さ基準)を使う", () => {
    assert.match(SEARCH_PAGE_MIN_HEIGHT, /min-h-\[calc\(100svh-[\d.]+rem\)\]/);
    for (const f of ["src/app/search/page.tsx", "src/components/SearchResults.tsx"]) {
      const src = readFileSync(path.join(ROOT, f), "utf8");
      assert.ok(src.includes("className={SEARCH_PAGE_MIN_HEIGHT}"), f);
    }
  });
  test("ビルド後: 検索ページのHTML(読み込み中の表示)に最小の高さがある", { skip: hasBuild ? false : "out/ がありません" }, () => {
    const html = readFileSync(path.join(OUT, "search", "index.html"), "utf8");
    assert.ok(html.includes(`class="${SEARCH_PAGE_MIN_HEIGHT}"`));
  });
});
