import fukuokaCitySearchExclusions from "@/data/search-exclusions/fukuoka-city.json";

/**
 * 自治体ごとの検索の除外条件(誤ヒット対策)の登録表。サーバー側(索引の生成・検証)専用。
 * 自治体を追加するときは、その自治体の除外条件ファイルをここに登録する(なければ登録しない)。
 * 除外は検索語を正規化した値で照合する。品目IDは、その自治体の品目データにあること(ビルド時に検証)。
 */
export interface SearchExclusion {
  /** 検索語(正規化前の表記) */
  query: string;
  /** この検索語のときに結果・候補から除く品目ID */
  exclude_item_ids: string[];
  reason?: string;
}

export interface SearchExclusionFile {
  municipality_id: string;
  exclusions: SearchExclusion[];
}

export const SEARCH_EXCLUSION_DATA: Record<string, SearchExclusionFile> = {
  "fukuoka-city": fukuokaCitySearchExclusions as SearchExclusionFile,
};
