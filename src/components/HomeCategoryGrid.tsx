"use client";

import Link from "next/link";
import IconBadge from "./IconBadge";
import { useJapanToday } from "./JapanDateProvider";
import { categoryColorClasses } from "@/lib/categoryColor";
import { categoryIconsByKey } from "@/lib/iconMap";
import { getMunicipalityPath } from "@/lib/municipalityHelpers";
import { getActiveCategories } from "@/lib/ruleChange";
import type { CategoryIconKey, Municipality } from "@/lib/types";

/**
 * トップページ「ごみの種類」。施行日前の分類は表示しない。
 * アイコン(iconKeys)は、この自治体の管理情報にある分だけをページ側から渡す。ない区分は色の点で表示する。
 */
export default function HomeCategoryGrid({
  municipality,
  iconKeys,
}: {
  municipality: Municipality;
  iconKeys: Record<string, CategoryIconKey>;
}) {
  const categories = getActiveCategories(municipality, useJapanToday());
  const municipalityPath = getMunicipalityPath(municipality);

  return (
    <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
      {categories.map((category) => {
        const colors = categoryColorClasses[category.color];
        const iconKey = iconKeys[category.id];
        const Icon = iconKey ? categoryIconsByKey[iconKey] : undefined;
        return (
          <li key={category.id}>
            <Link
              href={`${municipalityPath}?category=${category.id}`}
              className="flex items-center gap-2.5 text-sm text-gray-700 hover:text-green-700"
            >
              {Icon ? (
                <IconBadge icon={Icon} bgClassName={colors.iconBg} colorClassName={colors.text} />
              ) : (
                <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${colors.dot}`} />
              )}
              {category.name}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
