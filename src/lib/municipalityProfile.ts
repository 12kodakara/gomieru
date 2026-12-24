import profilesData from "@/data/municipality-profiles.json";
import type { MunicipalityFeature, MunicipalityProfile } from "./types";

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
