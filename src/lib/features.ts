import type { BulkyWasteFee, BulkyWasteRule, MunicipalityFeature, MunicipalityRules, PlasticSortingRule, RuleChange, WasteItem } from "./types";

/**
 * 自治体固有の機能を表示するかどうかの判定(クライアント部品からも使う)。
 * 自治体データを読み込まないこと。機能の設定は、サーバー側で管理情報
 * (municipality-profiles の features)から取り出し、対象の自治体IDと一緒に受け取る。
 * - 設定の自治体IDと表示する自治体が違えば、すべて無効にする(他の自治体の設定・データで補わない)。
 * - 機能が有効でも、その自治体に必要なデータがなければ表示しない。
 * 設定とデータの食い違いは、ビルド時の検証(validateMunicipalities.ts)で止める。
 */
export interface MunicipalityFeatureSet {
  municipalityId: string;
  features: MunicipalityFeature[];
}

export function hasFeature(set: MunicipalityFeatureSet | undefined, municipalityId: string, feature: MunicipalityFeature): boolean {
  return !!set && set.municipalityId === municipalityId && set.features.includes(feature);
}

/** 自治体ページの機能(制度変更の案内・判定・実用ガイド) */
export interface MunicipalityGuides {
  plasticSorting?: PlasticSortingRule;
  /** 施行日(分別区分 plastic の effective_from) */
  plasticEffectiveFrom?: string;
  plasticChecker: boolean;
  bulkyWaste?: MunicipalityRules["bulkyWaste"];
  batteryDevices?: MunicipalityRules["batteryDevices"];
}

export function getMunicipalityGuides(
  set: MunicipalityFeatureSet | undefined,
  municipalityId: string,
  rules: MunicipalityRules | undefined,
  plasticEffectiveFrom: string | undefined,
): MunicipalityGuides {
  const on = (f: MunicipalityFeature) => hasFeature(set, municipalityId, f);
  const plasticSorting = on("plastic-sorting") && plasticEffectiveFrom ? rules?.plasticSorting : undefined;
  return {
    plasticSorting,
    plasticEffectiveFrom: plasticSorting ? plasticEffectiveFrom : undefined,
    plasticChecker: !!plasticSorting?.checker && on("plastic-checker"),
    bulkyWaste: on("bulky-waste-guide") ? rules?.bulkyWaste : undefined,
    batteryDevices: on("battery-devices-guide") ? rules?.batteryDevices : undefined,
  };
}

/** 品目ページ(と検索結果1件時)の機能 */
export interface ItemGuides {
  ruleChange?: RuleChange;
  plasticSorting?: PlasticSortingRule;
  /** 分別が変わる品目の「プラスチック」の出し方 */
  plasticSortingGuide: boolean;
  bulkyWaste?: MunicipalityRules["bulkyWaste"];
  bulkyFee?: BulkyWasteFee;
  homeApplianceRecycling?: MunicipalityRules["homeApplianceRecycling"];
  smallApplianceBox?: MunicipalityRules["smallApplianceBox"];
}

export function getItemGuides(
  set: MunicipalityFeatureSet | undefined,
  municipalityId: string,
  rules: MunicipalityRules | undefined,
  item: WasteItem,
): ItemGuides {
  const on = (f: MunicipalityFeature) => hasFeature(set, municipalityId, f);
  const refs = item.municipality_rule_refs ?? [];
  const ruleChange = on("rule-changes") ? item.rule_change : undefined;
  const plasticSorting = on("plastic-sorting") ? rules?.plasticSorting : undefined;
  const bulkyFee = on("bulky-waste-fees") ? item.bulky_fee : undefined;
  const bulkyRule = on("bulky-waste-guide") ? rules?.bulkyWaste : undefined;
  return {
    ruleChange,
    plasticSorting,
    plasticSortingGuide: ruleChange?.kind === "changed" && !!plasticSorting,
    bulkyWaste: bulkyRule && (bulkyFee || refs.includes("bulkyWaste")) ? bulkyRule : undefined,
    bulkyFee: bulkyRule ? bulkyFee : undefined,
    homeApplianceRecycling:
      on("home-appliance-recycling") && refs.includes("homeApplianceRecycling") ? rules?.homeApplianceRecycling : undefined,
    smallApplianceBox: on("small-appliance-box") && refs.includes("smallApplianceBox") ? rules?.smallApplianceBox : undefined,
  };
}

/** 制度変更の機能が無効な自治体では、品目に結び付いた制度変更を使わない */
export function withoutDisabledRuleChange(set: MunicipalityFeatureSet | undefined, item: WasteItem): WasteItem {
  if (!item.rule_change || hasFeature(set, item.municipality_id, "rule-changes")) return item;
  return { ...item, rule_change: undefined };
}

/**
 * 収集品目一覧にない品目の粗大ごみ料金の案内文(その自治体のルールデータ unlisted_fee_note)を、
 * 電話番号の前後に分ける。未設定なら undefined(案内文を出さない。他の自治体の文面で補わない)。
 */
export function splitUnlistedFeeNote(rule: BulkyWasteRule): { before: string; after?: string } | undefined {
  const note = rule.unlisted_fee_note;
  if (!note) return undefined;
  const at = note.indexOf("{phone}");
  if (at < 0 || !rule.phone) return { before: note.replace("{phone}", "") };
  return { before: note.slice(0, at), after: note.slice(at + "{phone}".length) };
}
