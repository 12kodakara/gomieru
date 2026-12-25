import { getItemsByMunicipality } from "@/lib/items";
import { getItemDetailJson } from "@/lib/itemViewData";
import { getSearchIndexMunicipalityIds } from "@/lib/search";

/**
 * 検索結果が1件のときに読み込む、1品目分の詳細(/search-detail/<自治体ID>/<品目ID>.json)。
 * ビルド時に静的なJSONファイルとして出力する。公開中の自治体の公開品目だけを生成する。
 */
export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams(): { municipality: string; file: string }[] {
  return getSearchIndexMunicipalityIds().flatMap((municipality) =>
    getItemsByMunicipality(municipality).map((item) => ({ municipality, file: `${item.id}.json` })),
  );
}

export async function GET(_request: Request, { params }: { params: Promise<{ municipality: string; file: string }> }) {
  const { municipality, file } = await params;
  const json = file.endsWith(".json") ? getItemDetailJson(municipality, file.slice(0, -".json".length)) : undefined;
  if (json === undefined) return new Response("Not Found", { status: 404 });
  return new Response(json, { headers: { "Content-Type": "application/json; charset=utf-8" } });
}
