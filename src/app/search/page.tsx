import type { Metadata } from "next";
import { Suspense } from "react";
import FullPageNavigation from "@/components/FullPageNavigation";
import PageShell from "@/components/PageShell";
import SearchResults from "@/components/SearchResults";
import { SEARCH_PAGE_MIN_HEIGHT } from "@/components/searchLayout";
import { removePersonalInfo, sanitizeLocation } from "@/lib/privacy";
import { getRegionLinks } from "@/lib/region";

export const metadata: Metadata = {
  title: "検索結果",
  robots: { index: false, follow: true },
  // このページのURLには入力した文字が入るため、移動先や外部に送る参照元はサイトの先頭だけにする
  referrer: "origin",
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
      {/* 画面の表示や解析より先に、URLの個人情報を取り除く */}
      <script dangerouslySetInnerHTML={{ __html: `(${sanitizeLocation.toString()})(${removePersonalInfo.toString()});` }} />
      <FullPageNavigation />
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
