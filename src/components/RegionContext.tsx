"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { REGION_PENDING_ATTR } from "@/lib/regionNav";

/**
 * メニュー・フッターに出す地域(表示名とURLだけ。自治体データはクライアントに渡さない)。
 * PageShell(サーバー側)が表示中の自治体(なければ既定の地域)の値を渡す。
 */
export interface ClientRegion {
  prefectureName: string;
  prefecturePath: string;
  municipalityName: string;
  municipalityPath: string;
  listPath: string;
}

/**
 * ページの中から地域を差し替える(検索ページで ?m= に既定以外の自治体を指定したとき)。
 * undefined: 差し替えない(PageShell が渡した地域) / null: 地域のリンクを出さない(読み込み中・対応していない地域)。
 */
type RegionOverride = ClientRegion | null | undefined;

interface RegionState {
  region?: ClientRegion;
  /** PageShell が渡した地域のまま(静的なHTMLと同じ)なら true */
  isStatic: boolean;
  setOverride?: (region: RegionOverride) => void;
}

const RegionContext = createContext<RegionState>({ isStatic: true });


export function RegionProvider({ region, children }: { region?: ClientRegion; children: ReactNode }) {
  const [override, setOverride] = useState<RegionOverride>(undefined);
  const value: RegionState =
    override === undefined ? { region, isStatic: true, setOverride } : { region: override ?? undefined, isStatic: false, setOverride };
  return <RegionContext.Provider value={value}>{children}</RegionContext.Provider>;
}

export function useCurrentRegion(): RegionState {
  return useContext(RegionContext);
}

/** 地域のリンクに付ける属性(JSの読み込み前に保留する対象の印) */
export function regionLinkAttrs(isStatic: boolean): { "data-region-links": "static" | "resolved" } {
  return { "data-region-links": isStatic ? "static" : "resolved" };
}

export function useRegionNavOverride(region: RegionOverride): void {
  const { setOverride } = useCurrentRegion();
  const hidden = region === null;
  const prefectureName = region?.prefectureName;
  const prefecturePath = region?.prefecturePath;
  const name = region?.municipalityName;
  const path = region?.municipalityPath;
  const list = region?.listPath;
  useEffect(() => {
    if (!setOverride) return;
    if (hidden) setOverride(null);
    else if (name && path && list)
      setOverride({ prefectureName: prefectureName ?? "", prefecturePath: prefecturePath ?? "", municipalityName: name, municipalityPath: path, listPath: list });
    else {
      // 差し替えない(既定の地域)ときは、静的なHTMLの地域が正しいため保留を解く
      setOverride(undefined);
      document.documentElement.removeAttribute(REGION_PENDING_ATTR);
    }
    return () => {
      setOverride(undefined);
      document.documentElement.removeAttribute(REGION_PENDING_ATTR);
    };
  }, [setOverride, hidden, prefectureName, prefecturePath, name, path, list]);
}
