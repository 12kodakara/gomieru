// 同意管理(基本同意モード): 許可か対象外を確認できたときだけ計測し、拒否・撤回・不明では送らないこと。
// 同意管理の画面(CMP)と window は模したもの。本物のCMPやGA4には接続しない。
import assert from "node:assert/strict";
import { test } from "node:test";
import { createAnalytics } from "../../../src/lib/analytics.ts";
import { createConsent, CONSENT_KEY, CONSENT_TTL_MS } from "../../../src/lib/consent.ts";

const ID = "G-TEST000000";
const ORIGIN = "https://gomieru.jp";
const [UNKNOWN, GRANTED, DENIED, NOT_APPLICABLE, NOT_CONFIGURED] = [0, 1, 2, 3, 4];

function setup(url = `${ORIGIN}/`, { storage = new Map(), clock = { t: 1_000_000 } } = {}) {
  const cookies = new Map();
  const deleted = [];
  const timers = [];
  const listeners = [];
  let status;
  const win = {
    scripts: [],
    storage,
    cookies,
    deleted,
    location: new URL(url),
    localStorage: { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v) },
    document: {
      referrer: "",
      createElement: () => ({}),
      head: { appendChild: (node) => win.scripts.push(node) },
      get cookie() {
        return [...cookies].map(([k, v]) => `${k}=${v}`).join("; ");
      },
      set cookie(value) {
        const name = value.split("=")[0];
        if (/max-age=0/.test(value)) {
          cookies.delete(name);
          deleted.push(value);
        }
      },
    },
    setInterval: (fn) => timers.push(fn),
    addEventListener: (type, fn) => listeners.push(fn),
    go: (next) => (win.location = new URL(next, ORIGIN)),
    tick: () => timers.forEach((fn) => fn()),
    // CMPの状態が届く(または変わる)
    cmp(analytics, ads = analytics) {
      status = { analyticsStoragePurposeConsentStatus: analytics, adStoragePurposeConsentStatus: ads };
      win.googlefc.getGoogleConsentModeValues = () => status;
      for (const entry of win.googlefc.callbackQueue ?? []) entry.CONSENT_MODE_DATA_READY?.();
      win.tick();
    },
    revoked: 0,
  };
  // 本物と同じく、関数は積んだ時点で実行し、通知の登録は状態が届くまで残る
  const queue = [];
  queue.push = (entry) => (typeof entry === "function" ? entry() : Array.prototype.push.call(queue, entry));
  win.googlefc = { callbackQueue: queue, showRevocationMessage: () => win.revoked++ };
  // TCFの通知(同意の画面の表示・選択)
  let tcf;
  win.__tcfapi = (command, version, callback) => (tcf = callback);
  win.ui = (eventStatus) => {
    for (const entry of win.googlefc.callbackQueue) entry.CONSENT_API_READY?.();
    tcf({ eventStatus });
    win.tick();
  };
  const consent = createConsent(() => win, () => clock.t);
  const analytics = createAnalytics(ID, () => win, consent);
  return { win, consent, analytics, storage, clock };
}

const commands = (win) => (win.dataLayer ?? []).map((args) => Array.from(args));
const names = (win) => commands(win).filter((c) => c[0] === "event").map((c) => c[1]);
const disabled = (win) => win[`ga-disable-${ID}`] === true;

test("同意の状態が届くまで読み込まず、許可・対象外が確認できたら、そのページの分だけ1回送る", () => {
  for (const status of [GRANTED, NOT_APPLICABLE]) {
    const { win, analytics } = setup();
    analytics.syncPage();
    analytics.trackSearchResults({ municipalityId: "fukuoka-city", resultCount: 0 });
    assert.equal(win.scripts.length, 0);
    assert.equal(win.dataLayer, undefined);
    win.cmp(status);
    win.tick();
    analytics.syncPage();
    assert.equal(win.scripts.length, 1);
    assert.deepEqual(names(win), ["page_view", "view_search_results"]);
    assert.deepEqual(commands(win)[0].slice(0, 2), ["consent", "default"]);
    assert.equal(commands(win)[0][2].ad_storage, "denied");
  }
});

