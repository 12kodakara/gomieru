"use client";

import ItemConclusion from "./ItemConclusion";
import { getItemById } from "@/lib/items";
import type { MunicipalityFeatureSet } from "@/lib/features";
import type { Municipality } from "@/lib/types";

/**
 * 検索結果が1件のときの本文(品目ページと同じ ItemConclusion)。
 * 品目の本文データを使うため、検索結果ページからは必要になったときだけ読み込む(SearchResults の import())。
 * 品目が見つからなければ何も表示しない(他の自治体の品目で補わない)。
 */
export default function SearchResultDetail({
  itemId,
  municipality,
  featureSet,
}: {
  itemId: string;
  municipality: Municipality;
  featureSet: MunicipalityFeatureSet;
}) {
  const item = getItemById(municipality.id, itemId);
  if (!item) return null;
  return <ItemConclusion item={item} municipality={municipality} featureSet={featureSet} />;
}
