import type { Metadata } from "next";
import { Suspense } from "react";
import PageShell from "@/components/PageShell";
import SearchResults from "@/components/SearchResults";
import { getMunicipalityFeatureSet } from "@/lib/municipalityProfile";
import { getRegionLinks } from "@/lib/region";

export const metadata: Metadata = {
  title: "検索結果",
  robots: { index: false, follow: true },
};

function SearchFallback() {
  return (
    <div className="py-6">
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
    <PageShell>
      <Suspense fallback={<SearchFallback />}>
        <SearchResults
          region={region && { municipalityName: region.municipalityName, listPath: region.listPath }}
          featureSet={region && getMunicipalityFeatureSet(region.municipalityId)}
        />
      </Suspense>
    </PageShell>
  );
}
