// 自治体追加の半自動化(AREA-04C-5)の共通処理。開発・管理用で、サイトのビルドやブラウザには含まれない。
// - planNewMunicipality / applyPlan: 未公開の自治体のひな形(マスター・管理情報・空の品目ファイル)を作る
// - checkMunicipality: 作成途中(未公開)の自治体データを、ビルド時と同じ検証にかける
// 公式情報(分別区分・品目・料金・URLなど)は自動で入れない。福岡市のデータもコピーしない。
import fs from "node:fs";
import path from "node:path";

const { validateMunicipalityData, getRegisteredDataSet, isValidLocalGovernmentCode } = await import("@/lib/validateMunicipalities");
const { validateItems } = await import("@/lib/validateItems");

export const ID_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const KANA_PATTERN = /^[ぁ-んー]+$/;
const NAME_PATTERN = /^[^\s/\\<>"'`{}[\]]+$/;

/** 自治体ごとのデータファイルの置き場所(src/data/<dir>/<自治体ID>.json) */
export const DATA_DIRS = ["items", "rule-changes", "bulky-waste-fees", "municipality-rules", "search-exclusions"];

const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));

/** 追加先のデータの現状(マスター・管理情報と、自治体ごとのデータファイルの有無) */
export function readState(dataDir) {
  return {
    prefectures: readJson(path.join(dataDir, "prefectures.json")),
    municipalities: readJson(path.join(dataDir, "municipalities.json")),
    profiles: readJson(path.join(dataDir, "municipality-profiles.json")),
    fileExists: (rel) => fs.existsSync(path.join(dataDir, rel)),
  };
}

/**
 * 追加の計画を作る(ファイルは書かない)。
 * input: { prefectureId, prefectureName?, prefectureKana?, id, name, kana, code }
 * 戻り値: { errors: string[], changes: { file, action, entry }[] }
 */
export function planNewMunicipality(input, state) {
  const errors = [];
  const { prefectureId, prefectureName, prefectureKana, id, name, kana, code } = input;

  if (!id || !ID_PATTERN.test(id) || id.length > 64) errors.push(`自治体ID "${id ?? ""}" は英小文字・数字・ハイフンで書いてください(例: kitakyushu-city)`);
  if (!prefectureId || !ID_PATTERN.test(prefectureId)) errors.push(`都道府県ID "${prefectureId ?? ""}" は英小文字・数字・ハイフンで書いてください(例: fukuoka)`);
  if (!name || !NAME_PATTERN.test(name)) errors.push(`自治体名 "${name ?? ""}" が空か、使えない文字(空白・/ など)を含んでいます`);
  if (!kana || !KANA_PATTERN.test(kana)) errors.push(`自治体名のよみ "${kana ?? ""}" はひらがなで書いてください`);
  if (!code || !isValidLocalGovernmentCode(code)) errors.push(`全国地方公共団体コード "${code ?? ""}" は6桁で、検査数字(6桁目)が正しい必要があります`);

  if (id && state.municipalities.some((m) => m.id === id)) errors.push(`自治体ID "${id}" はすでに自治体マスターにあります`);
  if (id && Object.hasOwn(state.profiles, id)) errors.push(`自治体ID "${id}" の管理情報がすでにあります`);
  if (code) {
    const owner = Object.entries(state.profiles).find(([, p]) => p?.local_government_code === code);
    if (owner) errors.push(`全国地方公共団体コード "${code}" はすでに ${owner[0]} に使われています`);
  }
  if (name && state.municipalities.some((m) => m.prefecture_id === prefectureId && m.name === name)) {
    errors.push(`${prefectureId} に同じ名前の自治体 "${name}" がすでにあります`);
  }
  // 既存のデータファイルは上書きしない(作成途中のデータを守る)
  if (id && ID_PATTERN.test(id)) {
    for (const dir of DATA_DIRS) if (state.fileExists(`${dir}/${id}.json`)) errors.push(`src/data/${dir}/${id}.json がすでにあります(上書きしません)`);
  }

  const prefecture = state.prefectures.find((p) => p.id === prefectureId);
  const changes = [];
  if (prefecture) {
    if (prefectureName && prefecture.name !== prefectureName) errors.push(`都道府県 "${prefectureId}" の名前は "${prefecture.name}" です("${prefectureName}" と一致しません)`);
  } else if (prefectureId && ID_PATTERN.test(prefectureId)) {
    if (!prefectureName || !NAME_PATTERN.test(prefectureName)) errors.push(`新しい都道府県 "${prefectureId}" の名前(--prefecture-name)が必要です`);
    if (!prefectureKana || !KANA_PATTERN.test(prefectureKana)) errors.push(`新しい都道府県 "${prefectureId}" のよみ(--prefecture-kana、ひらがな)が必要です`);
    changes.push({ file: "prefectures.json", action: "append", entry: { id: prefectureId, name: prefectureName, name_kana: prefectureKana } });
  }
  if (errors.length > 0) return { errors, changes: [] };

  // 分別区分・公式URL・問い合わせ先・出典・機能は、公式情報を確認してから手で書く(ここでは空のまま)
  changes.push(
    { file: "municipalities.json", action: "append", entry: { id, prefecture_id: prefectureId, name, name_kana: kana, categories: [] } },
    {
      file: "municipality-profiles.json",
      action: "add-key",
      key: id,
      entry: { local_government_code: code, publication_status: "unpublished", features: [], popular_item_ids: [], data_sources: [] },
    },
    { file: `items/${id}.json`, action: "create", entry: [] },
  );
  return { errors, changes };
}

