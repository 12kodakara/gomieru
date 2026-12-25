"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import ItemRow from "./ItemRow";
import { useJapanToday } from "./JapanDateProvider";
import { getItemPath } from "@/lib/itemHelpers";
import { resolveSummary, summariesInCategoryOn, type ItemSummary } from "@/lib/itemViews";
import { getCategoryById } from "@/lib/municipalityHelpers";
import { getActiveCategories } from "@/lib/ruleChange";
import { useSearchIndex } from "@/lib/searchIndexClient";
import type { Municipality } from "@/lib/types";

interface MunicipalityItemsSectionProps {
  municipality: Municipality;
  prefectureId: string;
  municipalityId: string;
  /** カテゴリ未指定時の「よく調べる品目」(自治体の管理情報 popular_item_ids の順、公開品目だけ。サーバー側で取得) */
  popularItems: ItemSummary[];
  /** その自治体の公開品目の件数 */
  itemCount: number;
  /** 検索索引の版(カテゴリの絞り込みで、その自治体の索引を読み込むときに使う) */
  searchIndexVersion?: string;
}

/**
 * 静的エクスポート(output: "export")では ?category= をサーバー側で読めないため、
 * useSearchParams() でクライアント側から読み取り、絞り込みもブラウザ側で行う。
 * 絞り込みには、その自治体の検索索引(/search-index/<自治体ID>.json、検索候補と共用)を
 * 必要になったときだけ読み込む(品目データ全体をページに入れない)。
 * 呼び出し元(page.tsx)で <Suspense> に包むこと。
 */
export default function MunicipalityItemsSection({
  municipality,
  prefectureId,
  municipalityId,
  popularItems,
  itemCount,
  searchIndexVersion,
}: MunicipalityItemsSectionProps) {
  const searchParams = useSearchParams();
  const today = useJapanToday();
  const categoryId = searchParams.get("category") ?? undefined;
  const selectedCategory = getActiveCategories(municipality, today).find((c) => c.id === categoryId);
  const [retryCount, setRetryCount] = useState(0);
  const indexState = useSearchIndex(selectedCategory ? municipality.id : undefined, searchIndexVersion, retryCount);

  let filteredItems: ItemSummary[] | undefined;
  if (!selectedCategory) filteredItems = popularItems.map((item) => resolveSummary(item, today));
  else if (indexState.status === "ready" && indexState.index.municipality.id === municipality.id) {
    filteredItems = summariesInCategoryOn(indexState.index.items, selectedCategory.id, today);
  }

  let body: React.ReactNode;
  if (filteredItems && filteredItems.length > 0) {
    body = (
      <ul className="mt-3 divide-y divide-gray-200 border-y border-gray-200">
        {filteredItems.map((item) => {
          const category = getCategoryById(municipality, item.category);
          return (
            <ItemRow
              key={item.id}
              name={item.name}
              href={getItemPath(item, municipality)}
              categoryName={category?.name}
              categoryColor={category?.color}
              disposalMethod={item.disposal_method}
            />
          );
        })}
      </ul>
    );
  } else if (filteredItems) {
    body = <p className="mt-3 text-sm text-gray-400">該当する品目のデータは準備中です。</p>;
  } else if (indexState.status === "error") {
    body = (
      <div role="alert" className="mt-3 text-sm">
        <p className="text-gray-700">品目を読み込めませんでした。通信状況を確認して、もう一度お試しください。</p>
        <p className="mt-2">
          <button
            type="button"
            onClick={() => setRetryCount((n) => n + 1)}
            className="text-green-700 underline underline-offset-2 hover:text-green-800"
          >
            もう一度読み込む
          </button>
        </p>
      </div>
    );
  } else {
    body = (
      <p role="status" className="mt-3 text-sm text-gray-500">
        品目を読み込んでいます…
      </p>
    );
  }

  return (
    <section id="popular" className="mt-8 scroll-mt-16">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="border-l-2 border-green-700 pl-2 text-sm font-bold text-gray-900">
          {selectedCategory ? `「${selectedCategory.name}」の品目` : "よく調べる品目"}
        </h2>
        {selectedCategory && (
          <Link href={`/${prefectureId}/${municipalityId}/`} className="shrink-0 text-xs text-green-700 hover:underline">
            絞り込みを解除
          </Link>
        )}
      </div>
      {body}
      <p className="mt-3 text-sm">
        <Link href={`/${prefectureId}/${municipalityId}/list/`} className="text-green-700 underline underline-offset-2 hover:text-green-800">
          品目一覧を見る（全{itemCount}件）
        </Link>
      </p>
    </section>
  );
}
