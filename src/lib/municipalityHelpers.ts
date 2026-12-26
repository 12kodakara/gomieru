import type { Category, Municipality } from "./types";

/**
 * 自治体オブジェクトを受け取って使う小さな関数(クライアント部品からも使う)。
 * 自治体マスター(municipalities.json)を読み込まないこと。読み込むと、未公開の自治体を含む
 * 全自治体の情報がクライアントのJSに入ってしまう。自治体の一覧・検索は municipality.ts(サーバー側)で行う。
 */
export function getMunicipalityPath(municipality: Pick<Municipality, "id" | "prefecture_id">): string {
  return `/${municipality.prefecture_id}/${municipality.id}/`;
}

/** 自治体の品目一覧のURL */
export function getMunicipalityListPath(municipality: Pick<Municipality, "id" | "prefecture_id">): string {
  return `${getMunicipalityPath(municipality)}list/`;
}

export function getCategoryById(municipality: Pick<Municipality, "categories">, categoryId: string): Category | undefined {
  return municipality.categories.find((c) => c.id === categoryId);
}
