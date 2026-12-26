// フォント(PERF-05B): 本文はOSの標準フォント、ロゴだけBIZ UDPGothic Boldの4文字サブセット。
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { ROOT, OUT } from "../helpers.mjs";

const { SITE_NAME } = await import("@/lib/site");
const FONT_DIR = path.join(ROOT, "src/app/fonts");
const LOGO_FONT = path.join(FONT_DIR, "biz-udpgothic-bold-logo.woff2");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
const listFiles = (dir) => fs.readdirSync(dir, { recursive: true }).map((f) => path.join(dir, String(f))).filter((f) => fs.statSync(f).isFile());
const hasBuild = fs.existsSync(path.join(OUT, "index.html"));

// WOFF2 のフォントデータ(全テーブル)を取り出す。表の並び・変換の有無は仕様(W3C WOFF2 5.2)どおりに読む。
function woff2Tables(buf) {
  assert.equal(buf.toString("latin1", 0, 4), "wOF2");
  const numTables = buf.readUInt16BE(12);
  const totalCompressedSize = buf.readUInt32BE(20);
  let p = 48;
  const base128 = () => { let v = 0; for (let i = 0; i < 5; i++) { const b = buf[p++]; v = v * 128 + (b & 0x7f); if (!(b & 0x80)) return v; } throw new Error("UIntBase128"); };
  for (let i = 0; i < numTables; i++) {
    const flags = buf[p++];
    const tagIndex = flags & 0x3f;
    if (tagIndex === 0x3f) p += 4;
    base128(); // origLength
    const transform = (flags >> 6) & 3;
    const isGlyfLoca = tagIndex === 10 || tagIndex === 11;
    if (isGlyfLoca ? transform === 0 : transform !== 0) base128(); // transformLength
  }
  return zlib.brotliDecompressSync(buf.subarray(p, p + totalCompressedSize));
}
const utf16be = (s) => Buffer.from([...s].flatMap((c) => [c.charCodeAt(0) >> 8, c.charCodeAt(0) & 0xff]));

describe("フォント(PERF-05B)", () => {
  test("本文用のWebフォント(next/font/google)を使っていない", () => {
    const src = listFiles(path.join(ROOT, "src")).filter((f) => /\.(tsx?|css)$/.test(f));
    const google = src.filter((f) => fs.readFileSync(f, "utf8").includes("next/font/google"));
    assert.deepEqual(google, []);
    const layout = read("src/app/layout.tsx");
    assert.match(layout, /from "next\/font\/local"/);
    assert.match(layout, /src: "\.\/fonts\/biz-udpgothic-bold-logo\.woff2"/);
  });

  test("本文はOSの標準フォント(WindowsはBIZ UDPゴシックを優先)、約物詰めはフォーム部品・ロゴに適用しない", () => {
    const css = read("src/app/globals.css");
    const stack = css.match(/--font-sans:([^;]+);/)?.[1].replace(/\s+/g, " ").trim();
    assert.ok(stack, "--font-sans がない");
    assert.ok(stack.startsWith('"BIZ UDPGothic", "BIZ UDPゴシック", "Hiragino Sans"'), stack);
    for (const f of ['"Noto Sans JP"', '"Noto Sans CJK JP"', "Meiryo", "sans-serif"]) assert.ok(stack.includes(f), `${f} がない`);
    assert.ok(!stack.includes("var("), "本文のフォントにWebフォントの変数が残っている");
    assert.match(css, /--font-logo: var\(--font-logo-face\), var\(--font-sans\);/);
    assert.match(css, /body \{[^}]*font-feature-settings: "palt";/);
    assert.match(css, /input,\s*textarea,\s*select,\s*button,\s*\.font-logo \{\s*font-feature-settings: normal;/);
    assert.match(read("src/components/Header.tsx"), /className="font-logo /);
  });

  test("ロゴ用フォントはサイト名の文字だけの小さなサブセットで、著作権表示とOFLのライセンス文を保持している", () => {
    // サイト名を変えた場合は、新しい文字でサブセットを作り直す(layout.tsx のコメント参照)
    assert.equal(SITE_NAME, "ごみえる");
    const buf = fs.readFileSync(LOGO_FONT);
    assert.ok(buf.length < 4096, `ロゴ用フォントが大きすぎる: ${buf.length} bytes`);
    const tables = woff2Tables(buf);
    assert.ok(tables.includes(utf16be("Copyright 2022 The BIZ UDGothic Project Authors")), "著作権表示がない");
    assert.ok(tables.includes(utf16be("SIL Open Font License, Version 1.1")), "ライセンス文がない");
    const ofl = fs.readFileSync(path.join(FONT_DIR, "OFL.txt"), "utf8");
    assert.match(ofl, /SIL OPEN FONT LICENSE Version 1\.1/);
    assert.match(ofl, /Copyright 2022 The BIZ UDGothic Project Authors/);
    assert.ok(!/Reserved Font Name "/.test(ofl.split("-----")[0]), "Reserved Font Name の指定がある");
  });

  test("ビルド後: 配信するフォントはロゴ用の1ファイルだけで、全ページのHTMLで先読みしている", { skip: !hasBuild && "out/ がない" }, () => {
    const files = listFiles(OUT);
    const fonts = files.filter((f) => /\.(woff2?|ttf|otf)$/.test(f));
    assert.equal(fonts.length, 1, fonts.join("\n"));
    assert.ok(fs.statSync(fonts[0]).size < 4096);
    const fontUrl = "/" + path.relative(OUT, fonts[0]).split(path.sep).join("/");
    const css = files.filter((f) => f.endsWith(".css")).map((f) => fs.readFileSync(f, "utf8")).join("\n");
    const faces = css.match(/@font-face\{[^}]*\}/g) ?? [];
    assert.equal(faces.length, 1, faces.join("\n"));
    assert.ok(faces[0].includes(path.basename(fonts[0])));
    assert.ok(!/BIZ UDPGothic Fallback|unicode-range/.test(css), "本文用Webフォントの設定が残っている");
    const htmls = files.filter((f) => f.endsWith(".html"));
    // 404ページ(404.html・404/index.html・_not-found/index.html)には Next.js がフォントの先読みを入れない。ロゴは @font-face で読み込まれ、表示は変わらない
    for (const f of htmls) {
      const h = fs.readFileSync(f, "utf8");
      assert.match(h, /class="font-logo /, path.relative(OUT, f));
      if (["404.html", "404/index.html", "_not-found/index.html"].includes(path.relative(OUT, f).split(path.sep).join("/"))) continue;
      const preloads = h.match(/<link rel="preload"[^>]*as="font"[^>]*>/g) ?? [];
      assert.equal(preloads.length, 1, path.relative(OUT, f));
      assert.ok(preloads[0].includes(`href="${fontUrl}"`) && preloads[0].includes("crossorigin"), path.relative(OUT, f));
    }
    assert.match(fs.readFileSync(path.join(OUT, "index.html"), "utf8"), /<span class="font-logo [^"]*">ごみえる<\/span>/);
  });
});
