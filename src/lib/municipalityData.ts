import fukuokaCityItems from "@/data/items/fukuoka-city.json";
import fukuokaCityRuleChanges from "@/data/rule-changes/fukuoka-city.json";
import fukuokaCityBulkyFees from "@/data/bulky-waste-fees/fukuoka-city.json";
import type { BulkyWasteFee, RuleChange, WasteItem } from "./types";

/**
 * 自治体別データの登録表。自治体を追加するときは、src/data 以下の各フォルダに
 * <自治体ID>.json を作り、このファイル(共通ルールだけは municipalityRules.ts)に登録する。
 * 読み込み側(items.ts など)の修正は不要。
 * - 品目データ(ITEM_DATA)は公開する自治体に必須。
 * - ルール・料金・制度変更は、その自治体にデータがある場合だけ登録する。
 * - 登録のない自治体IDには何も返さない(他の自治体のデータで代わりに表示しない)。
 * - 共通ルールを別のファイルにしているのは、品目データと同じファイルに置くと、
 *   ルールを使わない画面のJSにもルールのデータが入るため。
 */

export interface RuleChangeFile {
  effective_from: string;
  items: Record<string, Omit<RuleChange, "effective_from">>;
}

export interface BulkyWasteFeeFile {
  items: Record<string, BulkyWasteFee>;
}

export const ITEM_DATA: Record<string, WasteItem[]> = {
  "fukuoka-city": fukuokaCityItems as WasteItem[],
};

export const RULE_CHANGE_DATA: Record<string, RuleChangeFile> = {
  "fukuoka-city": fukuokaCityRuleChanges as RuleChangeFile,
};

export const BULKY_FEE_DATA: Record<string, BulkyWasteFeeFile> = {
  "fukuoka-city": fukuokaCityBulkyFees as BulkyWasteFeeFile,
};

