import { createHash } from "node:crypto";
import { withoutDisabledRuleChange, type MunicipalityFeatureSet } from "./features";
import { getItemById, getItemPath, getItemsByMunicipality, getChangedItems, getRelatedItems } from "./items";
import { getMunicipalityFeatureSet, getMunicipalityProfile } from "./municipalityProfile";
import { isMunicipalityPublished } from "./publication";
import { getMunicipalityById } from "./municipality";
import { toIndexChange } from "./searchCore";
import { getItemAttributions, type SourceAttributionView } from "./sourceAttribution";
import type { ItemLink, ItemSummary, RelatedItemLinks } from "./itemViews";
import type { Municipality, WasteItem } from "./types";

/**
 * クライアント部品に渡す品目情報を作る(サーバー側・ビルド時専用)。
 * 品目データ全体はクライアントへ送らず、ここで表示に必要な分だけにする。
 * 公開できる(verified)品目だけを使う(items.ts の getItemsByMunicipality / getItemById)。
 */

export const MAX_RELATED_ITEMS = 4;

type MunicipalityRef = Pick<Municipality, "id" | "prefecture_id">;

function toLink(item: WasteItem, municipality: MunicipalityRef): ItemLink {
  return { name: item.name, href: getItemPath(item, municipality) };
}

/** 一覧・絞り込み用の品目情報(その自治体の公開品目だけ、データの順。ids を渡すとその順でその品目だけ) */
export function getItemSummaries(municipality: MunicipalityRef, ids?: readonly string[]): ItemSummary[] {
  const list = ids
    ? ids.flatMap((id) => getItemById(municipality.id, id) ?? [])
    : getItemsByMunicipality(municipality.id);
  return list.map((item) => {
    const summary: ItemSummary = { id: item.id, name: item.name, category: item.category };
    if (item.disposal_method !== undefined) summary.disposal_method = item.disposal_method;
    const change = toIndexChange(item);
    if (change) summary.change = change;
    return summary;
  });
}

/** 指定した品目IDへのリンク(公開品目だけ。見つからないIDは除く) */
export function getItemLinksByIds(municipality: MunicipalityRef, ids: readonly string[]): ItemLink[] {
  return ids.flatMap((id) => {
    const item = getItemById(municipality.id, id);
    return item ? [toLink(item, municipality)] : [];
  });
}

/** 制度変更で分別が変わる品目へのリンク */
export function getChangedItemLinks(municipality: MunicipalityRef): ItemLink[] {
  return getChangedItems(municipality.id).map((item) => toLink(item, municipality));
}

/**
 * 品目の「関連する品目」。表示側(ItemConclusion)は施行日以降に変更後の内容で表示するため、
 * 変更後の分類で選んだ候補が異なる場合だけ changed も持たせる。
 */
export function getRelatedItemLinks(
  item: WasteItem,
  municipality: MunicipalityRef,
  featureSet: MunicipalityFeatureSet | undefined,
): RelatedItemLinks {
  const base = withoutDisabledRuleChange(featureSet, item);
  const current = getRelatedItems(base, MAX_RELATED_ITEMS).map((related) => toLink(related, municipality));
  const patch = base.rule_change?.patch;
  if (!patch) return { current };
  const changed = getRelatedItems({ ...base, ...patch }, MAX_RELATED_ITEMS).map((related) => toLink(related, municipality));
  return JSON.stringify(changed) === JSON.stringify(current) ? { current } : { current, changed };
}

/** 検索結果が1件のときに読み込む、1品目分の詳細(/search-detail/<自治体ID>/<品目ID>.json の中身) */
export interface ItemDetailPayload {
  municipality_id: string;
  item: WasteItem;
  related: RelatedItemLinks;
  /** 帰属表示が必要な出典(CC BY 4.0 など)がある品目だけ */
  attributions?: SourceAttributionView[];
}

/** 品目の帰属表示(同じ自治体の出典だけを見る)。対象の出典がなければ undefined */
export function getAttributionsForItem(item: WasteItem): SourceAttributionView[] | undefined {
  return getItemAttributions(item, getMunicipalityProfile(item.municipality_id)?.data_sources);
}

/** 公開中の自治体の公開品目だけ。それ以外は undefined(他の自治体の品目で補わない)。 */
export function getItemDetail(municipalityId: string, itemId: string): ItemDetailPayload | undefined {
  if (!isMunicipalityPublished(municipalityId)) return undefined;
  const municipality = getMunicipalityById(municipalityId);
  const item = getItemById(municipalityId, itemId);
  if (!municipality || !item) return undefined;
  const attributions = getAttributionsForItem(item);
  return {
    municipality_id: municipalityId,
    item,
    related: getRelatedItemLinks(item, municipality, getMunicipalityFeatureSet(municipalityId)),
    ...(attributions && { attributions }),
  };
}

const detailJsonCache = new Map<string, string | undefined>();

export function getItemDetailJson(municipalityId: string, itemId: string): string | undefined {
  const key = `${municipalityId}/${itemId}`;
  if (!detailJsonCache.has(key)) {
    const detail = getItemDetail(municipalityId, itemId);
    detailJsonCache.set(key, detail && JSON.stringify(detail));
  }
  return detailJsonCache.get(key);
}

/** 自治体の詳細データ全体の版(中身のハッシュ)。読み込むURLに付け、古い詳細を使わないようにする。 */
export function getItemDetailVersion(municipalityId: string): string | undefined {
  if (!isMunicipalityPublished(municipalityId)) return undefined;
  const hash = createHash("sha256");
  for (const item of getItemsByMunicipality(municipalityId)) hash.update(getItemDetailJson(municipalityId, item.id) ?? "");
  return hash.digest("hex").slice(0, 12);
}
