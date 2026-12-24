import PageShellFrame from "./PageShellFrame";
import { getRegionLinks } from "@/lib/region";

interface PageShellProps {
  children: React.ReactNode;
}

/**
 * サイト共通の「左サイドナビ＋本文」レイアウト。
 * 地域に依存するメニュー項目は、既定の地域(region.ts)の自治体マスターの値から作る。
 * 地域が見つからない場合は、地域のリンクを出さない(他の自治体で補わない)。
 * 表示部分(PageShellFrame)には自治体名と2つのURLだけを渡す(自治体データはクライアントに渡さない)。
 */
export default function PageShell({ children }: PageShellProps) {
  const region = getRegionLinks();
  return (
    <PageShellFrame
      region={region && { municipalityName: region.municipalityName, municipalityPath: region.municipalityPath, listPath: region.listPath }}
    >
      {children}
    </PageShellFrame>
  );
}
