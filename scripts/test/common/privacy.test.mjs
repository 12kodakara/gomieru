// 検索欄に誤って入力された個人情報を外部に渡さないこと。値はすべて架空。
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { describe, test } from "node:test";
import { isSearchPath, removePersonalInfo } from "../../../src/lib/privacy.ts";
import { OUT, hasBuild, listHtml, getMunicipalities, items } from "../helpers.mjs";

const PII = [
  "taro@example.com",
  "ＴＡＲＯ＠ｅｘａｍｐｌｅ．ｃｏｍ",
  "taro%40example.com",
  "taro%2540example.com",
  "taro @ example.com",
  "090-0000-0000",
  "09000000000",
  "０９０－００００－００００",
  "090ー0000ー0000",
  "090 0000 0000",
  "(03) 0000-0000",
  "0942-00-0000",
  "+81 90 0000 0000",
  "090\u200b-0000-0000",
  "〒810-0000",
  "810-0000",
  "1234 5678 9012 3456",
  "https://example.com/u/taro",
];

test("メールアドレス・電話番号などは、表記が違っても取り除く", () => {
  for (const value of PII) {
    for (const input of [value, `テレビ ${value}`, `${value}の捨て方`]) {
      const out = removePersonalInfo(input).normalize("NFKC");
      assert.doesNotMatch(out, /@|%40|example|\d{3,}/i, `残った: ${input} → ${out}`);
    }
  }
  assert.equal(removePersonalInfo("テレビ 090-0000-0000"), "テレビ");
});

test("登録済みの品目名・alias・型番や寸法は変えない", () => {
  const words = [];
  for (const m of getMunicipalities()) for (const i of items.getItemsByMunicipality(m.id)) words.push(i.name, ...(i.aliases ?? []));
  words.push("単3電池", "CR2032", "18650", "PSE-123-4567", "2L ペットボトル", "1800ml", "30×40×50", "100円ライター", "2027年2月1日", "iPhone 15", "ＵＳＢ充電式ライター");
  assert.ok(words.length > 400);
  assert.deepEqual(words.filter((w) => removePersonalInfo(w) !== w), []);
});

test("検索結果ページの判定", () => {
  for (const p of ["/search", "/search/"]) assert.ok(isSearchPath(p), p);
  for (const p of ["/", "/search-index/x.json", "/fukuoka/fukuoka-city/list/"]) assert.ok(!isSearchPath(p), p);
});

describe("ビルド結果", { skip: hasBuild ? false : "out/ がありません" }, () => {
  const read = () => fs.readFileSync(path.join(OUT, "search/index.html"), "utf8");

  test("検索結果ページには広告コードも広告への事前接続もなく、参照元はサイトの先頭だけ", () => {
    const html = read();
    assert.doesNotMatch(html, /<(script|link)[^>]*(adsbygoogle|googlesyndication|doubleclick|fundingchoices)/);
    assert.match(html, /<meta name="referrer" content="origin"/);
    const others = listHtml().filter((f) => f !== "search/index.html" && /<meta name="referrer"/.test(fs.readFileSync(path.join(OUT, f), "utf8")));
    assert.deepEqual(others, []);
  });

  test("ページ内のスクリプトがURLの個人情報を取り除き、通常の検索URLは変えない", () => {
    const script = [...read().matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).find((s) => s.includes("replaceState") && s.includes("NFKC") && !s.includes("__next_f"));
    assert.ok(script, "URLを整えるスクリプトがない");
    const run = (href) => {
      let replaced;
      const window = { location: { href }, history: { state: null, replaceState: (s, t, url) => (replaced = url) } };
      vm.runInNewContext(script, { window, URL, URLSearchParams, decodeURIComponent });
      return replaced;
    };
    const base = "https://gomieru.jp/search/";
    const q = encodeURIComponent;
    assert.equal(run(`${base}?q=${q("テレビ")}&m=fukuoka-city`), undefined);
    assert.equal(run(base), undefined);
    assert.equal(run(`${base}?q=${q("テレビ 090-0000-0000")}&m=fukuoka-city`), `/search/?q=${q("テレビ")}&m=fukuoka-city`);
    assert.equal(run(`${base}?q=${q("taro@example.com")}`), "/search/");
    assert.equal(run(`${base}?q=a&email=taro%40example.com`), "/search/?q=a");
    assert.equal(run(`${base}?taro@example.com`), "/search/");
    assert.equal(run(`${base}?q=a#090-0000-0000`), "/search/?q=a");
  });
});
