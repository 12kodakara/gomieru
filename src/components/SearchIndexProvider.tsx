"use client";

import { createContext, useContext, type ReactNode } from "react";

/**
 * 検索欄・検索結果が既定で使う自治体と、その索引の版。layout.tsx(サーバー側)から渡す。
 * 既定の地域(region.ts)が公開されていなければ undefined で、検索は「対応する地域がない」扱いになる。
 * 全自治体の一覧は渡さない(自治体数が増えても各ページの配信量が増えないようにする)。
 */
export interface SearchIndexTarget {
  municipalityId: string;
  version?: string;
}

const SearchIndexContext = createContext<SearchIndexTarget | undefined>(undefined);

export function SearchIndexProvider({ target, children }: { target?: SearchIndexTarget; children: ReactNode }) {
  return <SearchIndexContext.Provider value={target}>{children}</SearchIndexContext.Provider>;
}

export function useDefaultSearchTarget(): SearchIndexTarget | undefined {
  return useContext(SearchIndexContext);
}
