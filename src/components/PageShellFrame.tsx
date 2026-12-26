"use client";

import Link from "next/link";
import { createContext, useContext, useEffect, useState } from "react";
import { buildRegionNav, type NavItem, type RegionNavInput } from "@/lib/regionNav";

interface NavSection {
  heading: string;
  items: NavItem[];
}

/** 地域が未指定なら、地域のリンクを出さない */
function buildSections(region?: RegionNavInput): NavSection[] {
  const regionNav = region && buildRegionNav(region);
  return [
    {
      heading: "基本",
      items: [{ label: "トップ", href: "/" }, { label: "地域から探す", href: "/#regions" }, ...(regionNav?.base ?? [])],
    },
    ...(regionNav ? [{ heading: "現在の地域", items: regionNav.current }] : []),
    {
      heading: "サイト情報",
      items: [
        { label: "ご利用ガイド", href: "/#guide" },
        { label: "このサイトについて", href: "/about/" },
      ],
    },
  ];
}

function NavList({ sections, onNavigate }: { sections: NavSection[]; onNavigate?: () => void }) {
  return (
    <>
      {sections.map((section, index) => (
        <div key={section.heading} className={index > 0 ? "mt-4" : undefined}>
          <p className="text-xs font-bold text-gray-400">{section.heading}</p>
          <ul className="mt-1.5 space-y-1">
            {section.items.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={onNavigate}
                  className="block py-0.5 text-sm text-gray-600 hover:text-green-700 hover:underline"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </>
  );
}

/**
 * ページの中から「現在の地域」を差し替える(検索ページで ?m= に既定以外の自治体を指定したとき)。
 * undefined: 差し替えない(PageShell が渡した地域) / null: 地域のリンクを出さない(読み込み中・対応していない地域)。
 */
type RegionOverride = RegionNavInput | null | undefined;
const RegionOverrideContext = createContext<((region: RegionOverride) => void) | undefined>(undefined);

export function useRegionNavOverride(region: RegionOverride): void {
  const setOverride = useContext(RegionOverrideContext);
  const hidden = region === null;
  const name = region?.municipalityName;
  const path = region?.municipalityPath;
  const list = region?.listPath;
  useEffect(() => {
    if (!setOverride) return;
    setOverride(hidden ? null : name && path && list ? { municipalityName: name, municipalityPath: path, listPath: list } : undefined);
    return () => setOverride(undefined);
  }, [setOverride, hidden, name, path, list]);
}

interface PageShellFrameProps {
  region?: RegionNavInput;
  children: React.ReactNode;
}

/**
 * サイト共通の「左サイドナビ＋本文」レイアウト(表示部分)。地域の値は PageShell から受け取る。
 * PCではサイドナビを常時表示し、スマホではハンバーガーメニューに格納する。
 */
export default function PageShellFrame({ region, children }: PageShellFrameProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [override, setOverride] = useState<RegionOverride>(undefined);
  const sections = buildSections(override === undefined ? region : (override ?? undefined));

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6">
      <div className="border-b border-gray-200 py-2 md:hidden">
        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-expanded={menuOpen}
          className="flex items-center gap-1.5 text-sm font-semibold text-gray-700"
        >
          <span aria-hidden="true">≡</span>
          メニュー
        </button>
        {menuOpen && (
          <nav aria-label="サイトメニュー" className="mt-2 border-t border-gray-100 pt-2">
            <NavList sections={sections} onNavigate={() => setMenuOpen(false)} />
          </nav>
        )}
      </div>

      <div className="md:grid md:grid-cols-[170px_1fr] md:gap-8 md:py-6">
        <aside className="hidden md:block">
          <nav aria-label="サイトメニュー" className="sticky top-16 text-sm">
            <NavList sections={sections} />
          </nav>
        </aside>
        <div className="min-w-0">
          <RegionOverrideContext.Provider value={setOverride}>{children}</RegionOverrideContext.Provider>
        </div>
      </div>
    </div>
  );
}