test("拒否・未設定・不明・状態を取得できない場合は、読み込まず何も送らない", () => {
  for (const status of [DENIED, NOT_CONFIGURED, UNKNOWN, undefined]) {
    const { win, analytics } = setup();
    analytics.syncPage();
    if (status !== undefined) win.cmp(status);
    analytics.trackSelect("related", "/fukuoka/fukuoka-city/pet-bottle/");
    win.tick();
    assert.equal(win.scripts.length, 0, String(status));
    assert.equal(win.dataLayer, undefined, String(status));
  }
  // CMPの関数が例外を出しても、対象外とはみなさない
  const { win, analytics } = setup();
  analytics.syncPage();
  win.cmp(GRANTED);
  const other = setup();
  other.analytics.syncPage();
  other.win.cmp(GRANTED);
  assert.equal(other.win.scripts.length, 1);
  const broken = setup();
  broken.win.googlefc.getGoogleConsentModeValues = () => {
    throw new Error("x");
  };
  broken.analytics.syncPage();
  for (const entry of broken.win.googlefc.callbackQueue) entry.CONSENT_MODE_DATA_READY?.();
  broken.win.tick();
  assert.equal(broken.win.scripts.length, 0);
});

test("撤回: すぐに送信を止め、解析のCookieだけを削除し、同じページでは再開しない", () => {
  const { win, consent, analytics, storage } = setup();
  analytics.syncPage();
  win.cmp(GRANTED);
  for (const name of ["_ga", "_ga_TEST", "__gads"]) win.cookies.set(name, "1");
  assert.equal(consent.applies(), true);
  consent.revoke();
  assert.equal(win.revoked, 1);
  assert.ok(disabled(win));
  assert.deepEqual([...win.cookies.keys()], ["__gads"]);
  assert.ok(win.deleted.some((c) => c.includes("domain=.gomieru.jp")));
  assert.equal(JSON.parse(storage.get(CONSENT_KEY)).ok, false);
  const before = names(win).length;
  win.go("/about/");
  analytics.syncPage();
  analytics.trackSelect("related", "/fukuoka/fukuoka-city/pet-bottle/");
  win.cmp(GRANTED);
  assert.equal(names(win).length, before);
  assert.ok(disabled(win));
  const update = commands(win).filter((c) => c[0] === "consent" && c[1] === "update").at(-1);
  assert.equal(update[2].analytics_storage, "denied");
});

test("同意の画面で拒否に変わった場合も止め、許可し直せば次のページから再開する", () => {
  const { win, analytics } = setup();
  analytics.syncPage();
  win.cmp(GRANTED);
  win.cmp(DENIED);
  assert.ok(disabled(win));
  const before = names(win).length;
  win.go("/about/");
  analytics.syncPage();
  assert.equal(names(win).length, before);
  win.cmp(GRANTED);
  assert.ok(!disabled(win));
  assert.equal(names(win).length, before + 1);
  assert.equal(win.scripts.length, 1);
});

test("対象外の地域では、同意の設定の入口を出さない", () => {
  const { win, consent } = setup();
  assert.equal(consent.applies(), false);
  consent.subscribe(() => {});
  win.cmp(NOT_APPLICABLE);
  assert.equal(consent.applies(), false);
  win.cmp(DENIED);
  assert.equal(consent.applies(), true);
});

