import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Breadcrumbs from "@/components/Breadcrumbs";
import ItemConclusion from "@/components/ItemConclusion";
import PageShell from "@/components/PageShell";
import SearchBox from "@/components/SearchBox";
import { getItemById, getItemsByMunicipality } from "@/lib/items";
import { getAttributionsForItem, getRelatedItemLinks } from "@/lib/itemViewData";
import { getCategoryById, getPrefectureById } from "@/lib/municipality";
import { getMunicipalityFeatureSet, hasMunicipalityFeature } from "@/lib/municipalityProfile";
import { getPublishedMunicipalities, getPublishedMunicipality } from "@/lib/publication";
import { formatJapaneseDate, getLastDayBefore } from "@/lib/ruleChange";
import { buildOpenGraph } from "@/lib/site";

interface ItemPageProps {
  params: Promise<{ prefecture: string; municipality: string; item: string }>;
}

export function generateStaticParams() {
  // 公開中の自治体の、公開できる(verified)品目だけ
  return getPublishedMunicipalities().flatMap((municipality) =>
    getItemsByMunicipality(municipality.id).map((item) => ({
      prefecture: municipality.prefecture_id,
      municipality: municipality.id,
      item: item.id,
    })),
  );
}

export async function generateMetadata({ params }: ItemPageProps): Promise<Metadata> {
  const { prefecture: prefectureId, municipality: municipalityId, item: itemId } = await params;
  const municipality = getPublishedMunicipality(prefectureId, municipalityId);
  if (!municipality) return {};

  const item = getItemById(municipality.id, itemId);
  if (!item) return {};

  const category = getCategoryById(municipality, item.category);
  // 品目ページ本文の「結論」欄と同じ考え方で、disposal_methodがあればそちらを優先する
  // (categoryの名称より具体的なため)。H1と同じ語順にすることでtitle/H1の一貫性を保つ。
  const conclusionText = item.disposal_method ?? category?.name ?? "分類情報準備中";
  const heading = item.page_title ?? `${item.name}の捨て方`;
  const title = `${heading}（${municipality.name}）`;
  // 分別が変わる品目は新旧を日付つきで併記する。descriptionはビルド時に固定されるため、
  // 施行日をまたいでも再ビルドなしで誤りにならない文章にしておく。
  // 制度変更の機能(rule-changes)が有効な自治体だけ
  const change =
    item.rule_change?.kind === "changed" && hasMunicipalityFeature(municipality.id, "rule-changes") ? item.rule_change : undefined;
  const description =
    (change &&
      `${municipality.name}の${item.name}の分別は${formatJapaneseDate(change.effective_from)}から変わります。${formatJapaneseDate(getLastDayBefore(change.effective_from))}まで：${change.before}。${formatJapaneseDate(change.effective_from)}から：${change.after}。条件や出し方を公式情報をもとにまとめています。`) ??
    item.meta_description ??
    (item.conditions && item.conditions.length > 0
      ? `${municipality.name}で${item.name}を捨てる場合、基本の分別は「${conclusionText}」です。条件によって分別が変わるケースも含め、出し方・注意点・${municipality.name}の公式情報をまとめて確認できます。`
      : `${municipality.name}で${item.name}を捨てる場合の分別は「${conclusionText}」です。具体的な出し方や注意点、${municipality.name}の公式情報への案内をまとめて確認できます。`);

  return {
    title,
    description,
    alternates: { canonical: `/${prefectureId}/${municipalityId}/${itemId}/` },
    openGraph: buildOpenGraph(title, description),
  };
}

export default async function ItemPage({ params }: ItemPageProps) {
  const { prefecture: prefectureId, municipality: municipalityId, item: itemId } = await params;
  // 公開中の自治体だけ(未公開・存在しない自治体は 404)
  const municipality = getPublishedMunicipality(prefectureId, municipalityId);
  if (!municipality) notFound();

  const item = getItemById(municipality.id, itemId);
  if (!item) notFound();

  const prefecture = getPrefectureById(prefectureId);
  const featureSet = getMunicipalityFeatureSet(municipality.id);
  const attributions = getAttributionsForItem(item);

  return (
    <PageShell municipalityId={municipality.id}>
      <div className="py-6">
        <Breadcrumbs
          items={[
            { name: "トップ", href: "/" },
            { name: prefecture?.name ?? prefectureId, href: `/${prefectureId}/` },
            { name: municipality.name, href: `/${prefectureId}/${municipalityId}/` },
            { name: item.name },
          ]}
        />
        <p className="mt-3 text-sm text-gray-500">{municipality.name}のごみ分別</p>
        <h1 className="mt-1 text-xl font-bold text-gray-900 sm:text-2xl">
          {item.page_title ? <>{item.page_title}（{municipality.name}）</> : <>{item.name}の捨て方（{municipality.name}）</>}
        </h1>

        <div className="mt-5">
          <ItemConclusion
            item={item}
            related={getRelatedItemLinks(item, municipality, featureSet)}
            municipality={municipality}
            featureSet={featureSet}
            {...(attributions && { attributions })}
          />
        </div>

        <section className="mt-6">
          <h2 className="border-l-2 border-green-700 pl-2 text-base font-bold text-gray-900">他の品目を調べる</h2>
          <div className="mt-3">
            <SearchBox placeholder={`${municipality.name}のごみ品目を検索`} />
          </div>
        </section>
      </div>
    </PageShell>
  );
}
