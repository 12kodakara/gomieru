import { getSearchIndexJson, getSearchIndexMunicipalityIds } from "@/lib/search";

/**
 * 自治体ごとの検索索引(/search-index/<自治体ID>.json)。ビルド時に静的なJSONファイルとして出力する。
 * 公開中の自治体の分だけ生成し、公開できる品目だけを入れる(search.ts の buildSearchIndex)。
 */
export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams(): { file: string }[] {
  return getSearchIndexMunicipalityIds().map((id) => ({ file: `${id}.json` }));
}

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const json = file.endsWith(".json") ? getSearchIndexJson(file.slice(0, -".json".length)) : undefined;
  if (json === undefined) return new Response("Not Found", { status: 404 });
  return new Response(json, { headers: { "Content-Type": "application/json; charset=utf-8" } });
}
