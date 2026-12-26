"use client";

import ItemConclusion from "./ItemConclusion";
import type { MunicipalityFeatureSet } from "@/lib/features";
import type { ItemDetail } from "@/lib/itemDetailClient";
import type { Municipality } from "@/lib/types";

/**
 * 検索結果が1件のときの本文(品目ページと同じ ItemConclusion)。
 * 品目の本文は、その1品目分の詳細データ(/search-detail/)だけを使う。
 * 検索結果ページからは必要になったときだけ読み込む(SearchResults の import())。
 * 詳細が別の自治体のものなら何も表示しない(他の自治体の品目で補わない)。
 */
export default function SearchResultDetail({
  detail,
  municipality,
  featureSet,
}: {
  detail: ItemDetail;
  municipality: Pick<Municipality, "id" | "prefecture_id" | "name" | "categories">;
  featureSet: MunicipalityFeatureSet;
}) {
  if (detail.municipality_id !== municipality.id || detail.item.municipality_id !== municipality.id) return null;
  return (
    <ItemConclusion
      item={detail.item}
      related={detail.related}
      municipality={municipality}
      featureSet={featureSet}
      attributions={detail.attributions}
    />
  );
}
