// クライアントに渡す品目情報(itemViewData.ts / itemViews.ts)と、検索結果1件時の品目詳細(/search-detail/)のテスト(全自治体共通)。
// 品目データ全体をクライアントで読み込まずに、従来と同じ表示内容になること、未公開の品目が公開成果物に入らないことを確かめる。
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { OUT, hasBuild, getMunicipalities, items, search, ruleChange, getMunicipalityRules, listOf } from "../helpers.mjs";

const views = await import("@/lib/itemViews");
const viewData = await import("@/lib/itemViewData");
const detailClient = await import("@/lib/itemDetailClient");
const { withoutDisabledRuleChange } = await import("@/lib/features");
const { getMunicipalityFeatureSet } = await import("@/lib/municipalityProfile");
const pub = await import("@/lib/publication");
const profile = await import("@/lib/municipalityProfile");

const published = pub.getPublishedMunicipalities();
const link = (item, m) => ({ name: item.name, href: items.getItemPath(item, m) });

// 制度変更の施行日の前日・当日(自治体ごと)。施行日がない自治体は今日だけ。
function datesOf(m) {
  const dates = new Set([ruleChange.todayInJapan()]);
  for (const i of items.getItemsByMunicipality(m.id)) {
    const from = i.rule_change?.effective_from;
    if (from) dates.add(from).add(ruleChange.getLastDayBefore(from));
  }
  for (const c of m.categories) if (c.effective_from) dates.add(c.effective_from).add(ruleChange.getLastDayBefore(c.effective_from));
  return [...dates].sort();
}

describe("一覧用の品目情報(getItemSummaries)が従来の一覧と一致する", () => {
  for (const m of published) {
    const summaries = viewData.getItemSummaries(m);
    test(`${m.id}: 公開品目だけ・同じ順で、本文・注意点・出典を持たない`, () => {
      assert.deepEqual(summaries.map((s) => s.id), items.getItemsByMunicipality(m.id).map((i) => i.id));
      const keys = new Set(summaries.flatMap((s) => Object.keys(s)));
      for (const k of keys) assert.ok(["id", "name", "category", "disposal_method", "change"].includes(k), `余分な項目: ${k}`);
    });
    test(`${m.id}: 施行日の前後で、カテゴリ別の品目・分類・出し方が getItemsByCategoryOn と一致する`, () => {
      const bad = [];
      for (const d of datesOf(m)) {
        for (const c of m.categories) {
          const want = items.getItemsByCategoryOn(m.id, c.id, d).map((i) => [i.id, i.name, link(i, m).href, i.category, i.disposal_method]);
          const got = views.summariesInCategoryOn(summaries, c.id, d).map((s) => [s.id, s.name, items.getItemPath(s, m), s.category, s.disposal_method]);
          if (JSON.stringify(want) !== JSON.stringify(got)) bad.push(`${d} ${c.id}`);
        }
        for (const s of summaries) {
          const want = ruleChange.resolveItem(items.getItemById(m.id, s.id), d);
          const got = views.resolveSummary(s, d);
          if (want.category !== got.category || want.disposal_method !== got.disposal_method) bad.push(`${d} ${s.id}`);
        }
      }
      assert.equal(bad.length, 0, listOf(bad));
    });
  }
});

describe("自治体ページの品目欄(よく調べる品目・カテゴリの絞り込み)", () => {
  const { getPopularItemIds } = profile;
  for (const m of published) {
    test(`${m.id}: よく調べる品目は管理情報の順で公開品目だけ。絞り込みに使う検索索引の品目は一覧用の品目情報と同じ`, () => {
      const ids = getPopularItemIds(m.id);
      const want = ids.flatMap((id) => items.getItemById(m.id, id) ?? []).map((i) => i.id);
      assert.deepEqual(viewData.getItemSummaries(m, ids).map((s) => s.id), want);
      const indexItems = search.buildSearchIndex(m.id).items.map((entry) => { const rest = { ...entry }; delete rest.aliases; return rest; });
      assert.deepEqual(indexItems, viewData.getItemSummaries(m));
    });
  }
});

