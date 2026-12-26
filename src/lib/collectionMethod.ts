import type { CollectionMethod } from "./types";

/**
 * 分別区分の出し方の種類(Category.collection_method)の表示名。
 * 自治体名を入れるのは「収集しない」だけ(市・町・村のどれでも正しく読めるようにするため)。
 * 出し方が設定されていない区分には何も表示しない。
 */
export function getCollectionMethodLabel(method: CollectionMethod | undefined, municipalityName: string): string {
  switch (method) {
    case "station":
      return "ごみステーションに出す";
    case "collection_box":
      return "回収ボックスへ持ち込む";
    case "application":
      return "申込みが必要";
    case "not_collected":
      return `${municipalityName}では収集しない`;
    default:
      return "";
  }
}
