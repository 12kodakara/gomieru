// テスト共通の補助関数。自治体の一覧はデータから取得し、件数などの固定値を持たない。
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

export const ROOT = path.resolve(fileURLToPath(new URL("../../", import.meta.url)));
export const OUT = path.join(ROOT, "out");

export const { getMunicipalities, getMunicipalityById, getPrefectures, getMunicipalityPath } = await import("@/lib/municipality");
export const items = await import("@/lib/items");
export const search = await import("@/lib/search");
export const ruleChange = await import("@/lib/ruleChange");
export const { getMunicipalityRules } = await import("@/lib/municipalityRules");
export const { validateItems } = await import("@/lib/validateItems");
export const { walkChecker } = await import("@/lib/plasticChecker");
export const { SITE_URL } = await import("@/lib/site");

/** src/data/<dir>/<自治体ID>.json を読む(無ければ undefined)。 */
export function readMunicipalityData(dir, municipalityId) {
  const file = path.join(ROOT, "src", "data", dir, `${municipalityId}.json`);
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : undefined;
}

/** 自治体ごとの検査日。制度変更がある自治体は施行日の前日と当日、ない自治体は今日だけ。 */
export function checkDates(municipalityId) {
  const changes = readMunicipalityData("rule-changes", municipalityId);
  const dates = [ruleChange.todayInJapan()];
  if (changes?.effective_from) dates.push(ruleChange.getLastDayBefore(changes.effective_from), changes.effective_from);
  return [...new Set(dates)];
}

/** 失敗時に原因を特定しやすいよう、該当項目を最大20件まで並べる。 */
export function listOf(values) {
  const list = [...values];
  return list.length > 20 ? `${list.slice(0, 20).join(" / ")} …ほか${list.length - 20}件` : list.join(" / ");
}

/** out/ 以下のHTMLファイル(_next を除く)を、out からの相対パスで返す。 */
export function listHtml(dir = OUT, rel = "") {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? e.name === "_next" ? [] : listHtml(path.join(dir, e.name), `${rel}${e.name}/`)
      : e.name.endsWith(".html") ? [`${rel}${e.name}`] : [],
  );
}

export const hasBuild = existsSync(path.join(OUT, "index.html")) && statSync(OUT).isDirectory();
