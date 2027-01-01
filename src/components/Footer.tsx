import Link from "next/link";
import ConsentSettingsLink from "./ConsentSettingsLink";
import Disclaimer from "./Disclaimer";
import FooterRegionLinks from "./FooterRegionLinks";
import { MEASUREMENT_ID } from "@/lib/analytics";
import { SITE_NAME } from "@/lib/site";

/**
 * このサイトについて／プライバシーポリシー／お問い合わせ等のページを追加する際は
 * ここに {name, href} を追記するだけでフッターに表示される（AdSense審査対応）。
 * ページが存在しない項目を並べると空リンクになるため、作成済みのものだけ追加すること。
 */
const POLICY_LINKS: { name: string; href: string }[] = [
  { name: "このサイトについて", href: "/about/" },
  { name: "プライバシーポリシー", href: "/privacy/" },
  { name: "お問い合わせ", href: "/contact/" },
];

/** 地域のリンクは、表示中の自治体(PageShell の RegionProvider。なければ既定の地域)のもの */
export default function Footer() {
  return (
    <footer className="border-t border-gray-100 bg-gray-50">
      <div className="mx-auto max-w-5xl space-y-4 px-4 py-8 sm:px-6">
        <Disclaimer />
        <nav className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500">
          <Link href="/" className="hover:text-green-700">
            トップ
          </Link>
          <FooterRegionLinks />
        </nav>
        {POLICY_LINKS.length > 0 && (
          <nav className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500">
            {POLICY_LINKS.map((link) => (
              <Link key={link.href} href={link.href} className="hover:text-green-700">
                {link.name}
              </Link>
            ))}
          </nav>
        )}
        {/* 解析を有効にしたビルドだけ。無効なら同意の状態を読まず、画面も変えない */}
        {MEASUREMENT_ID && <ConsentSettingsLink />}
        <p className="text-xs text-gray-400">
          © {new Date().getFullYear()} {SITE_NAME}
        </p>
      </div>
    </footer>
  );
}
