"use client";

import ItemLinkGrid from "./ItemLinkGrid";
import { useJapanToday } from "./JapanDateProvider";
import { categoryColorClasses } from "@/lib/categoryColor";
import { getItemPath, getItemsByCategoryOn } from "@/lib/items";
import { getActiveCategories } from "@/lib/ruleChange";
import type { Municipality } from "@/lib/types";

/** 品目一覧ページのカテゴリ別リスト。閲覧日時点の分別でまとめる。 */
export default function ItemListByCategory({ municipality }: { municipality: Municipality }) {
  const today = useJapanToday();

  return (
    <div className="mt-6 space-y-8">
      {getActiveCategories(municipality, today).map((category) => {
        const items = getItemsByCategoryOn(municipality.id, category.id, today);
        if (items.length === 0) return null;
        const colors = categoryColorClasses[category.color];

        return (
          <section key={category.id} id={`cat-${category.id}`} className="scroll-mt-16">
            <h2 className={`flex items-center gap-2 border-l-2 pl-2 text-sm font-bold text-gray-900 ${colors.border}`}>
              <span aria-hidden="true" className={`h-1.5 w-1.5 shrink-0 rounded-full ${colors.dot}`} />
              {category.name}
              <span className="text-xs font-normal text-gray-400">{items.length}件</span>
            </h2>
            <div className="mt-3">
              <ItemLinkGrid items={items.map((item) => ({ name: item.name, href: getItemPath(item, municipality) }))} />
            </div>
          </section>
        );
      })}
    </div>
  );
}
