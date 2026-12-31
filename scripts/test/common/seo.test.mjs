// SEO・公開設定の検査。ビルド結果(out/)を対象にする(先に npm run build が必要)。
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, statSync } from "node:fs";
import path from "node:path";
import { OUT, hasBuild, listHtml, listOf, getMunicipalities, items, SITE_URL } from "../helpers.mjs";

// 維持すべきAdSenseのパブリッシャーID(変更する場合はこの値も意図して更新する)。
const ADSENSE_CLIENT = "ca-pub-7076920165915227";
// 検索結果ページ・404ページは noindex で、sitemapに載せない。
const NOINDEX = ["404.html", "404/index.html", "_not-found/index.html", "search/index.html"];

describe("SEO・公開設定(out/)", { skip: hasBuild ? false : "out/ がありません。npm run build の後に実行してください" }, () => {
  const read = (f) => readFileSync(path.join(OUT, f), "utf8");
  const pages = hasBuild ? listHtml() : [];
  const urlOf = (f) => `${SITE_URL}/${f.replace(/index\.html$/, "")}`;
  const fileOf = (url) => { const p = url.replace(SITE_URL, "").replace(/^\//, ""); return p === "" ? "index.html" : `${p.replace(/\/$/, "")}/index.html`; };
  const sitemap = hasBuild ? [...read("sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]) : [];
  const indexable = pages.filter((f) => !NOINDEX.includes(f));
  const head = (f) => { const h = read(f); return {
    title: h.match(/<title>([^<]*)<\/title>/)?.[1],
    description: h.match(/<meta name="description" content="([^"]*)"/)?.[1],
    canonical: h.match(/<link rel="canonical" href="([^"]*)"/)?.[1],
    noindex: /<meta name="robots" content="[^"]*noindex/.test(h),
    ld: [...h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => m[1]),
    ads: h.includes(`adsbygoogle.js?client=${ADSENSE_CLIENT}`),
  }; };

  test("全公開品目のページがある(ない場合はout/が古い可能性があるため再ビルドする)", () => {
    for (const m of getMunicipalities()) for (const i of items.getItemsByMunicipality(m.id))
      assert.ok(existsSync(path.join(OUT, m.prefecture_id, m.id, i.id, "index.html")), `品目ページがない: ${i.id}(再ビルドが必要な可能性)`);
  });

  test("sitemapのURLはすべて実在し、重複がない", () => {
    assert.ok(sitemap.length > 0);
    assert.equal(new Set(sitemap).size, sitemap.length);
    assert.deepEqual(sitemap.filter((u) => !existsSync(path.join(OUT, fileOf(u)))), []);
  });

  test("公開対象ページ(noindex以外)とsitemapが過不足なく一致する", () => {
    const inMap = new Set(sitemap.map(fileOf));
    assert.equal(listOf(indexable.filter((f) => !inMap.has(f))), "", "sitemapにないページ");
    assert.equal(listOf([...inMap].filter((f) => !indexable.includes(f))), "", "sitemapにあるがページがない/noindex");
  });

  test("下書き(draft)の品目ページは生成されていない", () => {
    const drafts = items.getAllItems().filter((i) => i.data_status !== "verified");
    const leaked = drafts.filter((i) => { const m = getMunicipalities().find((x) => x.id === i.municipality_id); return m && existsSync(path.join(OUT, m.prefecture_id, m.id, i.id)); });
    assert.equal(leaked.length, 0, listOf(leaked.map((i) => i.id)));
  });

  test("公開ページのcanonicalは自身のURLを指す", () => {
    const bad = indexable.filter((f) => head(f).canonical !== urlOf(f));
    assert.equal(bad.length, 0, listOf(bad.map((f) => `${f}:${head(f).canonical}`)));
  });

  test("公開ページのtitle・descriptionがあり、titleは重複しない", () => {
    const seen = new Map(); const bad = [];
    for (const f of indexable) { const h = head(f); if (!h.title?.trim() || !h.description?.trim()) bad.push(`${f}:空`); else if (seen.has(h.title)) bad.push(`${f}=${seen.get(h.title)}`); else seen.set(h.title, f); }
    assert.equal(bad.length, 0, listOf(bad));
  });

  test("noindex は検索結果・404ページだけで、それらはnoindexになっている", () => {
    assert.equal(listOf(indexable.filter((f) => head(f).noindex)), "", "意図しないnoindex");
    assert.equal(listOf(NOINDEX.filter((f) => pages.includes(f) && !head(f).noindex)), "", "noindexになっていない");
  });

  test("構造化データはJSONとして読め、トップページに検索のSearchActionがある", () => {
    const bad = [];
    for (const f of pages) for (const s of head(f).ld) { try { JSON.parse(s); } catch { bad.push(f); } }
    assert.equal(bad.length, 0, listOf(bad));
    const top = head("index.html").ld.map((s) => JSON.parse(s)).find((j) => j["@type"] === "WebSite");
    assert.equal(top?.potentialAction?.target?.urlTemplate, `${SITE_URL}/search/?q={search_term_string}`);
  });

  test("検索結果ページ以外の全ページにAdSenseコード(パブリッシャーID)がある", () => {
    assert.equal(listOf(pages.filter((f) => f !== "search/index.html" && !head(f).ads)), "");
  });

  test("ads.txt がパブリッシャーIDと一致する", () => {
    const line = read("ads.txt").trim();
    assert.equal(line, `google.com, ${ADSENSE_CLIENT.replace("ca-", "")}, DIRECT, f08c47fec0942fa0`);
  });

  test("robots.txt は全体を許可し、検索結果を除外し、sitemapを示す", () => {
    const r = read("robots.txt");
    assert.match(r, /User-Agent: \*/i);
    assert.match(r, /Allow: \//);
    assert.match(r, /Disallow: \/search/);
    assert.ok(r.includes(`Sitemap: ${SITE_URL}/sitemap.xml`));
  });

  test("サイト内リンクのリンク切れがない", () => {
    const exists = (href) => { const p = href.split(/[?#]/)[0]; if (p === "/") return true; const f = path.join(OUT, p); return existsSync(f) && (statSync(f).isFile() || existsSync(path.join(f, "index.html"))); };
    const broken = new Set();
    for (const f of pages) for (const m of read(f).matchAll(/href="(\/[^"]*)"/g)) if (!m[1].startsWith("/_next") && !exists(m[1])) broken.add(`${m[1]}(${f})`);
    assert.equal(listOf(broken), "");
  });
});
