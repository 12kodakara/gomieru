import PageShellFrame from "./PageShellFrame";
import { CurrentSearchTargetProvider } from "./SearchIndexProvider";
import { getRegionLinks } from "@/lib/region";
import { getSearchTarget } from "@/lib/search";

interface PageShellProps {
  children: React.ReactNode;
  /**
   * 表示中のページの自治体(自治体ページ・品目ページ・品目一覧)。メニューの「現在の地域」と、
   * ページ内の検索欄の検索先をこの自治体にする。未指定なら既定の地域(region.ts)。
   */
  municipalityId?: string;
}

/**
 * サイト共通の「左サイドナビ＋本文」レイアウト。
 * 地域に依存するメニュー項目は、表示中の自治体(なければ既定の地域)の自治体マスターの値から作る。
 * 地域が見つからない場合は、地域のリンクを出さない(他の自治体で補わない)。
 * 表示部分(PageShellFrame)には自治体名と2つのURLだけを渡す(自治体データはクライアントに渡さない)。
 */
export default function PageShell({ children, municipalityId }: PageShellProps) {
  const region = getRegionLinks(municipalityId);
  return (
    <PageShellFrame
      region={region && { municipalityName: region.municipalityName, municipalityPath: region.municipalityPath, listPath: region.listPath }}
    >
      {municipalityId ? (
        <CurrentSearchTargetProvider target={getSearchTarget(municipalityId)}>{children}</CurrentSearchTargetProvider>
      ) : (
        children
      )}
    </PageShellFrame>
  );
}
