// 福岡市のプラスチック分別判定(自治体固有機能)の全経路を検査する。
import { test } from "node:test";
import assert from "node:assert/strict";
import { items, getMunicipalityRules, walkChecker, listOf } from "../../helpers.mjs";

const M = "fukuoka-city";
const rules = getMunicipalityRules(M);
const c = rules.plasticSorting.checker;
const questionIds = new Set(c.questions.map((q) => q.id));

// 回答の全組み合わせをたどり、結果に到達した経路を集める。
const paths = [];
const stuck = [];
(function go(answers, depth) {
  if (depth >= 20) { stuck.push(`循環の疑い:${answers.join("")}`); return; }
  const s = walkChecker(c, answers);
  if (s.resultId) { paths.push({ labels: s.steps.map((t) => `${t.question.id}=${t.question.options[t.optionIndex].label}`), res: s.resultId }); return; }
  if (!s.current) { stuck.push(answers.join("")); return; }
  s.current.options.forEach((_, i) => go([...answers, i], depth + 1));
})([], 0);
const verdict = (p) => c.results[p.res].verdict;

test("各選択肢は「次の質問」か「結果」のどちらか一方を指し、参照先が存在する", () => {
  const bad = [];
  for (const q of c.questions) for (const o of q.options) if (!!o.next === !!o.result || (o.next && !questionIds.has(o.next)) || (o.result && !c.results[o.result])) bad.push(`${q.id}:${o.label}`);
  assert.equal(bad.length, 0, listOf(bad));
});

test("どの回答でも途中で止まらず、循環しない", () => assert.equal(stuck.length, 0, listOf(stuck)));

test("全質問・全結果に到達できる", () => {
  const seenQ = new Set(paths.flatMap((p) => p.labels.map((l) => l.split("=")[0])));
  const seenR = new Set(paths.map((p) => p.res));
  assert.deepEqual([...questionIds].filter((q) => !seenQ.has(q)), []);
  assert.deepEqual(Object.keys(c.results).filter((r) => !seenR.has(r)), []);
});

test("「プラスチック」に出せる判定は、全条件を満たす1経路だけ", () => {
  const need = ["battery=入っていない", "pet=いいえ", "material=はい", "size=はい", "thick=いいえ", "scatter=いいえ", "dirt=はい"];
  const ok = paths.filter((p) => verdict(p) === "plastic");
  assert.equal(ok.length, 1, listOf(ok.map((p) => p.labels.join(","))));
  assert.deepEqual(ok[0].labels, need);
});

test("「わからない」を選んだ経路は「プラスチック」の判定にならない", () => {
  const bad = paths.filter((p) => p.labels.some((l) => l.endsWith("わからない")) && verdict(p) === "plastic");
  assert.equal(bad.length, 0);
});

test("電池が入っている経路は、最初の質問で「プラスチック」以外の結果になる", () => {
  const bad = paths.filter((p) => p.labels[0] !== "battery=入っていない" && (verdict(p) === "plastic" || p.labels.length !== 1));
  assert.equal(bad.length, 0, listOf(bad.map((p) => p.labels.join(","))));
});

test("判定結果と電池ガイドが案内する関連品目が、福岡市の公開品目に存在する", () => {
  const ids = [...Object.values(c.results).flatMap((r) => r.item_ids ?? []), ...(rules.batteryDevices?.item_ids ?? [])];
  assert.deepEqual(ids.filter((id) => !items.getItemById(M, id)), []);
});

test("不正な回答では先へ進まず、回答を変えると途中から判定し直せる", () => {
  assert.equal(walkChecker(c, [9]).steps.length, 0);
  assert.equal(walkChecker(c, [9]).current?.id, c.start);
  assert.equal(walkChecker(c, [0, 0, 0]).current?.id, "size");
});
