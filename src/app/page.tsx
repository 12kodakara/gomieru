import Link from "next/link";
import HomeCategoryGrid from "@/components/HomeCategoryGrid";
import ItemLinkGrid from "@/components/ItemLinkGrid";
import PageShell from "@/components/PageShell";
import PlasticSortingBanner from "@/components/PlasticSortingBanner";
import SearchBox from "@/components/SearchBox";
import { categoryIconsByKey, itemIconComponents } from "@/lib/iconMap";
import { getItemById, getItemPath, getItemsByMunicipality } from "@/lib/items";
import { getCategoryById, getMunicipalityById, getMunicipalityPath } from "@/lib/municipality";
import { getCategoryIconKeys, getPopularItemIds, hasMunicipalityFeature } from "@/lib/municipalityProfile";
import { getPublishedMunicipalitiesByPrefecture, getPublishedPrefectures } from "@/lib/publication";
import { getRegionLinks } from "@/lib/region";
import { SITE_NAME, SITE_TAGLINE, SITE_URL } from "@/lib/site";

export const metadata = {
  title: { absolute: `${SITE_TAGLINE}｜${SITE_NAME}` },
  alternates: { canonical: "/" },
};

export default function HomePage() {
  // 地域の選択と「対応しています」の案内には、公開中の自治体だけを出す
  const prefectures = getPublishedPrefectures();
  const supportedMunicipalities = prefectures.flatMap((prefecture) => getPublishedMunicipalitiesByPrefecture(prefecture.id));
  const regionPrefecture = prefectures[0];
  const regionMunicipalities = regionPrefecture ? getPublishedMunicipalitiesByPrefecture(regionPrefecture.id) : [];
  // 「ごみの種類」「よく調べる品目」「お知らせ」は既定の地域(region.ts)の自治体のもの。
  // 地域が見つからない場合は表示しない(他の自治体で補わない)。
  const region = getRegionLinks();
  const regionMunicipality = region && getMunicipalityById(region.municipalityId);
  const popularItems = region
    ? getPopularItemIds(region.municipalityId).flatMap((id) => getItemById(region.municipalityId, id) ?? [])
    : [];
  const regionItemCount = region ? getItemsByMunicipality(region.municipalityId).length : 0;
  // プラスチック分別のお知らせは、機能(plastic-sorting)が有効な自治体だけ
  const plasticStartDate =
    regionMunicipality && hasMunicipalityFeature(regionMunicipality.id, "plastic-sorting")
      ? getCategoryById(regionMunicipality, "plastic")?.effective_from
      : undefined;

  // サイト内検索(/search/?q=...)が実際に機能していることを確認したうえで設定する
  // WebSite + SearchAction。Googleのsitelinks検索ボックスの対象になり得る。
  const websiteJsonLd = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE_NAME,
    url: `${SITE_URL}/`,
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${SITE_URL}/search/?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };

  return (
    <PageShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteJsonLd) }} />
      <div className="py-6">
        <div
          id="guide"
          className="relative scroll-mt-16 rounded-2xl border border-line bg-surface p-3 shadow-[0_2px_10px_rgba(83,123,71,0.08)]"
        >
          <h1 className="text-[15px] font-normal leading-snug text-foreground">
            <span className="inline-block">捨てたいものを入力するだけ。</span>
            <span className="inline-block">ごみの出し方が、すぐ見える。</span>
          </h1>

          {/* 地域の選択。対応済みの自治体だけを選択肢にする(未対応の自治体は選べない)。 */}
          <div id="regions" className="mt-1 flex scroll-mt-16 flex-wrap items-center gap-2 text-sm">
            <span className="font-bold text-foreground">地域</span>
            <select
              aria-label="都道府県"
              defaultValue={regionPrefecture?.id}
              className="h-[30px] rounded-md border border-line bg-surface px-2 pr-7 text-sm text-gray-900 focus:outline-2 focus:outline-brand-strong"
            >
              {prefectures.map((prefecture) => (
                <option key={prefecture.id} value={prefecture.id}>
                  {prefecture.name}
                </option>
              ))}
            </select>
            <select
              aria-label="市区町村"
              defaultValue={regionMunicipalities[0]?.id}
              className="h-[30px] rounded-md border border-line bg-surface px-2 pr-7 text-sm text-gray-900 focus:outline-2 focus:outline-brand-strong"
            >
              {regionMunicipalities.map((municipality) => (
                <option key={municipality.id} value={municipality.id}>
                  {municipality.name}
                </option>
              ))}
            </select>
          </div>

          <div className="mt-1.5">
            <SearchBox placeholder="捨てたいものを入力" />
          </div>
        </div>

        {/* 対応地域の案内。自治体を追加したら、対応自治体の一覧から自動で反映される。 */}
        <p className="mt-3 flex items-start gap-2 rounded-lg border border-sky-300 bg-sky-50 px-4 py-2.5 text-sm leading-relaxed text-gray-700">
          <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="mt-0.5 h-4 w-4 shrink-0 text-sky-700">
            <circle cx="10" cy="10" r="8" stroke="currentColor" strokeWidth="1.6" />
            <path d="M10 9v5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            <circle cx="10" cy="6.2" r="1.1" fill="currentColor" />
          </svg>
          <span>
            現在、このサービスは
            {supportedMunicipalities.map((municipality, index) => (
              <span key={municipality.id}>
                {index > 0 && "・"}「
                <Link
                  href={getMunicipalityPath(municipality)}
                  className="text-brand-strong underline underline-offset-2 hover:text-brand-strong-hover"
                >
                  {municipality.name}
                </Link>
                」
              </span>
            ))}
            のみ対応しています。
          </span>
        </p>

        {region && plasticStartDate && (
          <PlasticSortingBanner
            municipalityName={region.municipalityName}
            effectiveFrom={plasticStartDate}
            href={`${region.municipalityPath}#plastic-sorting`}
            checkerHref={`${region.municipalityPath}#plastic-checker`}
          />
        )}

        {regionMunicipality && (
          <section className="mt-8">
            <h2 className="border-l-2 border-green-700 pl-2 text-sm font-bold text-gray-900">ごみの種類</h2>
            <HomeCategoryGrid municipality={regionMunicipality} iconKeys={getCategoryIconKeys(regionMunicipality.id)} />
          </section>
        )}

        {region && popularItems.length > 0 && (
          <section id="popular" className="mt-8 scroll-mt-16">
            <h2 className="border-l-2 border-green-700 pl-2 text-sm font-bold text-gray-900">よく調べる品目</h2>
            <div className="mt-3">
              <ItemLinkGrid
                items={popularItems.flatMap((item) => {
                  const municipality = getMunicipalityById(item.municipality_id);
                  if (!municipality) return [];
                  const category = getCategoryById(municipality, item.category);
                  const categoryIconKey = category ? getCategoryIconKeys(municipality.id)[category.id] : undefined;
                  return [
                    {
                      name: item.name,
                      href: getItemPath(item, municipality),
                      categoryName: category?.name,
                      categoryColor: category?.color,
                      icon: itemIconComponents[item.id] ?? (categoryIconKey ? categoryIconsByKey[categoryIconKey] : undefined),
                    },
                  ];
                })}
              />
            </div>
            <p className="mt-3 text-sm">
              <Link href={region.listPath} className="text-green-700 underline underline-offset-2 hover:text-green-800">
                {`${region.municipalityName}の品目一覧を見る（全`}
                {regionItemCount}件）
              </Link>
            </p>
          </section>
        )}
      </div>
    </PageShell>
  );
}
