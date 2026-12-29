import { getCategoryById, getMunicipalityPath } from "./municipalityHelpers";
import { isInEffect } from "./ruleChange";
import type { Category, MunicipalityFeature, WasteItem } from "./types";

/**
 * 検索の中核(クライアント・サーバー共通)。自治体ごとの検索索引(SearchIndex)だけを使い、
 * 品目データや自治体マスターを読み込まない。索引はビルド時に search.ts で作り、
 * /search-index/<自治体ID>.json として配信する。1つの索引には1つの自治体の公開品目だけが入る。
 */

export interface SearchIndexMunicipality {
  id: string;
  prefecture_id: string;
  /** 都道府県名(検索ページで既定以外の自治体を指定したときの、メニュー・フッターの地域の表示に使う) */
  prefecture_name?: string;
  name: string;
  name_kana: string;
  categories: Category[];
  /** 自治体固有の機能の設定(検索結果1件時の案内に使う) */
  features: MunicipalityFeature[];
}

/** 索引の品目。検索・候補・結果一覧の表示に必要な項目だけを持つ(本文・注意点・出典は持たない) */
export interface SearchIndexItem {
  id: string;
  name: string;
  aliases: string[];
  category: string;
  disposal_method?: string;
  /** 施行日以降に変わる分別(制度変更の patch のうち、分類と出し方だけ) */
  change?: { effective_from: string; category?: string; disposal_method?: string };
}

export interface SearchIndex {
  municipality: SearchIndexMunicipality;
  /** 検索語(正規化済み)ごとに、結果から除く品目ID(この自治体だけの誤ヒット対策) */
  exclusions: Record<string, string[]>;
  items: SearchIndexItem[];
  /** 品目の詳細データ(/search-detail/)の版。検索結果1件のときに読み込むURLに付ける */
  detail_version?: string;
}

export interface IndexSearchResult {
  id: string;
  name: string;
  category?: Category;
  disposalMethod?: string;
  municipalityName: string;
  href: string;
}

function toHiragana(value: string): string {
  return value.replace(/[ァ-ヶ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60));
}

/**
 * 全角/半角・ひらがな/カタカナ・大文字/小文字・空白の違いを吸収して比較できるようにする。
 * 例: "チャリ" と "ちゃり"、"電子 レンジ" と "電子レンジ" は同一視される。
 */
export function normalizeQuery(value: string): string {
  return toHiragana(value.normalize("NFKC")).trim().toLowerCase().replace(/\s+/g, "");
}

/**
 * 検索語の末尾に付いても、調べたい品目が変わらない言い回し(正規化後の文字列)。
 * 末尾だけを外し、語の途中は変えない。「ごみ」は「生ごみ」などの品目名があるため含めない。
 */
const QUERY_SUFFIX = /の?(?:捨て方|捨てかた|すてかた|処分の仕方|処分方法|処分|出し方|分別方法|分別)$/;

/**
 * 照合に使う検索語(正規化 + 末尾の言い回しの除去)。
 * 品目名・別名と完全に一致する語(例: 別名「自転車の処分」)は、そのまま使う。
 * 外すと何も残らない語や「ごみ」だけになる語も、そのまま使う。
 */
function toSearchTerm(index: SearchIndex, rawQuery: string): string {
  const query = normalizeQuery(rawQuery);
  if (!QUERY_SUFFIX.test(query)) return query;
  if (index.items.some((item) => candidatesOf(item).includes(query))) return query;
  const term = query.replace(QUERY_SUFFIX, "");
  return term === "" || term === "ごみ" ? query : term;
}

function candidatesOf(item: SearchIndexItem): string[] {
  return [item.name, ...item.aliases].map(normalizeQuery);
}

/** 区切り(空白・読点・中黒など)ごとの語。末尾の言い回しは外す */
function toQueryTokens(rawQuery: string): string[] {
  return rawQuery
    .normalize("NFKC")
    .split(/[\s、,・/]+/)
    .map((token) => normalizeQuery(token).replace(QUERY_SUFFIX, ""))
    .filter((token) => token !== "");
}

