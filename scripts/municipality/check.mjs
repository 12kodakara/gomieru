// 開発用: 自治体のデータを、ビルド時と同じ検証にかける(AREA-04C-5)。ビルドには含まれない。
//
// 使い方:
//   npm run municipality:check -- kitakyushu-city                 作成途中(未公開)としての問題
//   npm run municipality:check -- kitakyushu-city --as-published  公開するとしたら足りないもの
//
// 未公開の自治体のデータは登録表に入れないため、src/data/<種類>/<自治体ID>.json を直接読んで検証する。
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { checkMunicipality } from "./lib.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const { values, positionals } = parseArgs({ options: { "as-published": { type: "boolean", default: false } }, allowPositionals: true, strict: true });
const id = positionals[0];
if (!id) {
  console.error("自治体IDを指定してください(例: npm run municipality:check -- kitakyushu-city)");
  process.exit(1);
}
const asPublished = values["as-published"];
const result = checkMunicipality(id, path.join(ROOT, "src", "data"), { asPublished });
const s = result.summary;
if (s) {
  console.log(`${id}: 公開状態 ${s.status ?? "(管理情報なし)"}、分別区分 ${s.categories}件、公開できる品目 ${s.verified}件、下書き ${s.drafts}件`);
  if (s.readFromFiles.length > 0) console.log(`(登録表にないため、ファイルから読んで検証: ${s.readFromFiles.join("・")})`);
}
const list = asPublished ? result.publishBlockers : result.errors;
console.log(asPublished ? `\n公開に足りないもの: ${list.length}件` : `\n作成途中のデータの問題: ${list.length}件`);
for (const m of list) console.log(`- ${m}`);
if (result.notes.length > 0) {
  console.log("\n確認・手作業:");
  for (const n of result.notes) console.log(`- ${n}`);
}
process.exit(list.length > 0 ? 1 : 0);
