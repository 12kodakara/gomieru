"use client";

import { useEffect } from "react";

/**
 * このページから別のページへのサイト内リンクを、ページの全読み込みにする(検索結果ページ用)。
 * 画面内の切り替えのままだと、移動先で広告コードが読み込まれず、戻ったときに検索ページのURLが
 * 広告コードから見える。
 */
export default function FullPageNavigation() {
  useEffect(() => {
    function handleClick(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!link || (link.target && link.target !== "_self") || link.hasAttribute("download")) return;
      const url = new URL(link.href);
      if (url.origin !== window.location.origin) return;
      if (url.hash && url.pathname === window.location.pathname && url.search === window.location.search) return;
      // Link は preventDefault 済みのクリックでは画面内の切り替えをしない
      event.preventDefault();
      window.location.assign(url.href);
    }
    window.addEventListener("click", handleClick, true);
    return () => window.removeEventListener("click", handleClick, true);
  }, []);
  return null;
}
