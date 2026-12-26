import { createHash } from "node:crypto";
import { getItemById, getItemsByMunicipality } from "./items";
import { getItemDetailVersion } from "./itemViewData";
import { getMunicipalityFeatureSet } from "./municipalityProfile";
import { getPublishedMunicipalities, isMunicipalityPublished } from "./publication";
import { resolveItem } from "./ruleChange";
import { createSearchIndex, normalizeQuery, searchIndex, toIndexResult, type SearchIndex } from "./searchCore";
import { SEARCH_EXCLUSION_DATA } from "./searchExclusions";
import { getMunicipalityById, getPrefectureById } from "./municipality";
import type { Category, WasteItem } from "./types";

/**
 * 検索索引の生成(サーバー側・ビルド時専用)と、テスト用の検索関数。
 * ブラウザでの検索は、/search-index/<自治体ID>.json を読み込んで searchCore.ts で行う。
 * ここで作る索引とブラウザの検索は同じ関数(searchCore.ts)を使うため、結果は一致する。
 */

export { normalizeQuery };

export interface SearchResult {
  item: WasteItem;
  municipalityName: string;
  category?: Category;
  href: string;
}

export interface SearchSuggestion {
  id: string;
  name: string;
  aliases: string[];
  categoryName?: string;
  disposalMethod?: string;
  municipalityName: string;
  href: string;
}

/** 索引を配信する自治体(公開中の自治体だけ) */
export function getSearchIndexMunicipalityIds(): string[] {
  return getPublishedMunicipalities().map((m) => m.id);
}

/**
 * 公開中の自治体の検索索引。未公開・存在しない自治体は undefined(他の自治体の索引で補わない)。
 * 公開できる(verified)品目だけを入れる。
 */
export function buildSearchIndex(municipalityId: string): SearchIndex | undefined {
  if (!isMunicipalityPublished(municipalityId)) return undefined;
  const municipality = getMunicipalityById(municipalityId);
  if (!municipality) return undefined;
  const featureSet = getMunicipalityFeatureSet(municipalityId);
  if (!featureSet) return undefined;
  const { features } = featureSet;
  const prefecture = getPrefectureById(municipality.prefecture_id);
  const index = createSearchIndex(
    {
      id: municipality.id,
      prefecture_id: municipality.prefecture_id,
      ...(prefecture ? { prefecture_name: prefecture.name } : {}),
      name: municipality.name,
      name_kana: municipality.name_kana,
      categories: municipality.categories,
      features,
    },
    getItemsByMunicipality(municipalityId),
    SEARCH_EXCLUSION_DATA[municipalityId]?.exclusions ?? [],
  );
  const detailVersion = getItemDetailVersion(municipalityId);
  if (detailVersion) index.detail_version = detailVersion;
  return index;
}

const indexJsonCache = new Map<string, string | undefined>();

/** 配信する索引のJSON(/search-index/<自治体ID>.json の中身)。未公開・存在しない自治体は undefined。 */
export function getSearchIndexJson(municipalityId: string): string | undefined {
  if (!indexJsonCache.has(municipalityId)) {
    const index = buildSearchIndex(municipalityId);
    indexJsonCache.set(municipalityId, index && JSON.stringify(index));
  }
  return indexJsonCache.get(municipalityId);
}

/** 索引の版(中身のハッシュ)。読み込むURLに付け、索引が変わったときに古い索引を使わないようにする。 */
export function getSearchIndexVersion(municipalityId: string): string | undefined {
  const json = getSearchIndexJson(municipalityId);
  return json && createHash("sha256").update(json).digest("hex").slice(0, 12);
}

/**
 * 検索欄・検索結果に渡す自治体と索引の版。公開中でない自治体は版なし(取得すると「対応していない地域」になり、
 * 他の自治体で補わない)。
 */
export function getSearchTarget(municipalityId: string): { municipalityId: string; version?: string } {
  return isMunicipalityPublished(municipalityId)
    ? { municipalityId, version: getSearchIndexVersion(municipalityId) }
    : { municipalityId };
}

/** 公開中の全自治体を対象にした検索(テスト・回帰確認用)。自治体ごとの索引で検索し、自治体の順に並べる。 */
export function searchItems(rawQuery: string, today: string): SearchResult[] {
  const results: SearchResult[] = [];
  for (const municipalityId of getSearchIndexMunicipalityIds()) {
    const index = buildSearchIndex(municipalityId);
    if (!index) continue;
    for (const r of searchIndex(index, rawQuery, today)) {
      const item = getItemById(municipalityId, r.id);
      if (!item) continue;
      results.push({ item: resolveItem(item, today), municipalityName: r.municipalityName, category: r.category, href: r.href });
    }
  }
  return results;
}

/** 検索候補の元データ(テスト用)。索引の品目を today 時点の分別で返す。 */
export function getSuggestionIndex(today: string): SearchSuggestion[] {
  const suggestions: SearchSuggestion[] = [];
  for (const municipalityId of getSearchIndexMunicipalityIds()) {
    const index = buildSearchIndex(municipalityId);
    if (!index) continue;
    for (const entry of index.items) {
      const resolved = toIndexResult(index, entry, today);
      suggestions.push({
        id: entry.id,
        name: entry.name,
        aliases: entry.aliases,
        categoryName: resolved.category?.name,
        disposalMethod: resolved.disposalMethod,
        municipalityName: index.municipality.name,
        href: resolved.href,
      });
    }
  }
  return suggestions;
}
