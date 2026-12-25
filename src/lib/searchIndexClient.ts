"use client";

import { useEffect, useState } from "react";
import type { SearchIndex } from "./searchCore";

/**
 * 検索索引の読み込み(ブラウザ側)。選んだ自治体の索引(/search-index/<自治体ID>.json)だけを取得する。
 * 同じ自治体の索引は1回だけ取得し、ページ内で使い回す(失敗したときは次の操作で取得し直す)。
 * 取得できない・別の自治体の索引が返った場合は失敗とし、他の自治体の索引で補わない。
 */

export type SearchIndexFailure = "unsupported" | "network";

export class SearchIndexError extends Error {
  readonly reason: SearchIndexFailure;
  constructor(reason: SearchIndexFailure) {
    super(`search index: ${reason}`);
    this.reason = reason;
  }
}

const MUNICIPALITY_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const cache = new Map<string, Promise<SearchIndex>>();

export function isValidMunicipalityId(value: string): boolean {
  return MUNICIPALITY_ID_PATTERN.test(value);
}

export function searchIndexUrl(municipalityId: string, version?: string): string {
  return `/search-index/${municipalityId}.json${version ? `?v=${version}` : ""}`;
}

async function fetchSearchIndex(municipalityId: string, version?: string): Promise<SearchIndex> {
  let response: Response;
  try {
    response = await fetch(searchIndexUrl(municipalityId, version));
  } catch {
    throw new SearchIndexError("network");
  }
  if (response.status === 404) throw new SearchIndexError("unsupported");
  if (!response.ok) throw new SearchIndexError("network");
  let index: SearchIndex;
  try {
    index = (await response.json()) as SearchIndex;
  } catch {
    throw new SearchIndexError("network");
  }
  if (index?.municipality?.id !== municipalityId || !Array.isArray(index.items)) throw new SearchIndexError("unsupported");
  return index;
}

export function loadSearchIndex(municipalityId: string, version?: string): Promise<SearchIndex> {
  if (!isValidMunicipalityId(municipalityId)) return Promise.reject(new SearchIndexError("unsupported"));
  const key = `${municipalityId}?${version ?? ""}`;
  let promise = cache.get(key);
  if (!promise) {
    promise = fetchSearchIndex(municipalityId, version);
    cache.set(key, promise);
    // 失敗した取得は残さない(通信が戻れば次の操作で取得し直せるようにする)
    promise.catch(() => {
      if (cache.get(key) === promise) cache.delete(key);
    });
  }
  return promise;
}

export type SearchIndexState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; index: SearchIndex }
  | { status: "error"; reason: SearchIndexFailure };

type Loaded = { key: string; index?: SearchIndex; reason?: SearchIndexFailure };

/**
 * 自治体IDの索引を読み込む。municipalityId が undefined なら読み込まない(idle)。
 * 結果は読み込んだ自治体IDと組にして持ち、自治体が変わったら読み込み直すまで loading を返す
 * (切り替える前の自治体の索引で検索しない)。retryKey を変えると、失敗後に取得し直す。
 */
export function useSearchIndex(municipalityId: string | undefined, version?: string, retryKey = 0): SearchIndexState {
  const key = municipalityId === undefined ? undefined : `${municipalityId}?${version ?? ""}#${retryKey}`;
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    if (municipalityId === undefined || key === undefined) return;
    let active = true;
    loadSearchIndex(municipalityId, version).then(
      (index) => {
        if (active) setLoaded({ key, index });
      },
      (error: unknown) => {
        if (active) setLoaded({ key, reason: error instanceof SearchIndexError ? error.reason : "network" });
      },
    );
    return () => {
      active = false;
    };
  }, [municipalityId, version, key]);

  if (key === undefined) return { status: "idle" };
  if (!loaded || loaded.key !== key) return { status: "loading" };
  if (loaded.index) return { status: "ready", index: loaded.index };
  return { status: "error", reason: loaded.reason ?? "network" };
}
