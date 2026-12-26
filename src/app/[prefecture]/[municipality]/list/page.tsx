import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Breadcrumbs from "@/components/Breadcrumbs";
import ItemListByCategory from "@/components/ItemListByCategory";
import PageShell from "@/components/PageShell";
import { getItemSummaries } from "@/lib/itemViewData";
import { getPrefectureById } from "@/lib/municipality";
import { getPublishedMunicipalities, getPublishedMunicipality } from "@/lib/publication";
import { buildOpenGraph } from "@/lib/site";

interface ItemListPageProps {
  params: Promise<{ prefecture: string; municipality: string }>;
}

export function generateStaticParams() {
  return getPublishedMunicipalities().map((municipality) => ({
    prefecture: municipality.prefecture_id,
    municipality: municipality.id,
  }));
}

export async function generateMetadata({ params }: ItemListPageProps): Promise<Metadata> {
  const { prefecture: prefectureId, municipality: municipalityId } = await params;
  const municipality = getPublishedMunicipality(prefectureId, municipalityId);
  if (!municipality) return {};

  const title = `${municipality.name}のごみ品目一覧`;
  const description = `${municipality.name}で確認済みのごみ・資源品目をカテゴリ別に一覧で探せます。`;

  return {
    title,
    description,
    alternates: { canonical: `/${prefectureId}/${municipalityId}/list/` },
    openGraph: buildOpenGraph(title, description),
  };
}

export default async function ItemListPage({ params }: ItemListPageProps) {
  const { prefecture: prefectureId, municipality: municipalityId } = await params;
  // 公開中の自治体だけ(未公開・存在しない自治体は 404)
  const municipality = getPublishedMunicipality(prefectureId, municipalityId);
  if (!municipality) notFound();

  const prefecture = getPrefectureById(prefectureId);
  const items = getItemSummaries(municipality);
  const totalCount = items.length;

  return (
    <PageShell municipalityId={municipality.id}>
      <div className="py-6">
        <Breadcrumbs
          items={[
            { name: "トップ", href: "/" },
            { name: prefecture?.name ?? prefectureId, href: `/${prefectureId}/` },
            { name: municipality.name, href: `/${prefectureId}/${municipalityId}/` },
            { name: "品目一覧" },
          ]}
        />
        <h1 className="mt-3 text-xl font-bold text-gray-900 sm:text-2xl">{municipality.name}のごみ品目一覧</h1>
        <p className="mt-2 text-sm text-gray-600">確認できている品目は全{totalCount}件です。カテゴリごとにまとめています。</p>
        <p className="mt-1 text-xs text-gray-400">品目名を選ぶと、捨て方と注意点を確認できます。</p>

        <ItemListByCategory municipality={municipality} items={items} />
      </div>
    </PageShell>
  );
}