/** 2文字のかな(正規化後)。別の語の中にも現れやすい(例:「おいしい」の中の「いし」) */
const SHORT_KANA = /^[ぁ-ゖー]{2}$/;

/**
 * 短いかなの別名が、検索語の中の「調べたい物」の位置にあるか。
 * 語の末尾(「パイプいす」)か、直後が「を」「は」「って」(「かさは何ごみ」)の場合だけ。
 */
function containsShortAlias(term: string, tokens: string[], alias: string): boolean {
  if (tokens.some((token) => token.endsWith(alias)) || term.endsWith(alias)) return true;
  return ["を", "は", "って"].some((particle) => term.startsWith(alias + particle));
}

/**
 * 1文字(品目名またはalias)は完全一致の場合だけマッチさせる。
 * 「石」が「石油ファンヒーター」のような無関係な複合語に部分一致してしまう
 * ような誤誘導を防ぐための一般ルール。特定の品目名をハードコードするのでは
 * なく、候補の文字数だけで判定するため、将来1文字の品目・aliasが増えても
 * 自動的に適用される。2文字以上の候補は双方向の部分一致を許可する。
 * ただし2文字のかなの別名が検索語に含まれるだけの場合は、位置も確認する。
 * 品目名と、漢字・英数字の別名には、この条件を付けない。
 */
function matchedCandidates(item: SearchIndexItem, term: string, tokens: string[]): string[] {
  return candidatesOf(item).filter((candidate, position) => {
    if (Array.from(candidate).length === 1) {
      return candidate === term;
    }
    if (candidate.includes(term)) return true;
    if (!term.includes(candidate)) return false;
    // 先頭は品目名、以降が別名
    return position === 0 || !SHORT_KANA.test(candidate) || containsShortAlias(term, tokens, candidate);
  });
}

/** 除外条件は、入力された語と、照合に使う語のどちらで指定されていても適用する */
function isExcluded(index: SearchIndex, itemId: string, ...queries: string[]): boolean {
  return queries.some((query) => index.exclusions[query]?.includes(itemId) ?? false);
}

/** today(日本時間の日付)時点の分類と出し方 */
export function resolveIndexEntry(
  item: Pick<SearchIndexItem, "category" | "disposal_method" | "change">,
  today: string,
): { category: string; disposal_method?: string } {
  const change = item.change;
  if (!change || !isInEffect(change.effective_from, today)) return { category: item.category, disposal_method: item.disposal_method };
  return {
    category: change.category ?? item.category,
    disposal_method: "disposal_method" in change ? change.disposal_method : item.disposal_method,
  };
}

/** 索引の品目を today 時点の分別で表示用の結果にする */
export function toIndexResult(index: SearchIndex, item: SearchIndexItem, today: string): IndexSearchResult {
  const resolved = resolveIndexEntry(item, today);
  return {
    id: item.id,
    name: item.name,
    category: getCategoryById(index.municipality, resolved.category),
    disposalMethod: resolved.disposal_method,
    municipalityName: index.municipality.name,
    href: `${getMunicipalityPath(index.municipality)}${item.id}/`,
  };
}

/**
 * 検索結果。品目名の完全一致、別名の完全一致、部分一致の順(同じ順位は索引の並び順)。
 * today 時点で有効な分別を反映する。
 *
 * 検索語の中に、ある品目の名前と、それを含むより長い名前の両方がある場合
 * (例:「ガステーブル」の中の「テーブル」)は、短い名前だけで一致した品目を出さない。
 */
