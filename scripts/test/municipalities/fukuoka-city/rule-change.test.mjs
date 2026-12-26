// 福岡市のプラスチック分別収集(2027年2月1日開始)の切替を検査する。件数は固定せず、データから導く。
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { ROOT, getMunicipalityById, items, ruleChange, readMunicipalityData, listOf } from "../../helpers.mjs";

const M = "fukuoka-city";
const m = getMunicipalityById(M);
const file = readMunicipalityData("rule-changes", M);
const NEW = file.effective_from;
const OLD = ruleChange.getLastDayBefore(NEW);
const raw = readMunicipalityData("items", M).filter((i) => i.data_status === "verified");
const published = items.getItemsByMunicipality(M);
const KEYS = ["category", "disposal_method", "conditions", "description", "steps", "notes"];
const same = (a, b) => KEYS.every((k) => JSON.stringify(a[k]) === JSON.stringify(b[k]));
const kind = (i) => i.rule_change?.kind;

test("施行日は2027年2月1日で、前日は1月31日", () => {
  assert.equal(NEW, "2027-02-01");
  assert.equal(OLD, "2027-01-31");
});

test("日本時間の日付境界: 1月31日23:59:59までは施行前、2月1日0:00から施行後", () => {
  assert.equal(ruleChange.todayInJapan(new Date("2027-01-31T14:59:59Z")), OLD);
  assert.equal(ruleChange.todayInJapan(new Date("2027-01-31T15:00:00Z")), NEW);
  assert.equal(ruleChange.isInEffect(NEW, OLD), false);
  assert.equal(ruleChange.isInEffect(NEW, NEW), true);
});

test("施行前は、全品目が元データのまま表示される", () => {
  const bad = published.filter((i) => !same(ruleChange.resolveItem(i, OLD), raw.find((r) => r.id === i.id)));
  assert.equal(bad.length, 0, listOf(bad.map((i) => i.id)));
});

test("分別が変わる品目(changed)は、施行後に内容が切り替わり「プラスチック」の案内になる", () => {
  const changed = published.filter((i) => kind(i) === "changed");
  assert.ok(changed.length > 0);
  const bad = changed.filter((i) => { const e = ruleChange.resolveItem(i, NEW); return same(e, i) || !/プラスチック/.test(JSON.stringify(KEYS.map((k) => e[k]))); });
  assert.equal(bad.length, 0, listOf(bad.map((i) => i.id)));
});

test("判定保留(undetermined)・対象外(excluded)・制度変更なしの品目は、施行後も分別が変わらない", () => {
  const others = published.filter((i) => kind(i) !== "changed");
  assert.ok(published.some((i) => kind(i) === "undetermined"), "判定保留の品目がデータにある");
  const bad = others.filter((i) => !same(ruleChange.resolveItem(i, NEW), i));
  assert.equal(bad.length, 0, listOf(bad.map((i) => i.id)));
});

test("判定保留の品目は、施行後も「プラスチック」区分に入らない", () => {
  const ids = new Set(items.getItemsByCategoryOn(M, "plastic", NEW).map((i) => i.id));
  const bad = published.filter((i) => kind(i) === "undetermined" && ids.has(i.id));
  assert.equal(bad.length, 0, listOf(bad.map((i) => i.id)));
});

test("「プラスチック」区分は施行前は表示されず、施行後に追加される", () => {
  const before = ruleChange.getActiveCategories(m, OLD).map((c) => c.id);
  const after = ruleChange.getActiveCategories(m, NEW).map((c) => c.id);
  assert.ok(!before.includes("plastic") && after.includes("plastic"));
  assert.deepEqual(after.filter((c) => c !== "plastic"), before);
  assert.equal(items.getItemsByCategoryOn(M, "plastic", OLD).length, 0);
  assert.ok(items.getItemsByCategoryOn(M, "plastic", NEW).length > 0);
});

test("施行後の「プラスチック」区分の品目は、すべて changed の品目", () => {
  const bad = items.getItemsByCategoryOn(M, "plastic", NEW).filter((i) => kind(i) !== "changed");
  assert.equal(bad.length, 0, listOf(bad.map((i) => i.id)));
});

// ブラウザ側の切り替え経路。静的HTMLはビルド日で固定されるため、閲覧時点の日本の日付で切り替わることを確かめる。
// (時刻は固定値で検査する。実時間で進む時計を使うと、比較の途中で施行日の0時を越えて結果が揺れる)
const readSrc = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");

test("ブラウザ側の日付: ハイドレーション時はビルド日、その後は閲覧時点の日本の日付(todayInJapan)を使う", () => {
  const src = readSrc("src/components/JapanDateProvider.tsx");
  assert.match(src, /useSyncExternalStore\(\s*subscribe,\s*\(\) => todayInJapan\(\),\s*\(\) => buildDate,?\s*\)/);
  assert.match(readSrc("src/app/layout.tsx"), /<JapanDateProvider buildDate=\{todayInJapan\(\)\}>/);
});

test("日付で表示を変えるクライアント部品は useJapanToday だけを使い、独自に日付を求めない", () => {
  const dir = path.join(ROOT, "src");
  const files = fs.readdirSync(dir, { recursive: true }).map(String).filter((f) => /\.tsx?$/.test(f)).map((f) => path.join(dir, f));
  const client = files.filter((f) => /^\s*["']use client["']/.test(fs.readFileSync(f, "utf8")));
  const own = client.filter((f) => !f.endsWith("JapanDateProvider.tsx")).filter((f) => /todayInJapan\(|new Date\(\s*\)|Date\.now\(/.test(fs.readFileSync(f, "utf8")));
  assert.deepEqual(own.map((f) => path.relative(ROOT, f)), []);
  const users = client.filter((f) => /useJapanToday\(\)/.test(fs.readFileSync(f, "utf8")));
  assert.ok(users.length >= 5, `useJapanToday を使う部品: ${users.length}`);
});