describe("関連する品目・分別が変わる品目・判定結果のリンクが従来と一致する", () => {
  for (const m of published) {
    const featureSet = getMunicipalityFeatureSet(m.id);
    test(`${m.id}: 関連する品目(施行日の前後とも、従来の getRelatedItems と同じ)`, () => {
      const bad = [];
      for (const raw of items.getItemsByMunicipality(m.id)) {
        const related = viewData.getRelatedItemLinks(raw, m, featureSet);
        const base = withoutDisabledRuleChange(featureSet, raw);
        for (const d of datesOf(m)) {
          const resolved = ruleChange.resolveItem(base, d);
          const want = items.getRelatedItems(resolved, viewData.MAX_RELATED_ITEMS).map((r) => link(r, m));
          // ItemConclusion と同じ選び方
          const got = resolved !== base && related.changed ? related.changed : related.current;
          if (JSON.stringify(want) !== JSON.stringify(got)) bad.push(`${raw.id}@${d}`);
        }
      }
      assert.equal(bad.length, 0, listOf(bad));
    });
    test(`${m.id}: 分別が変わる品目・判定結果の品目へのリンクは公開品目だけ`, () => {
      assert.deepEqual(viewData.getChangedItemLinks(m), items.getChangedItems(m.id).map((i) => link(i, m)));
      const ids = Object.values(getMunicipalityRules(m.id)?.plasticSorting?.checker?.results ?? {}).flatMap((r) => r.item_ids ?? []);
      const want = ids.flatMap((id) => { const i = items.getItemById(m.id, id); return i ? [link(i, m)] : []; });
      assert.deepEqual(viewData.getItemLinksByIds(m, ids), want);
      const drafts = items.getAllItems().filter((i) => i.municipality_id === m.id && i.data_status !== "verified");
      for (const d of drafts) assert.deepEqual(viewData.getItemLinksByIds(m, [d.id]), [], d.id);
    });
  }
});

describe("品目の詳細(検索結果1件時に読み込む1品目分のデータ)", () => {
  test("公開中の自治体の公開品目だけ。下書き・存在しない品目・未公開や存在しない自治体は undefined", () => {
    const bad = [];
    for (const i of items.getAllItems()) {
      const d = viewData.getItemDetail(i.municipality_id, i.id);
      const shouldExist = i.data_status === "verified" && pub.isMunicipalityPublished(i.municipality_id);
      if (Boolean(d) !== shouldExist) bad.push(`${i.municipality_id}/${i.id}`);
      if (d && (d.item !== items.getItemById(i.municipality_id, i.id) || d.municipality_id !== i.municipality_id)) bad.push(`${i.id}: 中身`);
    }
    assert.equal(bad.length, 0, listOf(bad));
    assert.equal(viewData.getItemDetail("ghost-city", "bucket"), undefined);
    for (const m of getMunicipalities().filter((x) => !pub.isMunicipalityPublished(x.id))) {
      assert.equal(viewData.getItemDetailVersion(m.id), undefined, m.id);
    }
  });

  test("検索索引に詳細データの版が入る(詳細が変わると索引の版も変わる)", () => {
    for (const m of published) assert.equal(search.buildSearchIndex(m.id).detail_version, viewData.getItemDetailVersion(m.id), m.id);
  });
});

describe("品目の詳細の読み込み(ブラウザ側、fetch を差し替えて確認)", () => {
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
  const detail = (municipality_id, id) => ({ municipality_id, item: { id, municipality_id, name: id }, related: { current: [] } });

  test("同じ品目は1回だけ取得し、失敗したら次の呼び出しで取得し直す", async () => {
    const calls = [];
    let n = 0;
    await withFetch(async (url) => {
      calls.push(url);
      n += 1;
      if (n === 1) throw new TypeError("offline");
      return ok(detail("north-city", "bucket"));
    }, async () => {
      await assert.rejects(detailClient.loadItemDetail("north-city", "bucket", "d1"));
      const a = await detailClient.loadItemDetail("north-city", "bucket", "d1");
      const b = await detailClient.loadItemDetail("north-city", "bucket", "d1");
      assert.equal(a, b);
    });
    assert.deepEqual(calls, ["/search-detail/north-city/bucket.json?v=d1", "/search-detail/north-city/bucket.json?v=d1"]);
  });

  test("404・500・壊れたJSON・別の自治体や別の品目のデータ・不正なIDは失敗(他のデータで補わない)", async () => {
    const calls = [];
    await withFetch(async (url) => {
      calls.push(url);
      if (url.includes("gone")) return new Response("Not Found", { status: 404 });
      if (url.includes("err")) return new Response("x", { status: 500 });
      if (url.includes("broken")) return new Response("{", { status: 200 });
      if (url.includes("south-city")) return ok(detail("north-city", "bucket"));
      return ok(detail("north-city", "chair"));
    }, async () => {
      await assert.rejects(detailClient.loadItemDetail("north-city", "gone"));
      await assert.rejects(detailClient.loadItemDetail("north-city", "err"));
      await assert.rejects(detailClient.loadItemDetail("north-city", "broken"));
      await assert.rejects(detailClient.loadItemDetail("south-city", "bucket"));
      await assert.rejects(detailClient.loadItemDetail("north-city", "bucket", "m1"));
      await assert.rejects(detailClient.loadItemDetail("../etc", "bucket"));
      await assert.rejects(detailClient.loadItemDetail("north-city", "Bucket Item"));
    });
    assert.equal(calls.length, 5);
  });
});

