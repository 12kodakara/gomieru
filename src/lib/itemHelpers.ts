import type { Municipality, WasteItem } from "./types";

/**
 * 品目の表示用の小さな関数(クライアント・サーバー共通)。品目データ(items.ts)を読み込まないため、
 * クライアント部品からはこちらを使う。items.ts からも同じものを再公開している。
 */

export function getItemPath(item: Pick<WasteItem, "id">, municipality: Pick<Municipality, "id" | "prefecture_id">): string {
  return `/${municipality.prefecture_id}/${municipality.id}/${item.id}/`;
}

export function getItemSourceUrl(item: WasteItem): string | undefined {
  return item.source_url ?? item.official_url;
}

export function getItemCheckedAt(item: WasteItem): string | undefined {
  return item.source_checked_at ?? item.last_checked;
}

export function getItemSourceTitle(item: WasteItem, municipality: Pick<Municipality, "name">): string {
  return item.source_title ?? `${municipality.name}公式サイト`;
}
