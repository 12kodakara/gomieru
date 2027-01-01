"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";
import { MEASUREMENT_ID } from "@/lib/analytics";
import { isSearchPath } from "@/lib/privacy";

/**
 * Google AdSense の広告コード。検索結果ページの文書では出さない(URLに入力した文字が入るため)。
 * 最初に表示したページで決めて変えない。検索ページとの行き来はページの全読み込みにしているので
 * (SearchBox・FullPageNavigation)、読み込み済みの広告コードが検索ページのURLを見ることはない。
 */
export default function AdSenseScript() {
  const pathname = usePathname();
  const [enabled] = useState(() => !isSearchPath(pathname));
  if (!enabled) return null;
  return (
    <>
      <script
        async
        src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-7076920165915227"
        crossOrigin="anonymous"
      ></script>
      {/* 同意管理(プライバシーとメッセージ)のタグ。解析の同意状態を読むため、計測を有効にしたビルドだけで読み込む。
          広告タグ任せでは、日本からの表示で読み込まれず「対象外」も確認できなかった(2026-12-31に確認) */}
      {MEASUREMENT_ID && <script async src="https://fundingchoicesmessages.google.com/i/pub-7076920165915227?ers=1"></script>}
    </>
  );
}
