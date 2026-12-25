// 自治体固有機能の切り分け(features.ts)のテスト(全自治体共通)。
// 架空の自治体(test-city)はテストの中だけで作る。本番データには含めない。
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { getMunicipalities, items, getMunicipalityRules, listOf } from "../helpers.mjs";

const { getItemGuides, getMunicipalityGuides, hasFeature, withoutDisabledRuleChange } = await import("@/lib/features");
const { getMunicipalityFeatureSet } = await import("@/lib/municipalityProfile");
const { validateMunicipalityData, getRegisteredDataSet } = await import("@/lib/validateMunicipalities");

const ALL = ["bulky-waste-guide", "bulky-waste-fees", "home-appliance-recycling", "small-appliance-box",
  "plastic-sorting", "plastic-checker", "battery-devices-guide", "rule-changes"];

// 架空の自治体の品目には、制度変更・料金・共通ルール参照をすべて持たせる(機能が無効なら出ないことを確かめるため)
const fullRules = Object.values(getRegisteredDataSet().rules)[0];
const fakeItem = {
  id: "sofa", name: "ソファー", aliases: [], category: "burnable", municipality_id: "test-city", description: "説明", notes: "",
  data_status: "verified", municipality_rule_refs: ["bulkyWaste", "homeApplianceRecycling", "smallApplianceBox"],
  bulky_fee: { fees: [{ fee: 1000 }] },
  rule_change: { kind: "changed", effective_from: "2027-02-01", before: "a", after: "b", patch: { category: "burnable" } },
};

function allOff(guides) {
  return Object.entries(guides).filter(([, v]) => v !== undefined && v !== false).map(([k]) => k);
}

describe("機能が無効・設定がない・別の自治体の設定では、自治体固有の案内を出さない", () => {
  const cases = [
    ["機能の設定がない", undefined],
    ["機能がすべて無効", { municipalityId: "test-city", features: [] }],
    ["別の自治体(福岡市)の設定を渡した", { municipalityId: "fukuoka-city", features: ALL }],
  ];
  for (const [label, set] of cases) {
    test(label, () => {
      assert.deepEqual(allOff(getItemGuides(set, "test-city", fullRules, fakeItem)), []);
      assert.deepEqual(allOff(getMunicipalityGuides(set, "test-city", fullRules, "2027-02-01")), []);
      assert.equal(withoutDisabledRuleChange(set, fakeItem).rule_change, undefined);
    });
  }
});

test("機能が有効でも、その自治体のデータがなければ出さない(福岡市のデータで補わない)", () => {
  const set = { municipalityId: "test-city", features: ALL };
  const item = getItemGuides(set, "test-city", getMunicipalityRules("test-city"), fakeItem);
  assert.deepEqual(allOff(item).filter((k) => !["ruleChange", "bulkyFee"].includes(k)), []);
  assert.equal(item.bulkyFee, undefined, "粗大ごみの案内がなければ料金も出さない");
  assert.deepEqual(allOff(getMunicipalityGuides(set, "test-city", undefined, "2027-02-01")), []);
});

test("機能ごとに個別に切り替わる(粗大ごみの案内だけ有効)", () => {
  const set = { municipalityId: "test-city", features: ["bulky-waste-guide"] };
  const g = getItemGuides(set, "test-city", fullRules, fakeItem);
  assert.deepEqual(allOff(g), ["bulkyWaste"]);
  assert.equal(g.bulkyFee, undefined, "料金の機能(bulky-waste-fees)が無効なら料金は出さない");
  assert.ok(hasFeature(set, "test-city", "bulky-waste-guide"));
  assert.ok(!hasFeature(set, "other-city", "bulky-waste-guide"));
});

test("施行日がない自治体では、プラスチック分別の案内・判定を出さない", () => {
  const set = { municipalityId: "test-city", features: ALL };
  const g = getMunicipalityGuides(set, "test-city", fullRules, undefined);
  assert.equal(g.plasticSorting, undefined);
  assert.equal(g.plasticChecker, false);
});

test("プラスチック分別の案内文がない自治体はビルド時検証で検出する", () => {
  const d = getRegisteredDataSet();
  const [id] = Object.keys(d.rules).filter((k) => d.rules[k].plasticSorting);
  const rest = { ...d.rules[id].plasticSorting };
  delete rest.notice_after;
  const broken = { ...d, rules: { ...d.rules, [id]: { ...d.rules[id], plasticSorting: rest } } };
  assert.ok(validateMunicipalityData(broken).some((i) => /案内文\(notice_before \/ notice_after\)がありません/.test(i.message)));
});

// 登録済みの自治体: 機能の設定どおりに出し分けた結果が、データの有無で判定していた従来の結果と一致する
// (ビルド時検証で、設定とデータの対応が保証されているため)
for (const m of getMunicipalities()) {
  test(`${m.name}: 全品目の案内が、従来の判定(データの有無)と一致する`, () => {
    const set = getMunicipalityFeatureSet(m.id);
    const rules = getMunicipalityRules(m.id);
    const bad = [];
    for (const item of items.getItemsByMunicipality(m.id)) {
      const refs = item.municipality_rule_refs ?? [];
      const g = getItemGuides(set, m.id, rules, item);
      const legacy = {
        ruleChange: item.rule_change,
        plasticSorting: rules?.plasticSorting,
        plasticSortingGuide: item.rule_change?.kind === "changed" && !!rules?.plasticSorting,
        bulkyWaste: rules?.bulkyWaste && (item.bulky_fee || refs.includes("bulkyWaste")) ? rules.bulkyWaste : undefined,
        bulkyFee: rules?.bulkyWaste ? item.bulky_fee : undefined,
        homeApplianceRecycling: refs.includes("homeApplianceRecycling") ? rules?.homeApplianceRecycling : undefined,
        smallApplianceBox: refs.includes("smallApplianceBox") ? rules?.smallApplianceBox : undefined,
      };
      try { assert.deepEqual(g, legacy); } catch { bad.push(item.id); }
      if (withoutDisabledRuleChange(set, item) !== item) bad.push(`${item.id}(制度変更)`);
    }
    assert.equal(bad.length, 0, listOf(bad));
  });
}