export function searchIndex(index: SearchIndex, rawQuery: string, today: string): IndexSearchResult[] {
  const query = normalizeQuery(rawQuery);
  if (!query) return [];
  const term = toSearchTerm(index, rawQuery);
  const tokens = toQueryTokens(rawQuery);
  const matches = index.items
    .filter((item) => !isExcluded(index, item.id, query, term))
    .map((item) => ({ item, candidates: matchedCandidates(item, term, tokens) }))
    .filter((match) => match.candidates.length > 0);
  const contained = matches.flatMap((match) => match.candidates.filter((candidate) => term.includes(candidate)));
  // 短い名前が、長い名前の外側にも現れる場合は残す
  const isShadowed = (candidate: string) =>
    candidate !== term &&
    term.includes(candidate) &&
    contained.some((longer) => longer !== candidate && longer.includes(candidate) && !term.split(longer).join(" ").includes(candidate));
  const rank = ({ item }: { item: SearchIndexItem }) =>
    normalizeQuery(item.name) === term ? 0 : candidatesOf(item).includes(term) ? 1 : 2;
  return matches
    .filter((match) => !match.candidates.every(isShadowed))
    .sort((a, b) => rank(a) - rank(b))
    .map(({ item }) => toIndexResult(index, item, today));
}

/**
 * 検索候補。スコアが低いほど優先表示:
 * 0=name完全一致 1=alias完全一致 2=name前方一致 3=nameに含む 4=aliasに含む。
 * いずれにも一致しない品目は出さない。検索語の扱いと除外は、検索結果と同じ。
 */
export function suggestFromIndex(index: SearchIndex, rawQuery: string, today: string, limit: number): IndexSearchResult[] {
  const query = normalizeQuery(rawQuery);
  if (!query) return [];
  const term = toSearchTerm(index, rawQuery);
  const matches: { item: SearchIndexItem; score: number }[] = [];
  for (const item of index.items) {
    if (isExcluded(index, item.id, query, term)) continue;
    const name = normalizeQuery(item.name);
    const aliases = item.aliases.map(normalizeQuery);
    if (name === term) matches.push({ item, score: 0 });
    else if (aliases.includes(term)) matches.push({ item, score: 1 });
    else if (name.startsWith(term)) matches.push({ item, score: 2 });
    else if (name.includes(term)) matches.push({ item, score: 3 });
    else if (aliases.some((alias) => alias.includes(term))) matches.push({ item, score: 4 });
  }
  return matches
    .sort((a, b) => a.score - b.score)
    .slice(0, limit)
    .map(({ item }) => toIndexResult(index, item, today));
}

/** 制度変更の patch のうち、分類と出し方だけを取り出す(どちらも変わらなければ undefined) */
export function toIndexChange(item: WasteItem): SearchIndexItem["change"] {
  const patch = item.rule_change?.patch;
  if (!item.rule_change?.effective_from || !patch || !("category" in patch || "disposal_method" in patch)) return undefined;
  const change: NonNullable<SearchIndexItem["change"]> = { effective_from: item.rule_change.effective_from };
  if (patch.category !== undefined) change.category = patch.category;
  if ("disposal_method" in patch) change.disposal_method = patch.disposal_method;
  return change;
}

/**
 * 1つの自治体の検索索引を作る(ビルド時)。items には公開できる品目だけを渡すこと。
 * 除外条件は、この自治体のものだけを渡す(検索語は正規化して持つ)。
 */
export function createSearchIndex(
  municipality: SearchIndexMunicipality,
  items: WasteItem[],
  exclusions: { query: string; exclude_item_ids: string[] }[],
): SearchIndex {
  const normalizedExclusions: Record<string, string[]> = {};
  for (const e of exclusions) normalizedExclusions[normalizeQuery(e.query)] = [...e.exclude_item_ids];
  return {
    municipality,
    exclusions: normalizedExclusions,
    items: items.map((item) => {
      const entry: SearchIndexItem = { id: item.id, name: item.name, aliases: item.aliases, category: item.category };
      if (item.disposal_method !== undefined) entry.disposal_method = item.disposal_method;
      const change = toIndexChange(item);
      if (change) entry.change = change;
      return entry;
    }),
  };
}
