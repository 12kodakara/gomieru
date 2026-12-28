// session.mjs の後片付けの確認。npm test には含めない。
// 実行: node --test scripts/browser/session.selftest.mjs
// 専用の一時フォルダの中だけを使う。Edge / Chrome がない場合、起動が必要な項目はスキップする。
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { createProfile, findBrowser, listLeftovers, removeProfile, withBrowser } from "./session.mjs";

const sandbox = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), "gomieru-selftest-"));
after(() => fs.rmSync(sandbox, { recursive: true, force: true }));

const needsBrowser = { skip: findBrowser() ? false : "Edge / Chrome がない" };
const log = () => {};
const newRoot = () => fs.mkdtempSync(path.join(sandbox, "root-"));

test("正常終了: 3回続けても、一時プロファイルが残らない", needsBrowser, async () => {
  const tmpRoot = newRoot();
  const dirs = new Set();
  for (let i = 0; i < 3; i++) {
    const { value, cleanup } = await withBrowser(
      async ({ send, profileDir }) => {
        dirs.add(profileDir);
        return (await send("Runtime.evaluate", { expression: "1 + 1", returnByValue: true })).result.value;
      },
      { tmpRoot, log },
    );
    assert.equal(value, 2);
    assert.equal(cleanup.removed, true, cleanup.reason);
    assert.deepEqual(listLeftovers(tmpRoot), []);
  }
  assert.equal(dirs.size, 3, "実行ごとに別のプロファイル");
});

test("検証の途中の例外: 後片付けして、例外を投げ直す", needsBrowser, async () => {
  const tmpRoot = newRoot();
  await assert.rejects(
    withBrowser(async () => Promise.reject(new Error("途中の失敗")), { tmpRoot, log }),
    (error) => error.message === "途中の失敗" && error.cleanup.removed,
  );
  assert.deepEqual(listLeftovers(tmpRoot), []);
});

for (const [name, executable] of [
  ["実行ファイルがない", path.join(sandbox, "no-such-browser.exe")],
  ["起動直後に終了する", process.execPath],
]) {
  test(`起動失敗(${name}): 理由を返し、プロファイルを残さない`, async () => {
    const tmpRoot = newRoot();
    await assert.rejects(
      withBrowser(async () => assert.fail("実行されないはず"), { executable, tmpRoot, log }),
      (error) => /ブラウザを起動できない/.test(error.message) && error.cleanup.removed,
    );
    assert.deepEqual(listLeftovers(tmpRoot), []);
  });
}

for (const [name, trigger] of [
  ["中断の通知(SIGINT)", `process.emit("SIGINT", "SIGINT")`],
  ["処理の外の例外", `setTimeout(() => { throw new Error("外の例外"); })`],
]) {
  test(`異常終了(${name}): 終了前に後片付けする`, needsBrowser, () => {
    const tmpRoot = newRoot();
    const script = `
      import { withBrowser } from ${JSON.stringify(new URL("./session.mjs", import.meta.url).href)};
      await withBrowser(() => new Promise(() => { setInterval(() => {}, 1000); ${trigger}; }),
        { tmpRoot: ${JSON.stringify(tmpRoot)} });
    `;
    const child = spawnSync(process.execPath, ["--input-type=module", "-e", script], { encoding: "utf8", timeout: 90000 });
    assert.equal(child.status, 1, child.stdout + child.stderr);
    assert.deepEqual(listLeftovers(tmpRoot), []);
  });
}

test("削除の失敗(モック): 対象のパスと理由を返す", async () => {
  const profile = createProfile(newRoot());
  fs.writeFileSync(path.join(profile.dir, "data"), "x");
  const rm = async () => {
    throw Object.assign(new Error("使用中(テスト)"), { code: "EBUSY" });
  };
  const result = await removeProfile(profile, { rm });
  assert.equal(result.removed, false);
  assert.equal(result.dir, profile.dir);
  assert.match(result.reason, /EBUSY.*使用中/);
  assert.equal((await removeProfile(profile)).removed, true, "原因がなくなれば削除できる");
});

test("作成元を確認できないフォルダは削除しない", async () => {
  const root = fs.realpathSync.native(newRoot());
  const other = fs.mkdtempSync(path.join(root, "gomieru-browser-"));
  fs.writeFileSync(path.join(other, "keep"), "x");
  const mine = createProfile(root);
  for (const target of [
    { dir: other, root, token: mine.token }, // 目印がない
    { ...mine, token: "different" }, // 目印が違う
    { ...mine, root: sandbox }, // 一時フォルダの直下ではない
  ]) {
    assert.equal((await removeProfile(target)).removed, false);
    assert.equal(fs.existsSync(target.dir), true);
  }
});

test("リンク(再解析ポイント): 置き換えられたフォルダは削除せず、中のリンク先は残す", async () => {
  const root = newRoot();
  const outside = newRoot();
  fs.writeFileSync(path.join(outside, "keep"), "x");

  const replaced = createProfile(root);
  fs.rmSync(replaced.dir, { recursive: true });
  fs.symlinkSync(outside, replaced.dir, "junction");
  assert.equal((await removeProfile(replaced)).removed, false);

  const inner = createProfile(root);
  fs.symlinkSync(outside, path.join(inner.dir, "link"), "junction");
  assert.equal((await removeProfile(inner)).removed, true);

  assert.equal(fs.existsSync(path.join(outside, "keep")), true);
});

test("以前のプロファイルは、知らせるだけで削除しない", needsBrowser, async () => {
  const tmpRoot = newRoot();
  const old = createProfile(tmpRoot);
  const messages = [];
  await withBrowser(async () => {}, { tmpRoot, log: (message) => messages.push(message) });
  assert.ok(messages.some((message) => message.includes(old.dir)));
  assert.deepEqual(listLeftovers(old.root), [old.dir]);
});
