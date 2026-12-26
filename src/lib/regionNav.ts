/**
 * サイドメニューのうち、地域に依存するリンクを作る。クライアント部品から使うため、
 * 自治体データを読み込まない(他のモジュールを import しない)こと。
 */
/**
 * JSの読み込み前に、静的なHTMLの地域(既定の地域)を表示しないようにする印(<html> の属性)。
 * 検索ページで ?m= に既定以外の自治体を指定したとき、PageShell のインラインのスクリプトが付ける。
 * 付いている間は、静的なHTMLの地域のリンク(data-region-links="static")を出さない(globals.css)。
 */
export const REGION_PENDING_ATTR = "data-region-pending";

export interface NavItem {
  label: string;
  href: string;
}

/** メニューに必要な地域の値だけ(ページごとのデータに埋め込まれるため最小限にする) */
export interface RegionNavInput {
  municipalityName: string;
  municipalityPath: string;
  listPath: string;
}

export interface RegionNav {
  base: NavItem[];
  current: NavItem[];
}

export function buildRegionNav(region: RegionNavInput): RegionNav {
  return {
    base: [
      { label: "ごみの種類", href: `${region.municipalityPath}#categories` },
      { label: "品目一覧", href: region.listPath },
    ],
    current: [
      { label: `${region.municipalityName}トップ`, href: region.municipalityPath },
      { label: "よく調べる品目", href: `${region.municipalityPath}#popular` },
    ],
  };
}
