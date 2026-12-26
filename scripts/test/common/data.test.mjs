// 品目データの整合性(全自治体共通)。自治体ごとに src/data 以下のファイルを検査する。
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { getMunicipalities, items, search, getMunicipalityRules, validateItems, readMunicipalityData, listOf, checkDates, ruleChange } from "../helpers.mjs";

const { getMunicipalityProfile } = await import("@/lib/municipalityProfile");

const isDate = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const isUrl = (v) => { try { const u = new URL(v); return u.protocol === "https:" || u.protocol === "http:"; } catch { return false; } };

test("validateItems(既存のビルド時検証)で問題がない", () => {
  const issues = validateItems(items.getAllItems());
  assert.equal(issues.length, 0, JSON.stringify(issues.slice(0, 10)));
});

for (const m of getMunicipalities()) {
  describe(`品目データ: ${m.name}(${m.id})`, () => {
    const raw = readMunicipalityData("items", m.id) ?? [];
    const published = items.getItemsByMunicipality(m.id);
    const categoryIds = new Set(m.categories.map((c) => c.id));
    const byId = new Map(raw.map((i) => [i.id, i]));

    // 公開中の自治体には公開できる品目が必要。未公開の自治体は作成途中のため、品目ファイルがあればよい(空でもよい)。
    // ビルド時の検証(validateMunicipalities.ts)の「公開する自治体の必須項目」と同じ扱い(AREA-04C-5)。
    test("品目データが存在する", () => {
      assert.ok(Array.isArray(readMunicipalityData("items", m.id)), `src/data/items/${m.id}.json がありません`);
      if (getMunicipalityProfile(m.id)?.publication_status === "published") assert.ok(raw.length > 0 && published.length > 0);
    });

    test("品目IDが重複していない", () => {
      const seen = new Set(); const dup = raw.filter((i) => (seen.has(i.id) ? true : (seen.add(i.id), false)));
      assert.equal(dup.length, 0, listOf(dup.map((i) => i.id)));
    });

    test("品目IDはURLに使える形式(英小文字・数字・ハイフン)", () => {
      const bad = raw.filter((i) => !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(i.id));
      assert.equal(bad.length, 0, listOf(bad.map((i) => i.id)));
    });

    test("municipality_id が自治体と一致する(他自治体のデータが混ざっていない)", () => {
      const bad = raw.filter((i) => i.municipality_id !== m.id);
      assert.equal(bad.length, 0, listOf(bad.map((i) => `${i.id}:${i.municipality_id}`)));
    });

    test("公開状態は verified / draft / unverified のいずれかで、verified 以外には理由がある", () => {
      const bad = raw.filter((i) => !["verified", "draft", "unverified"].includes(i.data_status) || (i.data_status !== "verified" && !i.draft_reason));
      assert.equal(bad.length, 0, listOf(bad.map((i) => i.id)));
    });

    test("分別区分が自治体の分類に存在する(制度変更後の区分を含む)", () => {
      const changes = readMunicipalityData("rule-changes", m.id)?.items ?? {};
      const bad = raw.filter((i) => !categoryIds.has(i.category) || (changes[i.id]?.patch?.category && !categoryIds.has(changes[i.id].patch.category)));
      assert.equal(bad.length, 0, listOf(bad.map((i) => `${i.id}:${i.category}`)));
    });

    test("条件別の分別は、条件と分別の両方が書かれている", () => {
      const bad = published.filter((i) => (i.conditions ?? []).some((c) => !c.condition?.trim() || !c.disposal_method?.trim()));
      assert.equal(bad.length, 0, listOf(bad.map((i) => i.id)));
    });

    test("公開品目の出典URL・確認日の形式が正しく、確認日が未来でない", () => {
      const today = ruleChange.todayInJapan();
      const bad = published.filter((i) => {
        const url = items.getItemSourceUrl(i); const at = items.getItemCheckedAt(i);
        const links = i.related_links ?? [];
        return !isUrl(url) || !isDate(at) || at > today || links.some((l) => !l.title?.trim() || !isUrl(l.url));
      });
      assert.equal(bad.length, 0, listOf(bad.map((i) => i.id)));
    });

    // ひらがな・カタカナ違いなど、正規化すると同じになる別名は検索結果に影響しないため対象外(表記の重複だけを検出する)。
    test("1品目の中で別名の表記が重複せず、品目名と同じ表記の別名もない", () => {
      const bad = raw.filter((i) => new Set(i.aliases).size !== i.aliases.length || i.aliases.includes(i.name));
      assert.equal(bad.length, 0, listOf(bad.map((i) => i.id)));
    });

    test("公開品目どうしで、品目名・別名が完全に同じものがない", () => {
      const owner = new Map(); const conflicts = [];
      for (const i of published) for (const w of [i.name, ...i.aliases]) {
        const k = search.normalizeQuery(w);
        if (owner.has(k) && owner.get(k) !== i.id) conflicts.push(`${w}(${owner.get(k)}/${i.id})`); else owner.set(k, i.id);
      }
      assert.equal(conflicts.length, 0, listOf(conflicts));
    });

    test("粗大ごみ料金データは、同じ自治体の品目だけを参照し、料金が正の整数", () => {
      const fees = readMunicipalityData("bulky-waste-fees", m.id)?.items ?? {};
      const bad = Object.entries(fees).filter(([id, f]) => !byId.has(id) || (!f.unlisted && !(f.fees?.length && f.fees.every((x) => Number.isInteger(x.fee) && x.fee > 0))));
      assert.equal(bad.length, 0, listOf(bad.map(([id]) => id)));
    });

    test("制度変更データは、同じ自治体の品目だけを参照し、種類と日付が正しい", () => {
      const file = readMunicipalityData("rule-changes", m.id);
      if (!file) return;
      assert.ok(isDate(file.effective_from), `effective_from: ${file.effective_from}`);
      const bad = Object.entries(file.items).filter(([id, c]) => !byId.has(id) || !["changed", "undetermined", "excluded"].includes(c.kind) || (c.kind === "changed" && !c.patch));
      assert.equal(bad.length, 0, listOf(bad.map(([id]) => id)));
    });

    test("自治体共通ルールが参照する品目IDが存在する", () => {
      const rules = getMunicipalityRules(m.id) ?? {};
      const refs = [];
      const walk = (v, where) => {
        if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${where}[${i}]`));
        else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) {
          if (k === "item_ids" && Array.isArray(x)) x.forEach((id) => refs.push([where, id]));
          else if (k === "item_id" && typeof x === "string") refs.push([where, x]);
          else walk(x, `${where}.${k}`);
        }
      };
      walk(rules, "rules");
      const bad = refs.filter(([, id]) => !items.getItemById(m.id, id));
      assert.equal(bad.length, 0, listOf(bad.map(([w, id]) => `${w}:${id}`)));
    });

    test("関連品目の表示は、同じ自治体の公開品目だけを指す", () => {
      const bad = [];
      for (const i of published) for (const r of items.getRelatedItems(i, 50)) if (r.municipality_id !== m.id || r.data_status !== "verified" || r.id === i.id) bad.push(`${i.id}→${r.id}`);
      assert.equal(bad.length, 0, listOf(bad));
    });

    test("分類ごとの一覧の合計が公開品目数と一致する(検査日すべて)", () => {
      for (const d of checkDates(m.id)) {
        const total = ruleChange.getActiveCategories(m, d).reduce((s, c) => s + items.getItemsByCategoryOn(m.id, c.id, d).length, 0);
        assert.equal(total, published.length, `${d}: 一覧合計${total} / 公開${published.length}`);
      }
    });
  });
}
