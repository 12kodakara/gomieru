import type { Metadata } from "next";
import { Suspense } from "react";
import PageShell from "@/components/PageShell";
import SearchResults from "@/components/SearchResults";
import { SEARCH_PAGE_MIN_HEIGHT } from "@/components/searchLayout";
import { getRegionLinks } from "@/lib/region";

export const metadata: Metadata = {
  title: "検索結果",
  robots: { index: false, follow: true },
};

function SearchFallback() {
  return (
    <div className={SEARCH_PAGE_MIN_HEIGHT}>
      <h1 className="text-xl font-bold text-gray-900 sm:text-2xl">検索結果</h1>
      <p role="status" className="mt-6 text-sm text-gray-500">
        検索結果を読み込んでいます…
      </p>
    </div>
  );
}

export default function SearchPage() {
  // 検索結果の案内に使う地域。クライアントには表示名と一覧のURLだけを渡す
  const region = getRegionLinks();

  return (
    <PageShell regionFromSearchParam>
      <Suspense fallback={<SearchFallback />}>
        <SearchResults
          region={
            region && { municipalityId: region.municipalityId, municipalityName: region.municipalityName, listPath: region.listPath }
          }
        />
      </Suspense>
    </PageShell>
  );
}