const indent = (text, spaces) => text.split("\n").map((line, i) => (i === 0 ? line : " ".repeat(spaces) + line)).join("\n");

/** 既存の書式を崩さず、配列の末尾・オブジェクトの末尾に1件だけ足した文字列を作る */
function appendText(text, change) {
  const end = change.action === "append" ? text.lastIndexOf("]") : text.lastIndexOf("}");
  const before = text.slice(0, end).replace(/\s*$/, "");
  const body = indent(JSON.stringify(change.entry, null, 2), 2);
  const item = change.action === "append" ? body : `${JSON.stringify(change.key)}: ${body}`;
  const empty = /[[{]$/.test(before);
  return `${before}${empty ? "" : ","}\n  ${item}\n${text.slice(end)}`;
}

/**
 * 計画をファイルに反映する。dryRun なら書かずに内容だけ返す。
 * 書く前に、足した後のJSONが読めること・既存の内容が変わっていないことを確かめる。
 */
export function applyPlan(plan, dataDir, { dryRun = false } = {}) {
  if (plan.errors.length > 0) throw new Error(`追加できません:\n- ${plan.errors.join("\n- ")}`);
  const root = path.resolve(dataDir);
  const outputs = [];
  for (const change of plan.changes) {
    const file = path.resolve(root, change.file);
    if (!file.startsWith(root + path.sep)) throw new Error(`データフォルダの外には書きません: ${change.file}`);
    if (change.action === "create") {
      if (fs.existsSync(file)) throw new Error(`${change.file} がすでにあります(上書きしません)`);
      outputs.push({ file: change.file, action: change.action, text: `${JSON.stringify(change.entry, null, 2)}\n` });
      continue;
    }
    const original = fs.readFileSync(file, "utf8");
    const text = appendText(original, change);
    const before = JSON.parse(original);
    const after = JSON.parse(text);
    if (change.action === "append") {
      if (after.length !== before.length + 1 || JSON.stringify(after.slice(0, -1)) !== JSON.stringify(before)) throw new Error(`${change.file} の既存の内容が変わるため中止しました`);
    } else {
      const { [change.key]: added, ...rest } = after;
      if (!added || JSON.stringify(rest) !== JSON.stringify(before)) throw new Error(`${change.file} の既存の内容が変わるため中止しました`);
    }
    outputs.push({ file: change.file, action: change.action, text });
  }
  if (!dryRun) {
    for (const out of outputs) {
      const file = path.join(root, out.file);
      if (out.action === "create") fs.writeFileSync(file, out.text, { flag: "wx" });
      else fs.writeFileSync(file, out.text);
    }
  }
  return outputs;
}

/**
 * 自治体のデータを、ビルド時と同じ検証にかける。
 * 未公開の自治体のデータは登録表(municipalityData.ts など)に入れないため、ファイルから直接読んで検証する。
 * asPublished なら、公開状態を published にしたと仮定して、公開に足りないものも出す。
 */
export function checkMunicipality(id, dataDir, { asPublished = false } = {}) {
  const registered = getRegisteredDataSet();
  const d = { ...registered, profiles: { ...registered.profiles } };
  const state = readState(dataDir);
  // 対象の自治体のマスター・管理情報はファイルの現状を使う(生成直後の内容も検証できるように)
  d.prefectures = state.prefectures;
  d.municipalities = state.municipalities;
  d.profiles = { ...state.profiles };
  const municipality = d.municipalities.find((m) => m.id === id);
  if (!municipality) return { errors: [`自治体ID "${id}" は自治体マスターにありません`], publishBlockers: [], notes: [], summary: undefined };

  const injected = [];
  const groups = [
    ["items", "items", "品目データ"],
    ["rule-changes", "ruleChanges", "制度変更データ"],
    ["bulky-waste-fees", "bulkyFees", "粗大ごみ料金データ"],
    ["municipality-rules", "rules", "共通ルールデータ"],
    ["search-exclusions", "searchExclusions", "検索の除外条件"],
  ];
  for (const [dir, key, label] of groups) {
    const file = path.join(dataDir, dir, `${id}.json`);
    d[key] = { ...(d[key] ?? {}) };
    if (!Object.hasOwn(d[key], id) && fs.existsSync(file)) {
      d[key][id] = readJson(file);
      injected.push(label);
    }
  }
  if (asPublished && d.profiles[id]) d.profiles[id] = { ...d.profiles[id], publication_status: "published" };

  const own = (issue) => issue.municipalityId.split(", ").includes(id);
  // ファイルから読み足したデータは登録表に入っていないので、「未公開の自治体のデータが登録表にある」は対象外
  const injectedNotice = (m) => injected.some((label) => m.includes(`の${label}が登録表にあります`));
  const messages = validateMunicipalityData(d).filter(own).map((i) => i.message).filter((m) => !injectedNotice(m));
  const items = d.items[id] ?? [];
  const itemIssues = validateItems(items).map((i) => i.message);
  const all = [...messages, ...itemIssues];

  const status = state.profiles[id]?.publication_status;
  const display = state.profiles[id]?.category_display ?? {};
  const notes = [];
  for (const c of municipality.categories) if (!display[c.id]?.description) notes.push(`分別区分 "${c.id}" の説明(category_display)が未設定です(自治体ページの概要欄が空になります)`);
  if (items.some((i) => i.data_status !== "verified" && !i.draft_reason)) notes.push("下書き・未確認の品目に draft_reason がないものがあります");
  for (const s of state.profiles[id]?.data_sources ?? []) {
    if (!s.usage_terms || s.usage_terms === "unconfirmed") notes.push(`出典「${s.title}」の利用条件(usage_terms)が未確認です(この資料を根拠にした品目は公開できません)`);
  }
  if (asPublished) {
    notes.push("公開するときは、データの登録表(src/lib/municipalityData.ts・municipalityRules.ts・searchExclusions.ts)への登録が必要です(手作業)");
    notes.push("公開するときは、その自治体の検索の確認テスト(scripts/test/municipalities/<自治体ID>/)を追加してください(手作業)");
  }
  return {
    errors: asPublished ? [] : all,
    publishBlockers: asPublished ? all : [],
    notes,
    summary: {
      status,
      categories: municipality.categories.length,
      verified: items.filter((i) => i.data_status === "verified").length,
      drafts: items.filter((i) => i.data_status !== "verified").length,
      readFromFiles: injected,
    },
  };
}