test("検索結果ページは、ほかのページで確認した状態だけを使う", () => {
  const search = `${ORIGIN}/search/?q=x`;
  // 直接アクセス(確認した状態がない)
  const direct = setup(search);
  direct.analytics.syncPage();
  direct.win.tick();
  assert.equal(direct.win.scripts.length, 0);
  assert.equal(direct.win.googlefc.callbackQueue.length, 0);

  for (const [status, sends] of [[GRANTED, true], [NOT_APPLICABLE, true], [DENIED, false]]) {
    const shared = { storage: new Map(), clock: { t: 1_000_000 } };
    const page = setup(`${ORIGIN}/`, shared);
    page.analytics.syncPage();
    page.win.cmp(status);
    const next = setup(search, shared);
    next.analytics.syncPage();
    assert.equal(next.win.scripts.length, sends ? 1 : 0, String(status));
  }

  // 古い状態は使わない
  const shared = { storage: new Map(), clock: { t: 1_000_000 } };
  const page = setup(`${ORIGIN}/`, shared);
  page.analytics.syncPage();
  page.win.cmp(GRANTED);
  shared.clock.t += CONSENT_TTL_MS;
  const late = setup(search, shared);
  late.analytics.syncPage();
  assert.equal(late.win.scripts.length, 0);
});

test("ほかのタブで撤回したら、開いている検索ページと通常のページも止まる", () => {
  const shared = { storage: new Map(), clock: { t: 1_000_000 } };
  const a = setup(`${ORIGIN}/`, shared);
  const b = setup(`${ORIGIN}/`, shared);
  for (const tab of [a, b]) {
    tab.analytics.syncPage();
    tab.win.cmp(GRANTED);
  }
  const s = setup(`${ORIGIN}/search/?q=x`, shared);
  s.analytics.syncPage();
  shared.clock.t += 1000;
  a.consent.revoke();
  b.win.tick();
  s.win.tick();
  assert.ok(disabled(b.win));
  assert.ok(disabled(s.win));
});

test("同じ状態の確認では保存し直さない(タブ間で通知が繰り返されない)", () => {
  const { win, analytics, storage, clock } = setup();
  analytics.syncPage();
  win.cmp(GRANTED);
  const first = storage.get(CONSENT_KEY);
  clock.t += 30_000;
  win.tick();
  assert.equal(storage.get(CONSENT_KEY), first);
  clock.t += 30_000;
  win.tick();
  assert.notEqual(storage.get(CONSENT_KEY), first);
});

test("Google側の入口で撤回して選び直す前に検索ページへ移っても、以前の許可を使わない", () => {
  const reopen = {
    記録が消えて状態が不明: (win) => win.cmp(UNKNOWN),
    同意の画面が表示中: (win) => win.ui("cmpuishown"),
  };
  for (const [name, open] of Object.entries(reopen)) {
    const shared = { storage: new Map(), clock: { t: 1_000_000 } };
    const page = setup(`${ORIGIN}/`, shared);
    page.analytics.syncPage();
    page.win.cmp(GRANTED);
    shared.clock.t += 1000;
    open(page.win);
    assert.ok(disabled(page.win), name);
    const search = setup(`${ORIGIN}/search/?q=x`, shared);
    search.analytics.syncPage();
    assert.equal(search.win.scripts.length, 0, name);
  }
});

test("同じページで選び直して許可したら再開する(時間が進んでいても)", () => {
  const { win, analytics, storage, clock } = setup();
  analytics.syncPage();
  win.cmp(GRANTED);
  for (const status of [DENIED, UNKNOWN]) {
    clock.t += 1000;
    win.cmp(status);
    assert.ok(disabled(win), String(status));
    clock.t += 1000;
    win.cmp(GRANTED);
    assert.ok(!disabled(win), String(status));
    assert.equal(JSON.parse(storage.get(CONSENT_KEY)).ok, true);
  }
  clock.t += 1000;
  win.ui("cmpuishown");
  clock.t += 1000;
  win.ui("useractioncomplete");
  assert.ok(!disabled(win));
});

test("状態が届く前のページを開いても、確認済みの許可は消さない", () => {
  const shared = { storage: new Map(), clock: { t: 1_000_000 } };
  const first = setup(`${ORIGIN}/`, shared);
  first.analytics.syncPage();
  first.win.cmp(GRANTED);
  shared.clock.t += 1000;
  const loading = setup(`${ORIGIN}/about/`, shared);
  loading.analytics.syncPage();
  loading.win.tick();
  assert.equal(JSON.parse(shared.storage.get(CONSENT_KEY)).ok, true);
});
