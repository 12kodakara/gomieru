import type { Category, Municipality, WasteItem } from "./types";

/**
 * 制度変更(施行日つきルール)の適用判定。
 * 日付はすべて日本時間の "YYYY-MM-DD" 文字列で扱い、文字列比較で前後を判定する。
 */
export function todayInJapan(now: Date = new Date()): string {
  // 日本は夏時間がないため、UTC+9時間の固定オフセットで求められる。
  return new Date(now.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function isInEffect(effectiveFrom: string | undefined, today: string): boolean {
  return effectiveFrom === undefined || today >= effectiveFrom;
}

/** 施行日以降なら変更後の内容を重ねた品目を返す。施行日前・変更なしの品目はそのまま返す。 */
export function resolveItem(item: WasteItem, today: string): WasteItem {
  const change = item.rule_change;
  if (!change?.patch || !isInEffect(change.effective_from, today)) return item;
  return { ...item, ...change.patch };
}

/** 施行日前の分類(プラスチック等)を除いた、その日に有効な分類一覧。 */
export function getActiveCategories(municipality: Municipality, today: string): Category[] {
  return municipality.categories.filter((category) => isInEffect(category.effective_from, today));
}

export function formatJapaneseDate(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  return `${year}年${month}月${day}日`;
}

/** 施行日の前日(旧ルールの最終日)。 */
export function getLastDayBefore(date: string): string {
  const previous = new Date(`${date}T00:00:00Z`);
  previous.setUTCDate(previous.getUTCDate() - 1);
  return previous.toISOString().slice(0, 10);
}
