// 検索機能の共通テスト。特定の語の結果ではなく、全自治体・全品目で成り立つべき性質を検査する。
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { getMunicipalities, items, search, ruleChange, checkDates, listOf } from "../helpers.mjs";

const toKatakana = (s) => s.replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));
const toFullWidth = (s) => s.replace(/[!-~]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0xfee0));

test("空文字・空白だけの検索は0件", () => {
  for (const q of ["", " ", "　", "\t"]) assert.equal(search.searchItems(q, ruleChange.todayInJapan()).length, 0, JSON.stringify(q));
});

test("どの品目にも当たらない語は0件", () => {
  assert.equal(search.searchItems("ぬぬぬぬぬ", ruleChange.todayInJapan()).length, 0);
});

for (const m of getMunicipalities()) {
  const published = items.getItemsByMunicipality(m.id);
  for (const d of checkDates(m.id)) {
    describe(`検索: ${m.name} ${d}`, () => {
      test("全公開品目が、品目名と各別名の検索で見つかる", () => {
        const miss = [];
        for (const i of published) for (const w of [i.name, ...i.aliases]) if (!search.searchItems(w, d).some((r) => r.item.id === i.id && r.item.municipality_id === m.id)) miss.push(`${w}→${i.id}`);
        assert.equal(miss.length, 0, listOf(miss));
      });

      test("ひらがな・カタカナ、全角・半角、前後の空白の違いで結果が変わらない", () => {
        const bad = [];
        for (const i of published) {
          const base = search.searchItems(i.name, d).map((r) => r.item.id).join();
          for (const v of [toKatakana(i.name), toFullWidth(i.name), ` ${i.name} `]) if (search.searchItems(v, d).map((r) => r.item.id).join() !== base) bad.push(`${i.name}:「${v}」`);
        }
        assert.equal(bad.length, 0, listOf(bad));
      });

      test("1文字の品目名・別名は完全一致でだけ当たる", () => {
        const bad = [];
        for (const i of published) for (const w of [i.name, ...i.aliases]) {
          if (Array.from(search.normalizeQuery(w)).length !== 1) continue;
          if (search.searchItems(`${w}ぬ`, d).some((r) => r.item.id === i.id)) bad.push(`${w}ぬ→${i.id}`);
        }
        assert.equal(bad.length, 0, listOf(bad));
      });

      test("検索結果・検索候補・品目ページの分別が一致し、リンク先が自治体のURL配下", () => {
        const suggestions = search.getSuggestionIndex(d);
        const bad = [];
        for (const i of published) {
          const e = ruleChange.resolveItem(i, d);
          const s = suggestions.find((x) => x.id === i.id && x.href.includes(`/${m.id}/`));
          const r = search.searchItems(i.name, d).find((x) => x.item.id === i.id);
          const path = items.getItemPath(i, m);
          if (!s || !r || s.disposalMethod !== e.disposal_method || r.item.disposal_method !== e.disposal_method || r.category?.id !== e.category || r.href !== path || s.href !== path || !path.startsWith(`/${m.prefecture_id}/${m.id}/`)) bad.push(i.id);
        }
        assert.equal(bad.length, 0, listOf(bad));
      });

      test("下書き(draft)の品目は検索・検索候補に出ない", () => {
        const drafts = items.getAllItems().filter((i) => i.municipality_id === m.id && i.data_status !== "verified");
        const ids = new Set(search.getSuggestionIndex(d).map((s) => s.id));
        const leaked = drafts.filter((i) => search.searchItems(i.name, d).some((r) => r.item.id === i.id) || ids.has(i.id));
        assert.equal(leaked.length, 0, listOf(leaked.map((i) => i.id)));
      });
    });
  }
}
