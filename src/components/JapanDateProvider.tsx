"use client";

import { createContext, useContext, useSyncExternalStore, type ReactNode } from "react";
import { todayInJapan } from "@/lib/ruleChange";

const BuildDateContext = createContext<string>("");

function subscribe(onChange: () => void): () => void {
  // ページを開いたまま日付をまたいだ場合にも切り替わるよう、定期的に確認する。
  const timer = setInterval(onChange, 60_000);
  document.addEventListener("visibilitychange", onChange);
  return () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", onChange);
  };
}

/**
 * 静的エクスポートのHTMLはビルド日の内容で固定されるため、ハイドレーション時は
 * ビルド日(buildDate)で一致させ、直後に閲覧時点の日本の日付へ切り替える。
 * これにより、再ビルドしなくても施行日に表示が切り替わる。
 */
export function JapanDateProvider({ buildDate, children }: { buildDate: string; children: ReactNode }) {
  return <BuildDateContext.Provider value={buildDate}>{children}</BuildDateContext.Provider>;
}

export function useJapanToday(): string {
  const buildDate = useContext(BuildDateContext);
  return useSyncExternalStore(
    subscribe,
    () => todayInJapan(),
    () => buildDate,
  );
}
