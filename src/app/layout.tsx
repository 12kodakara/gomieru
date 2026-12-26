import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { JapanDateProvider } from "@/components/JapanDateProvider";
import { SearchIndexProvider } from "@/components/SearchIndexProvider";
import { isMunicipalityPublished } from "@/lib/publication";
import { DEFAULT_MUNICIPALITY_ID } from "@/lib/region";
import { getSearchIndexVersion } from "@/lib/search";
import { todayInJapan } from "@/lib/ruleChange";
import { SITE_DESCRIPTION, SITE_NAME, SITE_TAGLINE, SITE_URL } from "@/lib/site";

// 本文・見出しはOSの標準フォント(globals.cssの --font-sans。WindowsはBIZ UDPゴシックを優先)を使い、
// Webフォントは配信しない(PERF-05B)。本文用のWebフォントは1ページ200〜530KBあり、
// 低速回線で表示を大きく遅らせていたため。
//
// ロゴ「ごみえる」だけは現行のデザインを保つため、BIZ UDPGothic Bold から
// この4文字だけを取り出したサブセット(約1.6KB・ヒンティングなし)を使う。
// - 元: Google Fonts の BIZUDPGothic-Bold.ttf(SIL Open Font License 1.1、Reserved Font Name なし)
// - 作成: fonttools の pyftsubset で「ごみえる」の4文字・WOFF2・ヒンティングなし。
//   著作権表示とライセンス文はフォント内(name テーブル)に保持し、同じフォルダに OFL.txt を置く。
// - サイト名を変える場合は、新しい文字でサブセットを作り直す。
const logoFont = localFont({
  src: "./fonts/biz-udpgothic-bold-logo.woff2",
  weight: "700",
  style: "normal",
  display: "swap",
  // ロゴ用の1ファイルだけなので先読みする(全ページのヘッダーで使う)
  preload: true,
  // 4文字だけのフォントのため、Arialによる代替フォントの寸法調整は使わない(漢字・かなはOSのフォントで代替)
  adjustFontFallback: false,
  variable: "--font-logo-face",
});

const DEFAULT_TITLE = `${SITE_TAGLINE}｜${SITE_NAME}`;

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: DEFAULT_TITLE,
    template: `%s｜${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  openGraph: {
    type: "website",
    locale: "ja_JP",
    siteName: SITE_NAME,
    title: DEFAULT_TITLE,
    description: SITE_DESCRIPTION,
  },
  twitter: {
    card: "summary_large_image",
    title: DEFAULT_TITLE,
    description: SITE_DESCRIPTION,
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // 検索欄・検索結果が既定で使う自治体と索引の版(既定の地域が公開中のときだけ)
  const searchTarget = isMunicipalityPublished(DEFAULT_MUNICIPALITY_ID)
    ? { municipalityId: DEFAULT_MUNICIPALITY_ID, version: getSearchIndexVersion(DEFAULT_MUNICIPALITY_ID) }
    : undefined;

  return (
    <html lang="ja" className={`h-full ${logoFont.variable}`}>
      <head>
        {/* Google AdSense（サイト所有権確認用）。全ページ共通のためルートレイアウトに置く。 */}
        <script
          async
          src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-7076920165915227"
          crossOrigin="anonymous"
        ></script>
      </head>
      <body className="flex min-h-full flex-col bg-background font-sans text-foreground antialiased">
        <div aria-hidden="true" className="site-decor">
          <span className="d1" />
          <span className="d2" />
          <span className="d3" />
        </div>
        <Header />
        <main className="flex-1">
          <JapanDateProvider buildDate={todayInJapan()}>
            <SearchIndexProvider target={searchTarget}>{children}</SearchIndexProvider>
          </JapanDateProvider>
        </main>
        <Footer />
      </body>
    </html>
  );
}
