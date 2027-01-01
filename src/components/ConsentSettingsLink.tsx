"use client";

import { useCallback, useSyncExternalStore } from "react";
import { consent } from "@/lib/consent";

/** 同意の画面の対象となる地域でだけ出る、選び直しの入口。検索結果ページ(同意の画面がない)では出ない。 */
export default function ConsentSettingsLink() {
  const subscribe = useCallback((listener: () => void) => consent.subscribe(listener), []);
  const visible = useSyncExternalStore(subscribe, () => consent.applies(), () => false);
  if (!visible) return null;
  return (
    <p className="text-xs">
      <button type="button" onClick={() => consent.revoke()} className="text-gray-500 underline underline-offset-2 hover:text-green-700">
        Cookieの同意設定を変更
      </button>
    </p>
  );
}
