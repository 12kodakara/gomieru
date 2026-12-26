import prefecturesData from "@/data/prefectures.json";
import municipalitiesData from "@/data/municipalities.json";
import { getAllItems } from "./items";
import { BULKY_FEE_DATA, ITEM_DATA, RULE_CHANGE_DATA, type BulkyWasteFeeFile, type RuleChangeFile } from "./municipalityData";
import { RULE_DATA } from "./municipalityRules";
import { getMunicipalityProfiles } from "./municipalityProfile";
import { DEFAULT_MUNICIPALITY_ID } from "./region";
import { normalizeQuery } from "./searchCore";
import { SEARCH_EXCLUSION_DATA, type SearchExclusionFile } from "./searchExclusions";
import { CATEGORY_ICON_KEYS, COLLECTION_METHODS, type Municipality, type MunicipalityFeature, type MunicipalityProfile, type MunicipalityRules, type Prefecture, type WasteItem } from "./types";
import { validateItems } from "./validateItems";

/**
 * 自治体データ全体のビルド時検証。サーバー側(ページ生成時)からだけ呼ぶこと。
 * 自治体の重複、必須データの欠落、自治体IDとデータの不一致、他の自治体のデータの混在、
 * 存在しない分別区分・品目への参照を検出する。問題があればビルドを失敗させる。
 */

export interface MunicipalityDataSet {
  prefectures: Prefecture[];
  municipalities: Municipality[];
  profiles: Record<string, MunicipalityProfile>;
  /** 制度変更・料金を結び付ける前の品目データ */
  items: Record<string, WasteItem[]>;
  ruleChanges: Record<string, RuleChangeFile>;
  bulkyFees: Record<string, BulkyWasteFeeFile>;
  rules: Record<string, MunicipalityRules>;
  /** 検索の除外条件(ない自治体は登録しない) */
  searchExclusions?: Record<string, SearchExclusionFile>;
}

export interface MunicipalityDataIssue {
  municipalityId: string;
  message: string;
}

const KNOWN_FEATURES: MunicipalityFeature[] = [
  "bulky-waste-guide",
  "bulky-waste-fees",
  "home-appliance-recycling",
  "small-appliance-box",
  "plastic-sorting",
  "plastic-checker",
  "battery-devices-guide",
  "rule-changes",
];

/** 機能ごとに、その自治体に必要なデータがあるか */
const FEATURE_DATA: Record<MunicipalityFeature, (d: MunicipalityDataSet, id: string) => boolean> = {
  "bulky-waste-guide": (d, id) => !!d.rules[id]?.bulkyWaste,
  "bulky-waste-fees": (d, id) => !!d.bulkyFees[id],
  "home-appliance-recycling": (d, id) => !!d.rules[id]?.homeApplianceRecycling,
  "small-appliance-box": (d, id) => !!d.rules[id]?.smallApplianceBox,
  "plastic-sorting": (d, id) => !!d.rules[id]?.plasticSorting,
  "plastic-checker": (d, id) => !!d.rules[id]?.plasticSorting?.checker,
  "battery-devices-guide": (d, id) => !!d.rules[id]?.batteryDevices,
  "rule-changes": (d, id) => !!d.ruleChanges[id],
};

const ID_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const ITEM_STATUSES = ["verified", "draft", "unverified"];

