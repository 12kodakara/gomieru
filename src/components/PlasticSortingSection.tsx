"use client";

import ItemLinkGrid from "./ItemLinkGrid";
import PlasticChecker from "./PlasticChecker";
import { useJapanToday } from "./JapanDateProvider";
import { PlasticSortingGuide, RuleChangeNotice } from "./RuleChangeNotice";
import { getMunicipalityGuides, type MunicipalityFeatureSet } from "@/lib/features";
import type { ItemLink } from "@/lib/itemViews";
import { getCategoryById } from "@/lib/municipalityHelpers";
import { getMunicipalityRules } from "@/lib/municipalityRules";
import { isInEffect } from "@/lib/ruleChange";
import type { Municipality } from "@/lib/types";

/** 自治体ページの制度変更案内。分別が変わる品目の一覧と、共通の出し方をまとめる。 */
export default function PlasticSortingSection({
  municipality,
  featureSet,
  changedItems,
  checkerItemLinks,
}: {
  municipality: Municipality;
  /** 機能の設定(plastic-sorting / plastic-checker が有効な自治体だけ表示する) */
  featureSet?: MunicipalityFeatureSet;
  /** 分別が変わる品目へのリンク(サーバー側で itemViewData.ts から取得) */
  changedItems: ItemLink[];
  /** 判定結果に出す品目へのリンク(品目ID → リンク。公開品目だけ) */
  checkerItemLinks: Record<string, ItemLink>;
}) {
  const today = useJapanToday();
  const guides = getMunicipalityGuides(
    featureSet,
    municipality.id,
    getMunicipalityRules(municipality.id),
    getCategoryById(municipality, "plastic")?.effective_from,
  );
  const rule = guides.plasticSorting;
  const effectiveFrom = guides.plasticEffectiveFrom;
  if (!rule || !effectiveFrom) return null;

  const started = isInEffect(effectiveFrom, today);

  return (
    <section id="plastic-sorting" className="mt-8 scroll-mt-16">
      <RuleChangeNotice
        change={{
          kind: "undetermined",
          effective_from: effectiveFrom,
          note: started ? rule.notice_after : rule.notice_before,
        }}
        rule={rule}
      />
      {guides.plasticChecker && (
        <div className="mt-5">
          <PlasticChecker rule={rule} municipality={municipality} effectiveFrom={effectiveFrom} itemLinks={checkerItemLinks} />
        </div>
      )}
      <div className="mt-6">
        <PlasticSortingGuide rule={rule} effectiveFrom={effectiveFrom} />
      </div>
      <h3 className="mt-5 text-sm font-bold text-gray-900">
        分別が{started ? "変わった" : "変わる"}品目（{changedItems.length}件・材質やサイズによるものを含む）
      </h3>
      <div className="mt-3">
        <ItemLinkGrid items={changedItems} />
      </div>
    </section>
  );
}
