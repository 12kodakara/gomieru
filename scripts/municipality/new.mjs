// 開発用: 未公開の自治体のひな形を作る(AREA-04C-5)。ビルドには含まれない。
//
// 使い方(まず --dry-run で内容を確認してから実行する):
//   npm run municipality:new -- --prefecture fukuoka --id kitakyushu-city --name 北九州市 --kana きたきゅうしゅうし --code 401005 --dry-run
//   新しい都道府県の場合は --prefecture-name 佐賀県 --prefecture-kana さがけん も付ける。
//
// 作るもの: 自治体マスターの1件(分別区分は空)、管理情報の1件(未公開・機能なし)、空の品目ファイル。
// 作らないもの: 分別区分・品目・料金・URL・問い合わせ先・出典(公式情報を確認して手で書く)、データの登録表への登録(公開時に手で行う)。
// commit・push・公開はしない。
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { applyPlan, planNewMunicipality, readState } from "./lib.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const { values } = parseArgs({
  options: {
    prefecture: { type: "string" },
    "prefecture-name": { type: "string" },
    "prefecture-kana": { type: "string" },
    id: { type: "string" },
    name: { type: "string" },
    kana: { type: "string" },
    code: { type: "string" },
    "dry-run": { type: "boolean", default: false },
  },
  strict: true,
});
const dataDir = path.join(ROOT, "src", "data");
const plan = planNewMunicipality(
  {
    prefectureId: values.prefecture,
    prefectureName: values["prefecture-name"],
    prefectureKana: values["prefecture-kana"],
    id: values.id,
    name: values.name,
    kana: values.kana,
    code: values.code,
  },
  readState(dataDir),
);
if (plan.errors.length > 0) {
  console.error(`追加できません:\n- ${plan.errors.join("\n- ")}`);
  process.exit(1);
}
const dryRun = values["dry-run"];
const outputs = applyPlan(plan, dataDir, { dryRun });
console.log(dryRun ? "【dry-run】次の内容を書き込みます(まだ書き込んでいません):" : "次のファイルに書き込みました:");
for (const change of plan.changes) {
  const verb = change.action === "create" ? "新規作成" : "1件追加";
  console.log(`\n- src/data/${change.file}(${verb})`);
  console.log(JSON.stringify(change.action === "add-key" ? { [change.key]: change.entry } : change.entry, null, 2).replace(/^/gm, "    "));
}
console.log(`\n${outputs.length}ファイル。公開状態は未公開(unpublished)です。`);
console.log("次の作業: 公式情報を確認して分別区分・品目・管理情報を書き、npm run municipality:check -- " + values.id + " で確かめてください。");
