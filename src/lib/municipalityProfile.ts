import profilesData from "@/data/municipality-profiles.json";
import type { MunicipalityFeatureSet } from "./features";
import type { CategoryIconKey, MunicipalityFeature, MunicipalityProfile } from "./types";

/**
 * 自治体マスターの管理情報(公開状態・機能・問い合わせ先・出典など)。
 * サーバー側(ページの生成・ビルド時の検証)からだけ使うこと。
 * クライアント部品から読み込むと、全自治体の管理情報がJSに含まれてしまう。
 */
const profiles = profilesData as Record<string, MunicipalityProfile>;

export function getMunicipalityProfiles(): Record<string, MunicipalityProfile> {
  return profiles;
}

export function getMunicipalityProfile(municipalityId: string): MunicipalityProfile | undefined {
  return profiles[municipalityId];
}

export function hasMunicipalityFeature(municipalityId: string, feature: MunicipalityFeature): boolean {
  return profiles[municipalityId]?.features.includes(feature) ?? false;
}

/**
 * 「よく調べる品目」の品目ID(管理情報の popular_item_ids)。設定がなければ空配列。
 * 他の自治体の設定や品目の並び順で補わない。
 */
export function getPopularItemIds(municipalityId: string): string[] {
  return profiles[municipalityId]?.popular_item_ids ?? [];
}

/**
 * 分別区分の説明(区分ID → 説明)。この自治体の管理情報に書かれたものだけを返す。
 * 他の自治体の説明で補わない。
 */
export function getCategoryDescriptions(municipalityId: string): Record<string, string> {
  const display = profiles[municipalityId]?.category_display ?? {};
  return Object.fromEntries(
    Object.entries(display).flatMap(([id, d]) => (d.description ? [[id, d.description]] : [])),
  );
}

/**
 * 分別区分のアイコンの種類(区分ID → アイコン)。この自治体の管理情報に書かれたものだけを返す。
 * 他の自治体のアイコンで補わない。
 */
export function getCategoryIconKeys(municipalityId: string): Record<string, CategoryIconKey> {
  const display = profiles[municipalityId]?.category_display ?? {};
  return Object.fromEntries(Object.entries(display).flatMap(([id, d]) => (d.icon ? [[id, d.icon]] : [])));
}

/**
 * 機能の設定(自治体IDつき)。クライアント部品にはこれだけを渡す。
 * 管理情報のない自治体には undefined(すべての機能が無効になる)。
 */
export function getMunicipalityFeatureSet(municipalityId: string): MunicipalityFeatureSet | undefined {
  const p = profiles[municipalityId];
  return p ? { municipalityId, features: p.features } : undefined;
}
