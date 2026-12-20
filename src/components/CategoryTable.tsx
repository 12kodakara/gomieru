"use client";

import { useJapanToday } from "./JapanDateProvider";
import { categoryColorClasses } from "@/lib/categoryColor";
import { getCategoryDescription } from "@/lib/categoryDescriptions";
import { getActiveCategories } from "@/lib/ruleChange";
import type { Municipality } from "@/lib/types";

/** 自治体ページ「ごみの種類」の表。施行日前の分類は表示しない。 */
export default function CategoryTable({ municipality }: { municipality: Municipality }) {
  const today = useJapanToday();

  return (
    <div className="mt-3 overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-gray-300 text-left text-xs text-gray-500">
            <th className="py-2 pr-3 font-semibold">種類</th>
            <th className="hidden py-2 pr-3 font-semibold sm:table-cell">概要</th>
            <th className="py-2 font-semibold">一覧</th>
          </tr>
        </thead>
        <tbody>
          {getActiveCategories(municipality, today).map((category) => (
            <tr key={category.id} className="border-b border-gray-200">
              <td className="py-2.5 pr-3">
                <span className="flex items-center gap-1.5 font-medium text-gray-900">
                  <span aria-hidden="true" className={`h-1.5 w-1.5 shrink-0 rounded-full ${categoryColorClasses[category.color].dot}`} />
                  {category.name}
                </span>
                {getCategoryDescription(category.id) && (
                  <span className="mt-0.5 block text-xs text-gray-400 sm:hidden">{getCategoryDescription(category.id)}</span>
                )}
              </td>
              <td className="hidden py-2.5 pr-3 text-gray-500 sm:table-cell">{getCategoryDescription(category.id) || "－"}</td>
              <td className="py-2.5">
                <a
                  href={`/${municipality.prefecture_id}/${municipality.id}/?category=${category.id}`}
                  className="text-green-700 underline underline-offset-2 hover:text-green-800"
                >
                  品目一覧 →
                </a>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
