import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import Breadcrumbs from "@/components/Breadcrumbs";
import CategoryTable from "@/components/CategoryTable";
import MunicipalityItemsSection from "@/components/MunicipalityItemsSection";
import PageShell from "@/components/PageShell";
import PlasticSortingSection from "@/components/PlasticSortingSection";
import PracticalGuides from "@/components/PracticalGuides";
import SearchBox from "@/components/SearchBox";
import SourceAttribution from "@/components/SourceAttribution";
import { getPrefectureById } from "@/lib/municipality";
import { getItemsByMunicipality } from "@/lib/items";
import { getChangedItemLinks, getItemLinksByIds, getItemSummaries } from "@/lib/itemViewData";
import { getMunicipalityBasicInfo } from "@/lib/municipalityInfo";
import { getCategoryDescriptions, getMunicipalityFeatureSet, getMunicipalityProfile, getPopularItemIds } from "@/lib/municipalityProfile";
import { getMunicipalityRules } from "@/lib/municipalityRules";
import { getPublishedMunicipalities, getPublishedMunicipality } from "@/lib/publication";
import { getSearchIndexVersion } from "@/lib/search";
import { buildOpenGraph } from "@/lib/site";
import { toAttributionViews } from "@/lib/sourceAttribution";
import { assertValidMunicipalityData } from "@/lib/validateMunicipalities";

interface MunicipalityPageProps {
  params: Promise<{ prefecture: string; municipality: string }>;
}

export function generateStaticParams() {
  // ビルド時に自治体データ全体を検証する(問題があればビルドを止める)
  assertValidMunicipalityData();
  return getPublishedMunicipalities().map((municipality) => ({
    prefecture: municipality.prefecture_id,
    municipality: municipality.id,
  }));
}

export async function generateMetadata({ params }: MunicipalityPageProps): Promise<Metadata> {
  const { prefecture: prefectureId, municipality: municipalityId } = await params;
  const municipality = getPublishedMunicipality(prefectureId, municipalityId);
  if (!municipality) return {};

  const title = `${municipality.name}のごみ分別・捨て方検索`;
  const description = `${municipality.name}のごみ分別・リサイクル・捨て方を品目やカテゴリから検索できます。`;

  return {
    title,
    description,
    alternates: { canonical: `/${prefectureId}/${municipalityId}/` },
    openGraph: buildOpenGraph(title, description),
  };
}

function ItemsSectionFallback() {
  return (
    <section id="popular" className="mt-8 scroll-mt-16">
      <h2 className="border-l-2 border-green-700 pl-2 text-sm font-bold text-gray-900">よく調べる品目</h2>
    </section>
  );
}

export default async function MunicipalityPage({ params }: MunicipalityPageProps) {
  const { prefecture: prefectureId, municipality: municipalityId } = await params;

  // 公開中の自治体だけ(未公開・存在しない自治体は 404)
  const municipality = getPublishedMunicipality(prefectureId, municipalityId);
  if (!municipality) notFound();

  const prefecture = getPrefectureById(prefectureId);
  const basicInfo = getMunicipalityBasicInfo(municipality.id);
  // 帰属表示が必要な出典(CC BY 4.0 など)。なければ出さない
  const attributions = toAttributionViews(getMunicipalityProfile(municipality.id)?.data_sources ?? []);
  // 判定結果に出す品目へのリンク(判定の設定にある品目IDの分だけ)
  const checkerItemIds = Object.values(getMunicipalityRules(municipality.id)?.plasticSorting?.checker?.results ?? {}).flatMap(
    (result) => result.item_ids ?? [],
  );

  return (
    <PageShell municipalityId={municipality.id}>
      <div className="py-6">
        <Breadcrumbs
          items={[
            { name: "トップ", href: "/" },
            { name: prefecture?.name ?? prefectureId, href: `/${prefectureId}/` },
            { name: municipality.name },
          ]}
        />
        <h1 className="mt-3 text-xl font-bold text-gray-900 sm:text-2xl">{municipality.name}のごみ分別</h1>
        <p className="mt-2 text-sm text-gray-600">
          {municipality.name}のごみの分別・出し方・収集方法をまとめています。品目名で検索するか、下の一覧から探してください。
        </p>

        <div className="mt-5">
          <SearchBox placeholder={`${municipality.name}のごみ品目を検索`} />
        </div>

        <PlasticSortingSection
          municipality={municipality}
          featureSet={getMunicipalityFeatureSet(municipality.id)}
          changedItems={getChangedItemLinks(municipality)}
          checkerItemLinks={Object.fromEntries(
            [...new Set(checkerItemIds)].flatMap((id) => getItemLinksByIds(municipality, [id]).map((link) => [id, link])),
          )}
        />

        <PracticalGuides municipality={municipality} />

        <section id="categories" className="mt-8 scroll-mt-16">
          <h2 className="border-l-2 border-green-700 pl-2 text-sm font-bold text-gray-900">ごみの種類</h2>
          <CategoryTable municipality={municipality} descriptions={getCategoryDescriptions(municipality.id)} />
        </section>

        <Suspense fallback={<ItemsSectionFallback />}>
          <MunicipalityItemsSection
            municipality={municipality}
            prefectureId={prefectureId}
            municipalityId={municipalityId}
            popularItems={getItemSummaries(municipality, getPopularItemIds(municipality.id))}
            itemCount={getItemsByMunicipality(municipality.id).length}
            searchIndexVersion={getSearchIndexVersion(municipality.id)}
          />
        </Suspense>

        {basicInfo && (
          <section className="mt-8">
            <h2 className="border-l-2 border-green-700 pl-2 text-sm font-bold text-gray-900">{municipality.name}の基本情報</h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <tbody>
                  <tr className="border-b border-gray-200">
                    <th className="w-1/3 py-2 pr-3 text-left font-semibold text-gray-500">自治体名</th>
                    <td className="py-2 text-gray-900">{municipality.name}</td>
                  </tr>
                  <tr className="border-b border-gray-200">
                    <th className="py-2 pr-3 text-left font-semibold text-gray-500">公式サイト</th>
                    <td className="py-2">
                      <a
                        href={basicInfo.officialSiteUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="break-all text-green-700 underline underline-offset-2 hover:text-green-800"
                      >
                        {basicInfo.officialSiteUrl}
                      </a>
                    </td>
                  </tr>
                  <tr className="border-b border-gray-200">
                    <th className="py-2 pr-3 text-left font-semibold text-gray-500">ごみ分別ページ</th>
                    <td className="py-2">
                      <a
                        href={basicInfo.wasteSortingSiteUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="break-all text-green-700 underline underline-offset-2 hover:text-green-800"
                      >
                        {basicInfo.wasteSortingSiteName}
                      </a>
                    </td>
                  </tr>
                  <tr className="border-b border-gray-200">
                    <th className="py-2 pr-3 text-left font-semibold text-gray-500">問い合わせ先</th>
                    <td className="py-2 text-gray-900">
                      {basicInfo.contactName}　{basicInfo.contactPhone}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        )}

        {attributions.length > 0 && (
          <section className="mt-8">
            <h2 className="border-l-2 border-green-700 pl-2 text-sm font-bold text-gray-900">出典・ライセンス</h2>
            <SourceAttribution sources={attributions} />
          </section>
        )}
      </div>
    </PageShell>
  );
}
