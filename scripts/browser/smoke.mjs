// ビルド成果物(out/)の基本動作を、ブラウザで確認する。先に npm run build を実行する。
// 終了コード: 0 合格 / 1 不合格 / 2 一時プロファイルを削除できない
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { withBrowser } from "./session.mjs";

const root = fileURLToPath(new URL("../../out/", import.meta.url));
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};

if (!fs.existsSync(path.join(root, "index.html"))) {
  console.error("out/ がない。先に npm run build を実行する。");
  process.exit(1);
}

const server = http.createServer((request, response) => {
  let file = path.join(root, decodeURIComponent(request.url.split("?")[0]));
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
  if (!file.startsWith(root) || !fs.existsSync(file)) return response.writeHead(404).end();
  response.writeHead(200, { "content-type": types[path.extname(file)] ?? "application/octet-stream" });
  fs.createReadStream(file).pipe(response);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const base = `http://127.0.0.1:${server.address().port}`;

let failed = 0;
const check = (name, ok) => {
  if (!ok) failed++;
  console.log(`${ok ? "合格" : "不合格"}: ${name}`);
};

let cleanup;
try {
  ({ cleanup } = await withBrowser(
    async ({ send, errors }) => {
      const evaluate = async (expression) =>
        (await send("Runtime.evaluate", { expression, returnByValue: true })).result.value;
      /** 条件が成り立つまで最大10秒待つ。 */
      const until = async (expression) => {
        for (let i = 0; i < 100; i++, await sleep(100)) if (await evaluate(expression)) return true;
        return false;
      };
      const h1 = (text) => `(document.querySelector("h1")?.innerText ?? "").includes(${JSON.stringify(text)})`;
      const body = (text) => `(document.body?.innerText ?? "").includes(${JSON.stringify(text)})`;
      const open = async (url, name, expression) => {
        await send("Page.navigate", { url: base + url });
        check(name, await until(`location.href === ${JSON.stringify(base + url)} && ${expression}`));
      };

      await open(`/search/?q=${encodeURIComponent("電球")}`, "検索結果", `${h1("検索結果")} && ${body("電球")}`);
      await open("/fukuoka/fukuoka-city/dry-battery/", "品目詳細(乾電池)", h1("乾電池の捨て方"));
      await open("/fukuoka/fukuoka-city/lighter/", "品目詳細(ライター)", h1("ライターの捨て方"));
      await open("/", "トップページ", h1("捨てたいもの"));

      await sleep(1000); // 検索欄の JavaScript の準備を待つ
      await evaluate(`document.querySelector("input[type=search]").focus()`);
      await send("Input.insertText", { text: "ドライヤー" });
      await sleep(500);
      await evaluate(`document.querySelector("form[role=search]").requestSubmit()`);
      check("検索フォーム", await until(`location.pathname.startsWith("/search") && ${h1("検索結果")} && ${body("ドライヤー")}`));
      check(`JavaScriptのエラーがない(${errors.length}件)`, errors.length === 0);
    },
    // 広告などの外部通信はしない。
    { args: ["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"] },
  ));
} catch (error) {
  failed++;
  cleanup = error.cleanup;
  console.error(error.message);
} finally {
  server.closeAllConnections();
  server.close();
}

process.exitCode = cleanup && !cleanup.removed ? 2 : failed ? 1 : 0;
