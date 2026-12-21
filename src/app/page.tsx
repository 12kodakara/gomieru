import Link from "next/link";
import HomeCategoryGrid from "@/components/HomeCategoryGrid";
import ItemLinkGrid from "@/components/ItemLinkGrid";
import PageShell from "@/components/PageShell";
import PlasticSortingBanner from "@/components/PlasticSortingBanner";
import SearchBox from "@/components/SearchBox";
import { categoryIconComponents, itemIconComponents } from "@/lib/iconMap";
import { getItemPath, getItemsByMunicipality, getPopularItems } from "@/lib/items";
import {
  getCategoryById,
  getMunicipalitiesByPrefecture,
  getMunicipalityById,
  getMunicipalityPath,
  getPrefectures,
} from "@/lib/municipality";
import { SITE_NAME, SITE_TAGLINE, SITE_URL } from "@/lib/site";

export const metadata = {
  title: { absolute: `${SITE_TAGLINE}｜${SITE_NAME}` },
  alternates: { canonical: "/" },
};

// トップページに表示する「よく調べる品目」の上限。
// 品目データが増えても一覧が肥大化しないよう先頭N件のみ表示する。
const MAX_POPULAR_ITEMS = 8;

export default function HomePage() {
  const prefectures = getPrefectures();
  const supportedMunicipalities = prefectures.flatMap((prefecture) => getMunicipalitiesByPrefecture(prefecture.id));
  const regionPrefecture = prefectures[0];
  const regionMunicipalities = regionPrefecture ? getMunicipalitiesByPrefecture(regionPrefecture.id) : [];
  const popularItems = getPopularItems(MAX_POPULAR_ITEMS);
  const fukuokaCityItemCount = getItemsByMunicipality("fukuoka-city").length;
  const fukuokaCity = getMunicipalityById("fukuoka-city");
  const plasticStartDate = fukuokaCity && getCategoryById(fukuokaCity, "plastic")?.effective_from;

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

        {plasticStartDate && (
          <PlasticSortingBanner effectiveFrom={plasticStartDate} href="/fukuoka/fukuoka-city/#plastic-sorting"
            checkerHref="/fukuoka/fukuoka-city/#plastic-checker"
          />
        )}

        {fukuokaCity && (
          <section className="mt-8">
            <h2 className="border-l-2 border-green-700 pl-2 text-sm font-bold text-gray-900">ごみの種類</h2>
            <HomeCategoryGrid municipality={fukuokaCity} />
          </section>
        )}

        {popularItems.length > 0 && (
          <section id="popular" className="mt-8 scroll-mt-16">
            <h2 className="border-l-2 border-green-700 pl-2 text-sm font-bold text-gray-900">よく調べる品目</h2>
            <div className="mt-3">
              <ItemLinkGrid
                items={popularItems.flatMap((item) => {
                  const municipality = getMunicipalityById(item.municipality_id);
                  if (!municipality) return [];
                  const category = getCategoryById(municipality, item.category);
                  return [
                    {
                      name: item.name,
                      href: getItemPath(item, municipality),
                      categoryName: category?.name,
                      categoryColor: category?.color,
                      icon: itemIconComponents[item.id] ?? (category ? categoryIconComponents[category.id] : undefined),
                    },
                  ];
                })}
              />
            </div>
            <p className="mt-3 text-sm">
              <Link href="/fukuoka/fukuoka-city/list/" className="text-green-700 underline underline-offset-2 hover:text-green-800">
                福岡市の品目一覧を見る（全{fukuokaCityItemCount}件）
              </Link>
            </p>
          </section>
        )}
      </div>
    </PageShell>
  );
}
