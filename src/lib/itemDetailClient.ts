"use client";

import type { RelatedItemLinks } from "./itemViews";
import type { SourceAttributionView } from "./sourceAttribution";
import type { WasteItem } from "./types";

/**
 * 検索結果が1件のときの品目の詳細(/search-detail/<自治体ID>/<品目ID>.json)の読み込み(ブラウザ側)。
 * 1品目分だけを取得する。同じ品目は1回だけ取得し、失敗したときは次の操作で取得し直す。
 * 別の自治体・別の品目のデータが返った場合は失敗とし、他のデータで補わない。
 */

export interface ItemDetail {
  municipality_id: string;
  item: WasteItem;
  related: RelatedItemLinks;
  attributions?: SourceAttributionView[];
}

const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const cache = new Map<string, Promise<ItemDetail>>();

export function itemDetailUrl(municipalityId: string, itemId: string, version?: string): string {
  return `/search-detail/${municipalityId}/${itemId}.json${version ? `?v=${version}` : ""}`;
}

async function fetchItemDetail(municipalityId: string, itemId: string, version?: string): Promise<ItemDetail> {
  const response = await fetch(itemDetailUrl(municipalityId, itemId, version));
  if (!response.ok) throw new Error(`item detail: ${response.status}`);
  const detail = (await response.json()) as ItemDetail;
  if (detail?.municipality_id !== municipalityId || detail.item?.id !== itemId || detail.item.municipality_id !== municipalityId) {
    throw new Error("item detail: mismatch");
  }
  return detail;
}

export function loadItemDetail(municipalityId: string, itemId: string, version?: string): Promise<ItemDetail> {
  if (!ID_PATTERN.test(municipalityId) || !ID_PATTERN.test(itemId)) return Promise.reject(new Error("item detail: invalid id"));
  const key = `${municipalityId}/${itemId}?${version ?? ""}`;
  let promise = cache.get(key);
  if (!promise) {
    promise = fetchItemDetail(municipalityId, itemId, version);
    cache.set(key, promise);
    promise.catch(() => {
      if (cache.get(key) === promise) cache.delete(key);
    });
  }
  return promise;
}
