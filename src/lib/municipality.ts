/**
 * 自治体マスター(都道府県・自治体の一覧)。サーバー側(ページ生成・検証)専用。
 * クライアント部品から読み込まないこと(未公開の自治体を含む全自治体の情報がJSに入るため)。
 */
import prefecturesData from "@/data/prefectures.json";
import municipalitiesData from "@/data/municipalities.json";
import type { Municipality, Prefecture } from "./types";

const prefectures = prefecturesData as Prefecture[];
const municipalities = municipalitiesData as Municipality[];

export function getPrefectures(): Prefecture[] {
  return prefectures;
}

export function getPrefectureById(id: string): Prefecture | undefined {
  return prefectures.find((p) => p.id === id);
}

export function getMunicipalities(): Municipality[] {
  return municipalities;
}

export function getMunicipalitiesByPrefecture(prefectureId: string): Municipality[] {
  return municipalities.filter((m) => m.prefecture_id === prefectureId);
}

export function getMunicipalityById(id: string): Municipality | undefined {
  return municipalities.find((m) => m.id === id);
}

// 自治体オブジェクトだけを使う関数は municipalityHelpers.ts にある(クライアント部品はそちらを使う)
export { getCategoryById, getMunicipalityListPath, getMunicipalityPath } from "./municipalityHelpers";
