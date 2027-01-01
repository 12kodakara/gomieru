// アクセス解析(GA4): 有効化の条件、送る内容に入力した文字が入らないこと、重複しないこと。
// 本番のGA4には接続しない(window は模したもの)。
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { createAnalytics, itemFromHref, parseMeasurementId, safePath, safeReferrer } from "../../../src/lib/analytics.ts";

const ID = "G-TEST000000";
const ORIGIN = "https://gomieru.jp";
// 同意済みの状態(同意の切り替えは consent.test.mjs)
const granted = { state: () => "granted", subscribe: () => () => {} };
const create = (id, getWindow) => createAnalytics(id, getWindow, granted);
// 個人情報を模した架空の入力
const SECRET = "架空太郎 090-0000-0000 taro@example.com";

function fakeWindow(url = `${ORIGIN}/`, referrer = "") {
  const scripts = [];
  const win = {
    scripts,
    location: new URL(url),
    document: {
      referrer,
      createElement: () => ({}),
      head: { appendChild: (node) => scripts.push(node) },
    },
    go: (next) => (win.location = new URL(next, ORIGIN)),
  };
  return win;
}

const commands = (win) => (win.dataLayer ?? []).map((args) => Array.from(args));
const events = (win, name) => commands(win).filter((c) => c[0] === "event" && c[1] === name).map((c) => c[2]);

function assertNoSecret(win) {
  const sent = JSON.stringify([commands(win), win.scripts]);
  for (const part of ["架空", "090-0000", "taro", "?q=", encodeURIComponent("架空")]) {
    assert.ok(!sent.includes(part), `入力した文字が含まれる: ${part}`);
  }
}

test("測定IDがない・形式が違う・本番以外のホストでは何もしない", () => {
  assert.equal(parseMeasurementId(undefined), "");
  assert.equal(parseMeasurementId(""), "");
  assert.equal(parseMeasurementId('G-X"><script>'), "");
  assert.equal(parseMeasurementId(ID), ID);
  const targets = [
    ["", `${ORIGIN}/`],
    [ID, "http://localhost:3000/"],
    [ID, "http://127.0.0.1:8080/"],
    [ID, "https://example.github.io/"],
    [ID, "https://gomieru.jp.example.com/"],
  ];
  for (const [id, url] of targets) {
    const win = fakeWindow(url);
    const a = create(id, () => win);
    a.syncPage();
    a.trackSearchResults({ municipalityId: "fukuoka-city", resultCount: 0 });
    a.trackSelect("related", "/fukuoka/fukuoka-city/pet-bottle/");
    assert.equal(win.dataLayer, undefined, url);
    assert.equal(win.scripts.length, 0, url);
  }
  create(ID, () => undefined).syncPage();
});

test("読み込み: js より前の set で自動送信と広告向けの利用を止め、安全なURLを指定する", () => {
  const win = fakeWindow(`${ORIGIN}/search/?q=${encodeURIComponent(SECRET)}`, `https://www.google.com/search?q=${encodeURIComponent(SECRET)}`);
  create(ID, () => win).syncPage();
  const list = commands(win);
  assert.deepEqual(list.map((c) => c[0]), ["consent", "set", "js", "config", "set", "event"]);
  assert.deepEqual(list[1][1], {
    send_page_view: false,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    page_location: `${ORIGIN}/search/`,
    page_referrer: "https://www.google.com/",
  });
  assert.deepEqual(list[3], ["config", ID]);
  assert.equal(win.scripts.length, 1);
  assert.equal(win.scripts[0].src, `https://www.googletagmanager.com/gtag/js?id=${ID}`);
  assertNoSecret(win);
});

test("ページ表示: 同じURLは1回、タグの読み込みは1回、URLと参照元にクエリを入れない", () => {
  const win = fakeWindow(`${ORIGIN}/`);
  const a = create(ID, () => win);
  a.syncPage();
  a.syncPage();
  win.go("/search/?q=" + encodeURIComponent(SECRET));
  a.syncPage();
  win.go("/search/?q=" + encodeURIComponent("別の語"));
  a.syncPage();
  win.go("/fukuoka/fukuoka-city/pet-bottle/#x");
  a.syncPage();
  assert.equal(win.scripts.length, 1);
  assert.deepEqual(events(win, "page_view"), [
    { page_location: `${ORIGIN}/`, page_referrer: "" },
    { page_location: `${ORIGIN}/search/`, page_referrer: `${ORIGIN}/` },
    { page_location: `${ORIGIN}/search/`, page_referrer: `${ORIGIN}/search/` },
    { page_location: `${ORIGIN}/fukuoka/fukuoka-city/pet-bottle/`, page_referrer: `${ORIGIN}/search/` },
  ]);
  assertNoSecret(win);
});

test("検索結果と選択: 件数・区分・登録済みのIDだけを送る", () => {
  const win = fakeWindow(`${ORIGIN}/search/?q=${encodeURIComponent(SECRET)}`);
  const a = create(ID, () => win);
  a.trackSearchResults({ municipalityId: "fukuoka-city", resultCount: 0 });
  a.trackSearchResults({ municipalityId: "fukuoka-city", resultCount: 1, itemId: "pet-bottle" });
  a.trackSearchResults({ municipalityId: "fukuoka-city", resultCount: 3 });
  a.trackSelect("suggestion", "/fukuoka/fukuoka-city/pet-bottle/");
  a.trackSelect("result", `/search/?q=${SECRET}`); // 品目ページ以外は送らない
  assert.deepEqual(events(win, "view_search_results"), [
    { municipality_id: "fukuoka-city", result_count: 0, result_status: "zero" },
    { municipality_id: "fukuoka-city", result_count: 1, result_status: "single", item_id: "pet-bottle" },
    { municipality_id: "fukuoka-city", result_count: 3, result_status: "multiple" },
  ]);
  assert.deepEqual(events(win, "select_content"), [{ content_type: "suggestion", municipality_id: "fukuoka-city", item_id: "pet-bottle" }]);
  const names = commands(win).map((c) => c[1]);
  assert.ok(names.indexOf("page_view") < names.indexOf("view_search_results"));
  assertNoSecret(win);
});

test("URLの整理", () => {
  assert.equal(safePath("/fukuoka/fukuoka-city/list/"), "/fukuoka/fukuoka-city/list/");
  assert.equal(safePath("/taro@example.com/"), "/(other)/");
  assert.equal(safePath("/%E6%9E%B6/"), "/(other)/");
  assert.equal(safeReferrer("", ORIGIN), "");
  assert.equal(safeReferrer("not a url", ORIGIN), "");
  assert.equal(safeReferrer(`${ORIGIN}/search/?q=x`, ORIGIN), `${ORIGIN}/search/`);
  assert.equal(safeReferrer("https://example.com/a/b?q=x", ORIGIN), "https://example.com/");
  assert.equal(itemFromHref("/fukuoka/fukuoka-city/"), undefined);
});

test("有効化は公開用のワークフローの変数だけ。検証用のCIでは指定しない", () => {
  const read = (f) => fs.readFileSync(new URL(`../../../${f}`, import.meta.url), "utf8");
  assert.match(read(".github/workflows/deploy.yml"), /NEXT_PUBLIC_GA_MEASUREMENT_ID: \$\{\{ vars\.GA_MEASUREMENT_ID \}\}/);
  assert.doesNotMatch(read(".github/workflows/ci.yml"), /GA_MEASUREMENT_ID/);
});
