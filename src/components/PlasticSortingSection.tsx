"use client";

import ItemLinkGrid from "./ItemLinkGrid";
import PlasticChecker from "./PlasticChecker";
import { useJapanToday } from "./JapanDateProvider";
import { PlasticSortingGuide, RuleChangeNotice } from "./RuleChangeNotice";
import { getChangedItems, getItemPath } from "@/lib/items";
import { getCategoryById } from "@/lib/municipality";
import { getMunicipalityRules } from "@/lib/municipalityRules";
import { isInEffect } from "@/lib/ruleChange";
import type { Municipality } from "@/lib/types";

/** 自治体ページの制度変更案内。分別が変わる品目の一覧と、共通の出し方をまとめる。 */
export default function PlasticSortingSection({ municipality }: { municipality: Municipality }) {
  const today = useJapanToday();
  const rule = getMunicipalityRules(municipality.id)?.plasticSorting;
  const effectiveFrom = getCategoryById(municipality, "plastic")?.effective_from;
  if (!rule || !effectiveFrom) return null;

  const started = isInEffect(effectiveFrom, today);
  const items = getChangedItems(municipality.id);

  return (
    <section id="plastic-sorting" className="mt-8 scroll-mt-16">
      <RuleChangeNotice
        change={{
          kind: "undetermined",
          effective_from: effectiveFrom,
          note: started
            ? "プラスチックだけでできた一辺50cm未満のものは「プラスチック」として出します。"
            : "それまでは、これまでどおりの分別で出してください。",
        }}
        rule={rule}
      />
      <div className="mt-5">
        <PlasticChecker rule={rule} municipality={municipality} effectiveFrom={effectiveFrom} />
      </div>
      <div className="mt-6">
        <PlasticSortingGuide rule={rule} effectiveFrom={effectiveFrom} />
      </div>
      <h3 className="mt-5 text-sm font-bold text-gray-900">
        分別が{started ? "変わった" : "変わる"}品目（{items.length}件・材質やサイズによるものを含む）
      </h3>
      <div className="mt-3">
        <ItemLinkGrid items={items.map((item) => ({ name: item.name, href: getItemPath(item, municipality) }))} />
      </div>
    </section>
  );
}