// ---- ビルド成果物 ----
function walk(dir, rel = "") {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(dir, e.name), `${rel}${e.name}/`) : [`${rel}${e.name}`],
  );
}
const TEXT_FILE = /\.(html|js|json|txt|xml|css|rsc|svg|webmanifest)$|^[^.]+$/;

describe("ビルド成果物の品目データと公開範囲", { skip: hasBuild ? false : "out/ がありません(先に npm run build)" }, () => {
  const files = hasBuild ? walk(OUT).filter((f) => TEXT_FILE.test(path.basename(f))) : [];
  const read = (f) => readFileSync(path.join(OUT, f), "utf8");

  test("品目の詳細ファイルは公開中の自治体の公開品目の分だけで、中身が一致する", () => {
    const bad = [];
    const dir = path.join(OUT, "search-detail");
    const municipalities = existsSync(dir) ? readdirSync(dir) : [];
    assert.deepEqual(municipalities.sort(), published.map((m) => m.id).sort());
    for (const m of published) {
      const want = items.getItemsByMunicipality(m.id).map((i) => `${i.id}.json`).sort();
      const got = readdirSync(path.join(dir, m.id)).sort();
      if (JSON.stringify(want) !== JSON.stringify(got)) bad.push(`${m.id}: ファイルの一覧が一致しない`);
      for (const f of got) {
        const id = f.slice(0, -".json".length);
        if (readFileSync(path.join(dir, m.id, f), "utf8") !== viewData.getItemDetailJson(m.id, id)) bad.push(`${m.id}/${f}`);
      }
    }
    assert.equal(bad.length, 0, listOf(bad));
  });

  test("どのJSにも品目の本文・注意点が入っていない(品目データ全体をクライアントで読み込まない)", () => {
    // 共通ルール(クライアントで使う案内文)に同じ文がある場合は、品目データとは区別できないため除く
    const rulesText = JSON.stringify(getMunicipalities().map((m) => getMunicipalityRules(m.id) ?? {}));
    const bodies = items
      .getAllItems()
      .flatMap((i) => [i.description, i.notes].filter((t) => typeof t === "string" && t.length >= 20).map((t) => t.slice(0, 20)))
      .filter((b) => !rulesText.includes(b));
    assert.ok(bodies.length > 100);
    const bad = [];
    for (const f of files.filter((x) => x.endsWith(".js"))) {
      const s = read(f);
      const hit = bodies.find((b) => s.includes(b));
      if (hit) bad.push(`${f}: ${hit}`);
    }
    assert.equal(bad.length, 0, listOf(bad));
  });

  test("公開対象のファイル(HTML・JS・JSON・ページ用データ・sitemap等)に下書き・未公開の品目が入っていない", () => {
    // 公開品目・共通ルール等に同じ文字列がない、下書き品目だけの名前・ID・本文で調べる
    const publicText =
      JSON.stringify(items.getAllItems().filter((i) => i.data_status === "verified" && pub.isMunicipalityPublished(i.municipality_id))) +
      JSON.stringify(published.map((m) => getMunicipalityRules(m.id) ?? {}));
    const hidden = items.getAllItems().filter((i) => i.data_status !== "verified" || !pub.isMunicipalityPublished(i.municipality_id));
    const needles = hidden.flatMap((i) =>
      [i.name, i.description?.slice(0, 20), `/${i.id}/`, `/${i.id}.json`, `"${i.id}"`].filter((n) => n && !publicText.includes(n)),
    );
    assert.ok(hidden.length === 0 || needles.length > 0);
    const bad = [];
    for (const f of files) {
      const s = read(f);
      for (const n of needles) if (s.includes(n)) bad.push(`${f}: ${n}`);
    }
    assert.equal(bad.length, 0, listOf(bad.slice(0, 20)));
  });
});
