// テスト用のモジュール解決フック(追加ライブラリなし)。
// - "@/..." を src/ に読み替える(tsconfig の paths と同じ)
// - 拡張子なしの相対importを .ts に補完する
// - JSONを default export のモジュールとして読み込む(import属性なしのimportに対応)
// TypeScriptの型の除去は Node.js 標準機能(type stripping)に任せる。
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const SRC = path.resolve(fileURLToPath(new URL("../../src/", import.meta.url)));
const EXTS = [".ts", ".tsx", ".mjs", ".js", "/index.ts"];

function withExtension(file) {
  if (existsSync(file) && !file.endsWith(path.sep)) return file;
  for (const ext of EXTS) if (existsSync(file + ext)) return file + ext;
  return null;
}

export async function resolve(specifier, context, next) {
  let target = null;
  if (specifier.startsWith("@/")) target = withExtension(path.join(SRC, specifier.slice(2)));
  else if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL?.startsWith("file:")) {
    const base = path.dirname(fileURLToPath(context.parentURL));
    if (!path.extname(specifier)) target = withExtension(path.resolve(base, specifier));
  }
  if (target) return { url: pathToFileURL(target).href, shortCircuit: true };
  return next(specifier, context);
}

export async function load(url, context, next) {
  if (url.startsWith("file:") && url.endsWith(".json")) {
    const source = readFileSync(fileURLToPath(url), "utf8");
    return { format: "module", source: `export default ${source};`, shortCircuit: true };
  }
  // src配下の .ts はESモジュールとして扱う(package.jsonに"type"がないための警告を避ける)。
  if (url.startsWith("file:") && url.endsWith(".ts")) return next(url, { ...context, format: "module-typescript" });
  return next(url, context);
}
