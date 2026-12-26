import type { MunicipalityDataSource, SourceUsageTerms, WasteItem } from "./types";

/**
 * 出典の利用条件と、公開時の出典表記(サーバー側・ビルド時専用)。
 * 自治体の管理情報(data_sources)全体はクライアントへ送らず、表示に必要な項目だけを渡す。
 */

/** 公開できる利用条件(unconfirmed・未記入は公開できない) */
const CONFIRMED_TERMS: readonly SourceUsageTerms[] = ["open_license", "permission", "official_public"];

export function hasConfirmedTerms(source: MunicipalityDataSource): boolean {
  return source.usage_terms !== undefined && CONFIRMED_TERMS.includes(source.usage_terms);
}

/** 帰属表示が必要な出典(CC BY 4.0 など)の表示内容 */
export interface SourceAttributionView {
  title: string;
  url: string;
  publisher: string;
  license: string;
  license_url: string;
  modified: boolean;
  attribution?: string;
}

/** オープンライセンスの出典だけを表示用にする。必要な項目が欠けていれば出さない(ビルド時の検証で止まる)。 */
export function toAttributionViews(sources: readonly MunicipalityDataSource[]): SourceAttributionView[] {
  return sources.flatMap((s) => {
    if (s.usage_terms !== "open_license" || !s.publisher || !s.license || !s.license_url || s.modified === undefined) return [];
    const view: SourceAttributionView = {
      title: s.title,
      url: s.url,
      publisher: s.publisher,
      license: s.license,
      license_url: s.license_url,
      modified: s.modified,
    };
    if (s.attribution) view.attribution = s.attribution;
    return [view];
  });
}

/** 品目が参照する出典(source_refs)のうち、帰属表示が必要なもの。なければ undefined */
export function getItemAttributions(
  item: Pick<WasteItem, "source_refs">,
  sources: readonly MunicipalityDataSource[] | undefined,
): SourceAttributionView[] | undefined {
  const refs = item.source_refs ?? [];
  const views = toAttributionViews((sources ?? []).filter((s) => s.id !== undefined && refs.includes(s.id)));
  return views.length > 0 ? views : undefined;
}
