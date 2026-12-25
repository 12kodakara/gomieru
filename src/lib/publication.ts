import { getMunicipalities, getMunicipalityById, getPrefectureById, getPrefectures } from "./municipality";
import { getMunicipalityProfiles } from "./municipalityProfile";
import type { Municipality, MunicipalityProfile, Prefecture } from "./types";

/**
 * 自治体の公開状態の判定(サーバー側専用)。公開状態は管理情報(municipality-profiles)の
 * publication_status だけで決める。ページ生成・sitemap・一覧・メニューは必ずここを通す。
 * - 公開中(published)でない自治体は、ページを生成せず、一覧やリンクにも出さない。
 * - 管理情報のない自治体は未公開として扱う。
 * - 未公開の自治体のURLは 404 にする(他の自治体のデータで代わりに表示しない)。
 */

/** 公開中の自治体だけを返す(純粋関数。テストでは架空のデータを渡す) */
export function selectPublishedMunicipalities(
  municipalities: Municipality[],
  profiles: Record<string, MunicipalityProfile>,
): Municipality[] {
  return municipalities.filter((m) => profiles[m.id]?.publication_status === "published");
}

/** 公開中の自治体が1つ以上ある都道府県だけを返す(純粋関数) */
export function selectPublishedPrefectures(prefectures: Prefecture[], publishedMunicipalities: Municipality[]): Prefecture[] {
  const ids = new Set(publishedMunicipalities.map((m) => m.prefecture_id));
  return prefectures.filter((p) => ids.has(p.id));
}

export function isMunicipalityPublished(municipalityId: string): boolean {
  return getMunicipalityProfiles()[municipalityId]?.publication_status === "published";
}

export function getPublishedMunicipalities(): Municipality[] {
  return selectPublishedMunicipalities(getMunicipalities(), getMunicipalityProfiles());
}

export function getPublishedMunicipalitiesByPrefecture(prefectureId: string): Municipality[] {
  return getPublishedMunicipalities().filter((m) => m.prefecture_id === prefectureId);
}

export function getPublishedPrefectures(): Prefecture[] {
  return selectPublishedPrefectures(getPrefectures(), getPublishedMunicipalities());
}

/** URLの都道府県ID・自治体IDに対応する、公開中の自治体。対応しなければ undefined(ページは 404) */
export function getPublishedMunicipality(prefectureId: string, municipalityId: string): Municipality | undefined {
  const municipality = getMunicipalityById(municipalityId);
  if (!municipality || municipality.prefecture_id !== prefectureId || !isMunicipalityPublished(municipality.id)) return undefined;
  return municipality;
}

/** 公開中の自治体が1つ以上ある都道府県。なければ undefined(ページは 404) */
export function getPublishedPrefecture(prefectureId: string): Prefecture | undefined {
  return getPublishedPrefectures().find((p) => p.id === prefectureId) && getPrefectureById(prefectureId);
}
