import Footer from "./Footer";
import PageShellFrame from "./PageShellFrame";
import { RegionProvider } from "./RegionContext";
import { CurrentSearchTargetProvider } from "./SearchIndexProvider";
import { DEFAULT_MUNICIPALITY_ID, getRegionLinks } from "@/lib/region";
import { REGION_PENDING_ATTR } from "@/lib/regionNav";
import { getSearchTarget } from "@/lib/search";

interface PageShellProps {
  children: React.ReactNode;
  /**
   * 表示中のページの自治体(自治体ページ・品目ページ・品目一覧)。メニューの「現在の地域」と、
   * ページ内の検索欄の検索先をこの自治体にする。未指定なら既定の地域(region.ts)。
   */
  municipalityId?: string;
  /**
   * 検索ページ用。URLの ?m= で既定以外の自治体を指定したとき、JSの読み込み前は既定の地域のリンクを出さない
   * (静的なHTMLは全自治体で共通のため。自治体が決まったら RegionContext が表示する)。
   */
  regionFromSearchParam?: boolean;
}

/** ?m= が既定以外の自治体なら <html> に印を付ける(本文の表示前に実行する小さなスクリプト) */
function regionPendingScript(): string {
  return `(function(){try{var m=(new URLSearchParams(location.search).get("m")||"").trim();if(m&&m!==${JSON.stringify(DEFAULT_MUNICIPALITY_ID)})document.documentElement.setAttribute(${JSON.stringify(REGION_PENDING_ATTR)},"")}catch(e){}})();`;
}

/**
 * サイト共通の「左サイドナビ＋本文」レイアウト。
 * 地域に依存するメニュー項目は、表示中の自治体(なければ既定の地域)の自治体マスターの値から作る。
 * 地域が見つからない場合は、地域のリンクを出さない(他の自治体で補わない)。
 * 表示部分(メニュー・フッター)には地域の表示名とURLだけを渡す(自治体データはクライアントに渡さない)。
 * <main> とフッターもここで出す(フッターの地域を表示中の自治体にするため。HTMLの構造は body 直下の header・main・footer のまま)。
 */
export default function PageShell({ children, municipalityId, regionFromSearchParam }: PageShellProps) {
  const region = getRegionLinks(municipalityId);
  return (
    <RegionProvider
      region={
        region && {
          prefectureName: region.prefectureName,
          prefecturePath: region.prefecturePath,
          municipalityName: region.municipalityName,
          municipalityPath: region.municipalityPath,
          listPath: region.listPath,
        }
      }
    >
      {regionFromSearchParam && <script dangerouslySetInnerHTML={{ __html: regionPendingScript() }} />}
      <main className="flex-1">
        <PageShellFrame>
          {municipalityId ? (
            <CurrentSearchTargetProvider target={getSearchTarget(municipalityId)}>{children}</CurrentSearchTargetProvider>
          ) : (
            children
          )}
        </PageShellFrame>
      </main>
      <Footer />
    </RegionProvider>
  );
}
