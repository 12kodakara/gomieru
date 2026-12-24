import fukuokaCityRules from "@/data/municipality-rules/fukuoka-city.json";
import type { MunicipalityRuleKey, MunicipalityRules } from "./types";

/**
 * 自治体ごとの共通処分ルールの登録表(data/municipality-rules/<municipality_id>.json)。
 * 品目データ等の登録表(municipalityData.ts)とは分けている。同じファイルにすると、
 * ルールを使わない画面のJSにもルールのデータが含まれてしまうため。
 * 登録のない自治体IDには何も返さない(他の自治体のルールで代わりに表示しない)。
 */
export const RULE_DATA: Record<string, MunicipalityRules> = {
  "fukuoka-city": fukuokaCityRules as MunicipalityRules,
};

export function getMunicipalityRules(municipalityId: string): MunicipalityRules | undefined {
  return RULE_DATA[municipalityId];
}

export function getMunicipalityRule<K extends MunicipalityRuleKey>(
  municipalityId: string,
  key: K,
): MunicipalityRules[K] | undefined {
  return RULE_DATA[municipalityId]?.[key];
}
