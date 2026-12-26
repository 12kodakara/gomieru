import { getMunicipalityById, getMunicipalityListPath, getMunicipalityPath, getPrefectureById } from "./municipality";
import { isMunicipalityPublished } from "./publication";
import type { Municipality, Prefecture } from "./types";

/**
 * サイトが主に扱う地域(メニューの「現在の地域」・トップ・フッター・404・検索ページの既定)。
 * データが足りないときの代わりではない。この自治体が見つからなければ、地域のリンクは出さない。
 * 自治体のページ(自治体・品目・品目一覧)では、そのページの自治体を使う(PageShell の municipalityId)。
 */
export const DEFAULT_MUNICIPALITY_ID = "fukuoka-city";

/** 共通部品に渡す、地域のリンクと表示名(必要な値だけ) */
export interface RegionLinks {
  municipalityId: string;
  municipalityName: string;
  prefectureName: string;
  prefecturePath: string;
  municipalityPath: string;
  listPath: string;
}

export function buildRegionLinks(municipality: Municipality, prefecture: Prefecture): RegionLinks {
  const municipalityPath = getMunicipalityPath(municipality);
  return {
    municipalityId: municipality.id,
    municipalityName: municipality.name,
    prefectureName: prefecture.name,
    prefecturePath: `/${prefecture.id}/`,
    municipalityPath,
    listPath: getMunicipalityListPath(municipality),
  };
}

/**
 * 自治体IDから地域のリンクを作る。自治体・都道府県が見つからない、または公開中でなければ
 * undefined(他の自治体で補わない)。
 */
export function getRegionLinks(municipalityId: string = DEFAULT_MUNICIPALITY_ID): RegionLinks | undefined {
  if (!isMunicipalityPublished(municipalityId)) return undefined;
  const municipality = getMunicipalityById(municipalityId);
  const prefecture = municipality && getPrefectureById(municipality.prefecture_id);
  return municipality && prefecture ? buildRegionLinks(municipality, prefecture) : undefined;
}
