"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo } from "react";
import ItemConclusion from "./ItemConclusion";
import type { MunicipalityFeatureSet } from "@/lib/features";
import ItemRow from "./ItemRow";
import { useJapanToday } from "./JapanDateProvider";
import SearchBox from "./SearchBox";
import { getMunicipalityById } from "@/lib/municipality";
import { searchItems } from "@/lib/search";

/**
 * 静的エクスポート(output: "export")では searchParams をサーバー側で読めないため、
 * useSearchParams() でクライアント側から読み取り、検索処理もブラウザ側で行う。
 * 呼び出し元(page.tsx)で <Suspense> に包むこと。
 */
interface SearchResultsProps {
  /** 品目一覧への案内に使う地域。未指定なら案内のリンクを出さない(他の自治体で補わない)。 */
  region?: { municipalityName: string; listPath: string };
  /** 検索結果が1件のときの自治体固有の案内に使う機能の設定(既定の地域の自治体の分だけ) */
  featureSet?: MunicipalityFeatureSet;
}

export default function SearchResults({ region, featureSet }: SearchResultsProps) {
  const searchParams = useSearchParams();
  const today = useJapanToday();
  const query = (searchParams.get("q") ?? "").trim();
  const results = useMemo(() => (query ? searchItems(query, today) : []), [query, today]);
  const singleResult = results.length === 1 ? results[0] : undefined;
  const singleMunicipality = singleResult ? getMunicipalityById(singleResult.item.municipality_id) : undefined;

  return (
    <div className="py-6">
      <h1 className="text-xl font-bold text-gray-900 sm:text-2xl">検索結果</h1>
      <div className="mt-5">
        <SearchBox defaultValue={query} />
      </div>

      <div className="mt-6">
        {query === "" ? (
          <p className="text-sm text-gray-500">調べたいごみの品目名を入力してください。</p>
        ) : singleResult && singleMunicipality ? (
          <>
            <p className="text-sm text-gray-500">{singleMunicipality.name}</p>
            <h2 className="mt-0.5 text-lg font-bold text-gray-900">{singleResult.item.name}</h2>
            <div className="mt-4">
              <ItemConclusion item={singleResult.item} municipality={singleMunicipality} featureSet={featureSet} />
            </div>
            <p className="mt-4 text-sm">
              <Link href={singleResult.href} className="text-green-700 underline underline-offset-2 hover:text-green-800">
                この品目のページを見る
              </Link>
            </p>
          </>
        ) : results.length > 0 ? (
          <>
            <p className="text-sm text-gray-500">
              「{query}」の検索結果 {results.length}件
            </p>
            <ul className="mt-3 divide-y divide-gray-200 border-y border-gray-200">
              {results.map((result) => (
                <ItemRow
                  key={`${result.item.municipality_id}-${result.item.id}`}
                  name={result.item.name}
                  href={result.href}
                  categoryName={result.category?.name}
                  categoryColor={result.category?.color}
                  disposalMethod={result.item.disposal_method}
                  municipalityName={result.municipalityName}
                />
              ))}
            </ul>
            {/* 部分一致の候補だけを並べるため、探している種類が載っていない場合があることを示す。 */}
            {region && (
              <p className="mt-3 text-xs text-gray-500">
                探している種類の品目がない場合は、別の呼び方で検索するか、
                <Link href={region.listPath} className="text-green-700 underline underline-offset-2 hover:text-green-800">
                  {`${region.municipalityName}の品目一覧`}
                </Link>
                から探してください。
              </p>
            )}
          </>
        ) : (
          <div className="border-t border-gray-200 pt-5">
            <p className="text-sm font-semibold text-gray-700">該当する品目が見つかりませんでした</p>
            <p className="mt-2 text-sm text-gray-500">
              「ソファ」→「ソファー」のように、別の呼び方でも検索してみてください。
            </p>
            {region && (
              <>
                <p className="mt-1 text-sm text-gray-500">{`最終的な分別方法は${region.municipalityName}公式サイトでも確認できます。`}</p>
                <p className="mt-3 text-sm">
                  <Link href={region.listPath} className="text-green-700 underline underline-offset-2 hover:text-green-800">
                    {`${region.municipalityName}の品目一覧から探す`}
                  </Link>
                </p>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
