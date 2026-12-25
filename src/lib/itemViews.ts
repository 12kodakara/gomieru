import { resolveIndexEntry, type SearchIndexItem } from "./searchCore";

/**
 * クライアント部品に渡す、表示に必要な分だけの品目情報(クライアント・サーバー共通の型と関数)。
 * 品目データ全体はクライアントで読み込まず、ビルド時に itemViewData.ts でこの形にして渡す。
 */

export interface ItemLink {
  name: string;
  href: string;
}

/** 関連する品目。制度変更で分類が変わる品目は、施行日以降の候補(changed)も持つ。 */
export interface RelatedItemLinks {
  current: ItemLink[];
  changed?: ItemLink[];
}

/**
 * 一覧・絞り込み用の品目(ID・名前・分類・出し方と、施行日以降の分類・出し方だけ)。
 * 検索索引の品目(SearchIndexItem)から別名を除いた形で、索引の品目もそのまま使える。
 * リンク先は品目IDから作る(itemHelpers.ts の getItemPath)。
 */
export type ItemSummary = Omit<SearchIndexItem, "aliases">;

/** today 時点の分類・出し方にした品目 */
export function resolveSummary<T extends ItemSummary>(item: T, today: string): T {
  const resolved = resolveIndexEntry(item, today);
  return { ...item, category: resolved.category, disposal_method: resolved.disposal_method };
}

/** today 時点の分類が categoryId の品目(並び順はデータの順) */
export function summariesInCategoryOn<T extends ItemSummary>(items: readonly T[], categoryId: string, today: string): T[] {
  return items.map((item) => resolveSummary(item, today)).filter((item) => item.category === categoryId);
}