function isValidDate(value: string): boolean {
  if (!DATE_PATTERN.test(value)) return false;
  const [y, m, day] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, day));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === day;
}
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isHttpUrl(value: string | undefined): boolean {
  if (!value) return false;
  try {
    const u = new URL(value);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

/**
 * 全国地方公共団体コード(6桁)の検査数字が正しいか。上5桁に 6,5,4,3,2 を掛けた和を11で割った余りを
 * 11から引いた数の1の位が、6桁目(検査数字)になる(総務省の全国地方公共団体コードの仕様)。
 */
export function isValidLocalGovernmentCode(code: string): boolean {
  if (!/^\d{6}$/.test(code)) return false;
  const sum = [6, 5, 4, 3, 2].reduce((total, weight, i) => total + Number(code[i]) * weight, 0);
  return (11 - (sum % 11)) % 10 === Number(code[5]);
}

function duplicates(values: string[]): string[] {
  const seen = new Set<string>();
  const dup = new Set<string>();
  for (const v of values) (seen.has(v) ? dup : seen).add(v);
  return [...dup];
}

export function validateMunicipalityData(d: MunicipalityDataSet): MunicipalityDataIssue[] {
  const issues: MunicipalityDataIssue[] = [];
  const add = (municipalityId: string, message: string) => issues.push({ municipalityId, message });

  const municipalityIds = d.municipalities.map((m) => m.id);
  for (const id of duplicates(municipalityIds)) add(id, `自治体ID "${id}" が重複しています`);
  const municipalityById = new Map(d.municipalities.map((m) => [m.id, m]));
  const prefectureIds = new Set(d.prefectures.map((p) => p.id));
  for (const id of duplicates(d.prefectures.map((p) => p.id))) add(id, `都道府県ID "${id}" が重複しています`);
  // 全国地方公共団体コードは自治体ごとに1つ(同じコードを2つの自治体に書かない)
  const codes = Object.entries(d.profiles).flatMap(([id, p]) => (p.local_government_code ? [[id, p.local_government_code] as const] : []));
  for (const code of duplicates(codes.map(([, c]) => c))) {
    add(codes.filter(([, c]) => c === code).map(([id]) => id).join(", "), `全国地方公共団体コード "${code}" が重複しています`);
  }

  // 登録表・管理情報に、自治体マスターにない自治体IDがないか
  const registries: Array<[string, Record<string, unknown>]> = [
    ["管理情報(municipality-profiles)", d.profiles],
    ["品目データ", d.items],
    ["制度変更データ", d.ruleChanges],
    ["粗大ごみ料金データ", d.bulkyFees],
    ["共通ルールデータ", d.rules],
    ["検索の除外条件", d.searchExclusions ?? {}],
  ];
  for (const [label, registry] of registries) {
    for (const id of Object.keys(registry)) {
      if (!municipalityById.has(id)) add(id, `${label}の自治体ID "${id}" が自治体マスターにありません`);
    }
  }

  // 品目・ルール・料金・制度変更の登録表はクライアントのJSにも入るため、公開中の自治体だけを登録する
  // (未公開の自治体のデータは、公開するときに登録する)
  for (const [label, registry] of registries.slice(1)) {
    for (const id of Object.keys(registry)) {
      if (municipalityById.has(id) && d.profiles[id]?.publication_status !== "published") {
        add(id, `未公開の自治体 "${id}" の${label}が登録表にあります(公開するときに登録してください)`);
      }
    }
  }

  for (const m of d.municipalities) {
    const id = m.id;
    if (!ID_PATTERN.test(id)) add(id, "自治体IDがURLに使える形式(英小文字・数字・ハイフン)ではありません");
    if (!prefectureIds.has(m.prefecture_id)) add(id, `都道府県ID "${m.prefecture_id}" が存在しません`);
    for (const c of duplicates(m.categories.map((c) => c.id))) add(id, `分別区分ID "${c}" が重複しています`);
    const categoryIds = new Set(m.categories.map((c) => c.id));
    for (const c of m.categories) {
      if (c.collection_method !== undefined && !COLLECTION_METHODS.includes(c.collection_method)) {
        add(id, `分別区分 "${c.id}" の出し方の種類 "${String(c.collection_method)}" が不正です`);
      }
    }

    // 管理情報
    const profile = d.profiles[id];
    if (!profile) {
      add(id, "管理情報(municipality-profiles)がありません");
    } else {
      if (profile.publication_status !== "published" && profile.publication_status !== "unpublished") {
        add(id, `publication_status "${String(profile.publication_status)}" が不正です`);
      }
      if (profile.local_government_code !== undefined && !/^\d{6}$/.test(profile.local_government_code)) {
        add(id, "全国地方公共団体コードは6桁の数字で書いてください");
      } else if (profile.local_government_code !== undefined && !isValidLocalGovernmentCode(profile.local_government_code)) {
        add(id, `全国地方公共団体コード "${profile.local_government_code}" の検査数字(6桁目)が正しくありません`);
      }
      for (const [field, value] of [
        ["official_site_url", profile.official_site_url],
        ["waste_info_url", profile.waste_info_url],
      ] as const) {
        if (value !== undefined && !isHttpUrl(value)) add(id, `${field} がURLの形式ではありません`);
      }
      for (const f of profile.features ?? []) {
        if (!KNOWN_FEATURES.includes(f)) add(id, `未知の機能 "${f}" が指定されています`);
      }
      for (const f of duplicates(profile.features ?? [])) add(id, `機能 "${f}" が重複しています`);
      for (const s of profile.data_sources ?? []) {
        if (!s.title || !isHttpUrl(s.url)) add(id, "出典(data_sources)には title と URL が必要です");
        if (s.checked_at !== undefined && !DATE_PATTERN.test(s.checked_at)) add(id, "出典の checked_at は YYYY-MM-DD で書いてください");
      }
      // 分別区分の説明・アイコンは、この自治体の区分だけに書く(他の自治体の区分IDを混ぜない)
      for (const [categoryId, display] of Object.entries(profile.category_display ?? {})) {
        if (!categoryIds.has(categoryId)) add(id, `分別区分の表示(category_display)の区分 "${categoryId}" は ${id} に定義されていません`);
        if (display.description !== undefined && !display.description.trim()) add(id, `分別区分 "${categoryId}" の説明が空です`);
        if (display.icon !== undefined && !(CATEGORY_ICON_KEYS as readonly string[]).includes(display.icon)) {
          add(id, `分別区分 "${categoryId}" のアイコン "${String(display.icon)}" は未知の種類です`);
        }
      }
    }

    // 品目データ
    const rawItems = d.items[id] ?? [];
    const itemById = new Map(rawItems.map((i) => [i.id, i]));
    const verifiedIds = new Set(rawItems.filter((i) => i.data_status === "verified").map((i) => i.id));
    for (const dup of duplicates(rawItems.map((i) => i.id))) add(id, `品目ID "${dup}" が重複しています`);
    for (const item of rawItems) {
      if (item.municipality_id !== id) {
        add(id, `品目 "${item.id}" の municipality_id が "${item.municipality_id}" です(登録先は ${id})`);
      }
      if (item.data_status === "verified" && !categoryIds.has(item.category)) {
        add(id, `品目 "${item.id}" の分別区分 "${item.category}" は ${id} に定義されていません`);
      }
      // 品目の公開状態: verified だけを公開する。それ以外は公開できない理由が必要
      if (!ITEM_STATUSES.includes(item.data_status)) {
        add(id, `品目 "${item.id}" の data_status "${String(item.data_status)}" が不正です(verified / draft / unverified)`);
      } else if (item.data_status !== "verified" && !item.draft_reason?.trim()) {
        add(id, `品目 "${item.id}" は ${item.data_status} ですが、公開できない理由(draft_reason)がありません`);
      }
      // 公開する品目の出典URL・確認日の形式
      if (item.data_status === "verified") {
        const url = item.source_url ?? item.official_url;
        if (url !== undefined && !isHttpUrl(url)) add(id, `品目 "${item.id}" の出典URLがURLの形式ではありません`);
        const checked = item.source_checked_at ?? item.last_checked;
        if (checked !== undefined && !isValidDate(checked)) add(id, `品目 "${item.id}" の確認日は実在する日付を YYYY-MM-DD で書いてください`);
      }
    }

    // 制度変更・料金は同じ自治体の品目だけを参照する
    const ruleChanges = d.ruleChanges[id];
    if (ruleChanges) {
      if (!DATE_PATTERN.test(ruleChanges.effective_from)) add(id, "制度変更の effective_from の形式が不正です");
      for (const [itemId, change] of Object.entries(ruleChanges.items)) {
        if (!itemById.has(itemId)) add(id, `制度変更データの品目 "${itemId}" が ${id} の品目にありません`);
        const next = change.patch?.category;
        if (next && !categoryIds.has(next)) add(id, `制度変更後の分別区分 "${next}" は ${id} に定義されていません`);
      }
    }
    const bulkyFees = d.bulkyFees[id];
    if (bulkyFees) {
      for (const itemId of Object.keys(bulkyFees.items)) {
        if (!itemById.has(itemId)) add(id, `粗大ごみ料金データの品目 "${itemId}" が ${id} の品目にありません`);
      }
    }
    const rules = d.rules[id];
    for (const itemId of rules?.batteryDevices?.item_ids ?? []) {
      if (!verifiedIds.has(itemId)) add(id, `電池の案内の品目 "${itemId}" が ${id} の公開品目にありません`);
    }
    for (const result of Object.values(rules?.plasticSorting?.checker?.results ?? {})) {
      for (const itemId of result.item_ids ?? []) {
        if (!verifiedIds.has(itemId)) add(id, `判定結果の品目 "${itemId}" が ${id} の公開品目にありません`);
      }
    }
    for (const item of rawItems) {
      for (const ref of item.municipality_rule_refs ?? []) {
        if (!rules?.[ref]) add(id, `品目 "${item.id}" の共通ルール "${ref}" が ${id} のルールにありません`);
      }
    }

    // 検索の除外条件: 自治体IDの一致、その自治体の品目だけを参照、検索語の重複なし
    const exclusions = d.searchExclusions?.[id];
    if (exclusions) {
      if (exclusions.municipality_id !== id) add(id, `検索の除外条件の municipality_id が "${exclusions.municipality_id}" です(登録先は ${id})`);
      const queries = exclusions.exclusions.map((e) => normalizeQuery(e.query));
      if (queries.some((q) => !q)) add(id, "検索の除外条件に空の検索語があります");
      for (const dup of duplicates(queries)) add(id, `検索の除外条件の検索語 "${dup}" が重複しています`);
      for (const e of exclusions.exclusions) {
        for (const itemId of e.exclude_item_ids) {
          if (!itemById.has(itemId)) add(id, `検索の除外条件(「${e.query}」)の品目 "${itemId}" が ${id} の品目データにありません`);
        }
      }
    }

    // 粗大ごみの案内: 粗大ごみの区分はこの自治体の区分で指定する(部品で区分IDを決め打ちしない)
    if (rules?.bulkyWaste) {
      const bulkyCategory = rules.bulkyWaste.category_id;
      if (!bulkyCategory) add(id, "粗大ごみの案内(bulkyWaste)に、粗大ごみの分別区分(category_id)がありません");
      else if (!categoryIds.has(bulkyCategory)) add(id, `粗大ごみの分別区分 "${bulkyCategory}" は ${id} に定義されていません`);
    }
    for (const itemId of rules?.bulkyWaste?.guide_example_item_ids ?? []) {
      if (!verifiedIds.has(itemId)) add(id, `粗大ごみガイドの代表品目 "${itemId}" が ${id} の公開品目にありません`);
    }
    // 収集品目一覧にない品目の料金案内には、その自治体の案内文と電話番号が必要
    if (bulkyFees && Object.values(bulkyFees.items).some((fee) => fee.unlisted)) {
      const note = rules?.bulkyWaste?.unlisted_fee_note;
      if (!note?.trim()) add(id, "収集品目一覧にない品目の案内文(bulkyWaste.unlisted_fee_note)がありません");
      else if (note.includes("{phone}") && !rules?.bulkyWaste?.phone) add(id, "unlisted_fee_note の {phone} に入れる電話番号(bulkyWaste.phone)がありません");
    }

    const plastic = rules?.plasticSorting;
    if (plastic && (!plastic.notice_before?.trim() || !plastic.notice_after?.trim())) {
      add(id, "プラスチック分別の案内文(notice_before / notice_after)がありません");
    }

    // よく調べる品目
    for (const itemId of profile?.popular_item_ids ?? []) {
      if (!verifiedIds.has(itemId)) add(id, `よく調べる品目 "${itemId}" が ${id} の公開品目にありません`);
    }
    for (const dup of duplicates(profile?.popular_item_ids ?? [])) add(id, `よく調べる品目 "${dup}" が重複しています`);

    // 機能の有効・無効とデータの対応
    if (profile) {
      for (const feature of KNOWN_FEATURES) {
        const enabled = profile.features?.includes(feature) ?? false;
        const hasData = FEATURE_DATA[feature](d, id);
        if (enabled && !hasData) add(id, `機能 "${feature}" が有効ですが、必要なデータがありません`);
        if (!enabled && hasData) add(id, `機能 "${feature}" のデータがありますが、機能が有効になっていません`);
      }
    }

    // 公開する自治体の必須項目
    if (profile?.publication_status === "published") {
      const required: Array<[string, unknown]> = [
        ["全国地方公共団体コード", profile.local_government_code],
        ["公式サイト", profile.official_site_url],
        ["公式ごみ分別情報URL", profile.waste_info_url],
        ["問い合わせ先", profile.contact?.name],
      ];
      for (const [label, value] of required) {
        if (typeof value !== "string" || value.trim() === "") add(id, `公開する自治体に${label}がありません`);
      }
      if (!profile.data_sources || profile.data_sources.length === 0) add(id, "公開する自治体に出典(data_sources)がありません");
      if (!profile.popular_item_ids || profile.popular_item_ids.length === 0) add(id, "公開する自治体によく調べる品目(popular_item_ids)がありません");
      if (m.categories.length === 0) add(id, "公開する自治体に分別区分がありません");
      if (verifiedIds.size === 0) add(id, "公開する自治体に公開できる(verified)品目がありません");
    }
  }

  return issues;
}

/** 実際に登録されている自治体データ一式 */
export function getRegisteredDataSet(): MunicipalityDataSet {
  return {
    prefectures: prefecturesData as Prefecture[],
    municipalities: municipalitiesData as Municipality[],
    profiles: getMunicipalityProfiles(),
    items: ITEM_DATA,
    ruleChanges: RULE_CHANGE_DATA,
    bulkyFees: BULKY_FEE_DATA,
    rules: RULE_DATA,
    searchExclusions: SEARCH_EXCLUSION_DATA,
  };
}

let checked = false;

/** 既定の地域(region.ts)が、自治体マスターにある公開中の自治体か */
export function validateDefaultRegion(d: MunicipalityDataSet, municipalityId: string): MunicipalityDataIssue[] {
  if (!d.municipalities.some((m) => m.id === municipalityId)) {
    return [{ municipalityId, message: `既定の地域 "${municipalityId}" が自治体マスターにありません` }];
  }
  if (d.profiles[municipalityId]?.publication_status !== "published") {
    return [{ municipalityId, message: `既定の地域 "${municipalityId}" が公開中(published)ではありません` }];
  }
  return [];
}

/** ビルド時に1回だけ全データを検証し、問題があれば例外を投げてビルドを止める。 */
export function assertValidMunicipalityData(): void {
  if (checked) return;
  const messages = [
    ...validateMunicipalityData(getRegisteredDataSet()).map((i) => i.message),
    ...validateDefaultRegion(getRegisteredDataSet(), DEFAULT_MUNICIPALITY_ID).map((i) => i.message),
    ...validateItems(getAllItems()).map((i) => i.message),
  ];
  if (messages.length > 0) {
    const shown = messages.slice(0, 30).map((m) => `  - ${m}`).join("\n");
    const more = messages.length > 30 ? `\n  …ほか${messages.length - 30}件` : "";
    throw new Error(`[data-validation] 自治体データに ${messages.length} 件の問題があります:\n${shown}${more}`);
  }
  checked = true;
}
