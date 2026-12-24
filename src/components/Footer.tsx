import Link from "next/link";
import Disclaimer from "./Disclaimer";
import { getRegionLinks } from "@/lib/region";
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

export default function Footer() {
  // 既定の地域(region.ts)が見つからない場合は、地域のリンクを出さない
  const region = getRegionLinks();

  return (
    <footer className="border-t border-gray-100 bg-gray-50">
      <div className="mx-auto max-w-5xl space-y-4 px-4 py-8 sm:px-6">
        <Disclaimer />
        <nav className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500">
          <Link href="/" className="hover:text-green-700">
            トップ
          </Link>
          {region && (
            <>
              <Link href={region.prefecturePath} className="hover:text-green-700">
                {region.prefectureName}
              </Link>
              <Link href={region.municipalityPath} className="hover:text-green-700">
                {region.municipalityName}
              </Link>
            </>
          )}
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
        <p className="text-xs text-gray-400">
          © {new Date().getFullYear()} {SITE_NAME}
        </p>
      </div>
    </footer>
  );
}
