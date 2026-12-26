// 表示中の自治体の引き継ぎ(AREA-03B・03C)のテスト(全自治体共通)。
// 自治体ページ・品目ページ・品目一覧では、メニューの「現在の地域」・フッターの地域と検索欄(候補・検索先)を
// そのページの自治体にする。既定の地域(福岡市)で代わりに表示しない。
// 架空の自治体(none-city)はテストの中だけで使う。本番データには含めない。
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { OUT, ROOT, items, listHtml, listOf, search } from "../helpers.mjs";

const { getPublishedMunicipalities } = await import("@/lib/publication");
const { getRegionLinks, DEFAULT_MUNICIPALITY_ID } = await import("@/lib/region");
const { getMunicipalityListPath, getMunicipalityPath } = await import("@/lib/municipalityHelpers");
const { getPrefectureById } = await import("@/lib/municipality");

const read = (rel) => readFileSync(path.join(ROOT, rel), "utf8");
const MUNICIPALITY_PAGES = [
  "src/app/[prefecture]/[municipality]/page.tsx",
  "src/app/[prefecture]/[municipality]/[item]/page.tsx",
  "src/app/[prefecture]/[municipality]/list/page.tsx",
];

describe("表示中の自治体の引き継ぎ(AREA-03B・03C)", () => {
  test("getSearchTarget: 公開中の自治体は索引の版つき、それ以外は版なし(他の自治体で補わない)", () => {
    for (const m of getPublishedMunicipalities()) {
      assert.deepEqual(search.getSearchTarget(m.id), { municipalityId: m.id, version: search.getSearchIndexVersion(m.id) });
      assert.match(search.getSearchTarget(m.id).version, /^[0-9a-f]{12}$/);
    }
    assert.deepEqual(search.getSearchTarget("none-city"), { municipalityId: "none-city" });
    assert.equal(getRegionLinks("none-city"), undefined, "未公開・存在しない自治体のメニューは既定の地域で補わない");
  });

  test("自治体・品目・品目一覧のページは、そのページの自治体を PageShell に渡す", () => {
    for (const rel of MUNICIPALITY_PAGES) {
      const src = read(rel);
      const shells = src.match(/<PageShell\b[^>]*>/g) ?? [];
      assert.ok(shells.length > 0, rel);
      for (const tag of shells) assert.equal(tag, "<PageShell municipalityId={municipality.id}>", `${rel}: ${tag}`);
    }
  });

  test("PageShell はメニューと検索欄に同じ自治体IDを使う", () => {
    const src = read("src/components/PageShell.tsx");
    assert.match(src, /getRegionLinks\(municipalityId\)/);
    assert.match(src, /<CurrentSearchTargetProvider target=\{getSearchTarget\(municipalityId\)\}>/);
  });

  test("検索欄は 指定 → 表示中の自治体 → 既定の地域 の順に検索先を決める", () => {
    const src = read("src/components/SearchBox.tsx");
    assert.match(src, /const target = targetProp \?\? currentTarget \?\? defaultTarget;/);
    // 自治体のページ・判定画面の検索欄が、既定の地域を直接指定していないこと
    for (const rel of [...MUNICIPALITY_PAGES, "src/components/PlasticChecker.tsx"]) {
      assert.doesNotMatch(read(rel), /<SearchBox[^>]*target=\{[^}]*DEFAULT_MUNICIPALITY_ID/, rel);
    }
  });

  test("検索ページで既定以外の自治体を指定したときは、メニューの地域をその自治体にする(読み込むまでは出さない)", () => {
    const src = read("src/components/SearchResults.tsx");
    assert.match(src, /useRegionNavOverride\(/);
    assert.match(read("src/components/RegionContext.tsx"), /export function useRegionNavOverride/);
  });

  test("フッターの地域は PageShell の地域(表示中の自治体)を使い、<main> とフッターは PageShell が出す", () => {
    const layout = read("src/app/layout.tsx");
    assert.doesNotMatch(layout, /<Footer \/>|<main className/, "layout.tsx は <main>・フッターを出さない");
    const shell = read("src/components/PageShell.tsx");
    assert.match(shell, /<RegionProvider[\s\S]*<main className="flex-1">[\s\S]*<\/main>\s*<Footer \/>\s*<\/RegionProvider>/);
    const footer = read("src/components/Footer.tsx");
    assert.doesNotMatch(footer, /getRegionLinks/, "フッターが既定の地域を直接使わない");
    assert.match(footer, /<FooterRegionLinks \/>/);
  });

  test("検索ページ: ?m= が既定以外のとき、JSの読み込み前は静的なHTMLの地域のリンクを出さない", () => {
    assert.match(read("src/app/search/page.tsx"), /<PageShell regionFromSearchParam>/);
    assert.match(read("src/app/globals.css"), /html\[data-region-pending\] \[data-region-links="static"\] \{\s*display: none;/);
    // 検索ページ以外では印を付けない(自治体のページは静的なHTMLの地域が正しい)
    for (const rel of ["src/app/page.tsx", ...MUNICIPALITY_PAGES]) assert.doesNotMatch(read(rel), /regionFromSearchParam/, rel);
  });

  test("検索索引に都道府県名が入る(?m= 指定時のフッターの表示用)", () => {
    for (const m of getPublishedMunicipalities()) {
      assert.equal(search.buildSearchIndex(m.id).municipality.prefecture_name, getPrefectureById(m.prefecture_id).name);
    }
  });

  const hasBuild = existsSync(path.join(OUT, "index.html"));
  test("ビルド後: 公開中の各自治体のページで、メニューと検索欄の自治体がそのページの自治体", { skip: !hasBuild && "out/ がない" }, () => {
    const problems = [];
    for (const m of getPublishedMunicipalities()) {
      const base = getMunicipalityPath(m);
      const pages = [base, getMunicipalityListPath(m), ...items.getItemsByMunicipality(m.id).map((i) => `${base}${i.id}/`)];
      for (const url of pages) {
        const file = path.join(OUT, url, "index.html");
        if (!existsSync(file)) {
          problems.push(`${url}: ファイルがない`);
          continue;
        }
        const html = readFileSync(file, "utf8");
        const aside = html.match(/<aside[\s\S]*?<\/aside>/)?.[0] ?? "";
        if (!aside.includes(`href="${base}">${m.name}トップ</a>`)) problems.push(`${url}: メニューの現在の地域が${m.name}でない`);
        if (!aside.includes(`href="${getMunicipalityListPath(m)}"`)) problems.push(`${url}: メニューの品目一覧が${m.name}でない`);
        for (const other of getPublishedMunicipalities().filter((o) => o.id !== m.id)) {
          if (aside.includes(`href="${getMunicipalityPath(other)}"`)) problems.push(`${url}: メニューに${other.name}`);
        }
        const footer = html.match(/<footer[\s\S]*?<\/footer>/)?.[0] ?? "";
        const prefecture = getPrefectureById(m.prefecture_id);
        if (!footer.includes(`href="${base}">${m.name}</a>`)) problems.push(`${url}: フッターの地域が${m.name}でない`);
        if (!footer.includes(`href="/${m.prefecture_id}/">${prefecture.name}</a>`)) problems.push(`${url}: フッターの都道府県が${prefecture.name}でない`);
        for (const other of getPublishedMunicipalities().filter((o) => o.id !== m.id)) {
          if (footer.includes(`href="${getMunicipalityPath(other)}"`)) problems.push(`${url}: フッターに${other.name}`);
        }
        // 既定の地域(layout)に加えて、表示中の自治体の検索先がページのデータに入っている
        const targets = html.match(new RegExp(`\\\\"target\\\\":\\{\\\\"municipalityId\\\\":\\\\"${m.id}\\\\"`, "g")) ?? [];
        const expected = m.id === DEFAULT_MUNICIPALITY_ID ? 2 : 1;
        if (targets.length < expected) problems.push(`${url}: 検索欄の自治体(${m.id})が渡されていない`);
      }
    }
    assert.deepEqual(problems, [], listOf(problems));
  });

  test("ビルド後: 全ページで <main> とフッターが1つずつ、body 直下に header → main → footer の順", { skip: !hasBuild && "out/ がない" }, () => {
    const problems = [];
    for (const rel of listHtml()) {
      const html = readFileSync(path.join(OUT, rel), "utf8");
      const mains = html.match(/<main\b/g)?.length ?? 0;
      const footers = html.match(/<footer\b/g)?.length ?? 0;
      const order = html.indexOf("<header") < html.indexOf("<main") && html.indexOf("</main>") < html.indexOf("<footer");
      if (mains !== 1 || footers !== 1 || !order) problems.push(`${rel}: main${mains} footer${footers} 順序${order}`);
    }
    assert.deepEqual(problems, [], listOf(problems));
  });

  test("ビルド後: 検索ページだけが ?m= の保留の印を付け、地域のリンクに静的な印がある", { skip: !hasBuild && "out/ がない" }, () => {
    const searchHtml = readFileSync(path.join(OUT, "search/index.html"), "utf8");
    const script = searchHtml.match(/<script>\(function\(\)\{[^<]*data-region-pending[^<]*<\/script>/)?.[0];
    assert.ok(script, "保留のスクリプトがない");
    assert.ok(script.includes(`m!==${JSON.stringify(DEFAULT_MUNICIPALITY_ID)}`), "既定の地域と比べていない");
    assert.ok(searchHtml.indexOf(script) < searchHtml.indexOf("<main"), "スクリプトが本文より後にある");
    const staticLinks = searchHtml.match(/data-region-links="static"/g)?.length ?? 0;
    assert.ok(staticLinks >= 4, `地域のリンクの印が足りない(${staticLinks})`);
    const others = listHtml().filter((rel) => rel !== "search/index.html" && readFileSync(path.join(OUT, rel), "utf8").includes('setAttribute("data-region-pending"'));
    assert.deepEqual(others, []);
  });
});
