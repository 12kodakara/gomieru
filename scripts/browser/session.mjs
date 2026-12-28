// ブラウザ検証用の一時プロファイルを、作成から削除まで管理する(追加ライブラリなし)。
// 削除するのは、この処理が mkdtemp で作り、目印ファイルで確認できたフォルダだけ。
// ほかのプロファイルやプロセスには触れない。詳しくは README.md を参照。
import { execFile, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { promisify } from "node:util";

export const PROFILE_PREFIX = "gomieru-browser-";
const MARKER = ".gomieru-browser-profile";
const run = promisify(execFile);

export function createProfile(tmpRoot = os.tmpdir()) {
  const root = fs.realpathSync.native(tmpRoot);
  const dir = fs.mkdtempSync(path.join(root, PROFILE_PREFIX));
  const token = randomUUID();
  fs.writeFileSync(path.join(dir, MARKER), token);
  return { dir, root, token };
}

/** 削除してよいフォルダかを確かめる。問題があれば理由を返す。 */
function unsafeReason({ dir, root, token }) {
  if (!path.basename(dir).startsWith(PROFILE_PREFIX)) return "フォルダ名が一時プロファイルの形式ではない";
  if (path.dirname(dir) !== root) return "一時フォルダの直下ではない";
  const stat = fs.lstatSync(dir);
  if (stat.isSymbolicLink() || !stat.isDirectory()) return "リンクまたはフォルダ以外に置き換わっている";
  if (fs.realpathSync.native(dir) !== dir) return "実体の場所が作成時と違う(再解析ポイントの可能性)";
  const marker = path.join(dir, MARKER);
  if (!fs.existsSync(marker) || fs.readFileSync(marker, "utf8") !== token) {
    return "目印ファイルがなく、この処理が作ったと確認できない";
  }
  return null;
}

/** 戻り値: { removed, dir, reason? }。例外は投げない。 */
export async function removeProfile(profile, { rm = fs.promises.rm } = {}) {
  const { dir } = profile;
  try {
    if (!fs.existsSync(dir)) return { removed: true, dir };
    const reason = unsafeReason(profile);
    if (reason) return { removed: false, dir, reason };
    // 中にリンクがあっても、rm はリンク自体を消すだけで、リンク先はたどらない。
    // 目印は最後に消し、途中で失敗しても作成元を確認できるようにする。
    for (const name of fs.readdirSync(dir)) {
      if (name === MARKER) continue;
      await rm(path.join(dir, name), { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    }
    await rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    return fs.existsSync(dir) ? { removed: false, dir, reason: "削除後もフォルダが残っている" } : { removed: true, dir };
  } catch (error) {
    return { removed: false, dir, reason: `${error.code ?? error.name}: ${error.message}` };
  }
}

/** このプロファイルを指定して動いているプロセス数。調べられない場合は例外。 */
export async function countProfileProcesses(dir) {
  const name = path.basename(dir); // mkdtemp の名前は実行ごとに固有
  if (process.platform !== "win32") {
    const { stdout } = await run("ps", ["-eo", "args"], { maxBuffer: 16 * 1024 * 1024 });
    return stdout.split("\n").filter((line) => line.includes(name)).length;
  }
  // 名前は環境変数で渡し、調べる側の PowerShell 自身が一致しないようにする。
  const script =
    "@(Get-CimInstance Win32_Process -ErrorAction Stop | Where-Object { $_.CommandLine -and $_.CommandLine.Contains($env:PROFILE_NAME) }).Count";
  const { stdout } = await run("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], {
    env: { ...process.env, PROFILE_NAME: name },
    timeout: 30000,
  });
  const count = Number.parseInt(stdout, 10);
  if (Number.isNaN(count)) throw new Error("プロセス一覧を取得できない");
  return count;
}

export function findBrowser() {
  const bases = [process.env["ProgramFiles(x86)"], process.env.ProgramFiles].filter(Boolean);
  const candidates = [
    process.env.BROWSER_PATH,
    ...bases.map((base) => path.join(base, "Microsoft", "Edge", "Application", "msedge.exe")),
    ...bases.map((base) => path.join(base, "Google", "Chrome", "Application", "chrome.exe")),
  ];
  return candidates.find((candidate) => candidate && fs.existsSync(candidate));
}

export function listLeftovers(tmpRoot = os.tmpdir()) {
  return fs
    .readdirSync(tmpRoot)
    .filter((name) => name.startsWith(PROFILE_PREFIX))
    .map((name) => path.join(tmpRoot, name));
}

function withTimeout(promise, ms, label) {
  let timer;
  const limit = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`時間切れ: ${label}`)), ms);
  });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
}

/** DevTools Protocol の最小限のクライアント。 */
async function connect(profileDir, child, timeoutMs) {
  const portFile = path.join(profileDir, "DevToolsActivePort");
  let port;
  for (const end = Date.now() + timeoutMs; !port; await sleep(100)) {
    if (child.failure) throw new Error(`ブラウザを起動できない: ${child.failure}`);
    if (Date.now() > end) throw new Error("ブラウザを起動できない: 時間切れ");
    if (fs.existsSync(portFile)) port = fs.readFileSync(portFile, "utf8").split("\n")[0];
  }
  const targets = await (await fetch(`http://127.0.0.1:${port}/json`, { signal: AbortSignal.timeout(timeoutMs) })).json();
  const socket = new WebSocket(targets.find((target) => target.type === "page").webSocketDebuggerUrl);
  await withTimeout(
    new Promise((resolve, reject) => {
      socket.onopen = resolve;
      socket.onerror = () => reject(new Error("ブラウザに接続できない"));
    }),
    timeoutMs,
    "接続",
  );
  let id = 0;
  const pending = new Map();
  const errors = [];
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) pending.get(message.id)?.(message);
    else if (message.method === "Runtime.exceptionThrown") errors.push(message.params.exceptionDetails.text);
  };
  const send = (method, params = {}) =>
    withTimeout(
      new Promise((resolve, reject) => {
        pending.set(++id, (message) => (message.error ? reject(new Error(message.error.message)) : resolve(message.result)));
        socket.send(JSON.stringify({ id, method, params }));
      }),
      timeoutMs,
      method,
    );
  return { send, errors, close: () => socket.close() };
}

/** 自分が起動したブラウザだけを終了する。 */
async function stopBrowser(child, client) {
  const exited = () => child.failure !== undefined;
  const waitExit = async (ms) => {
    for (const end = Date.now() + ms; !exited() && Date.now() < end; ) await sleep(100);
  };
  if (client) {
    await client.send("Browser.close").catch(() => {});
    client.close();
    await waitExit(5000);
  }
  if (!exited() && child.pid) {
    // 終了していない自分の子プロセスだけを、その配下ごと終了する。
    if (process.platform === "win32") await run("taskkill", ["/PID", String(child.pid), "/T", "/F"]).catch(() => {});
    else child.kill("SIGKILL");
    await waitExit(5000);
  }
}

/**
 * 一時プロファイルでブラウザを起動して task({ send, errors, profileDir }) を実行し、
 * 成否にかかわらず後片付けをする。
 * 戻り値は { value, cleanup }。task の例外は、後片付けの結果を error.cleanup に付けて投げ直す。
 */
export async function withBrowser(task, options = {}) {
  const { executable = findBrowser(), args = [], tmpRoot, rm, timeoutMs = 20000, log = console.log } = options;
  if (!executable) throw new Error("Edge / Chrome が見つからない(BROWSER_PATH で指定できる)");

  const leftovers = listLeftovers(tmpRoot);
  if (leftovers.length) log(`注意: 以前の一時プロファイルがある(自動では削除しない):\n  ${leftovers.join("\n  ")}`);

  const profile = createProfile(tmpRoot);
  log(`一時プロファイル: ${profile.dir}`);

  let child;
  let client;
  let cleaning;
  const cleanup = () =>
    (cleaning ??= (async () => {
      let result;
      try {
        if (child) await stopBrowser(child, client);
        let remaining = child ? await countProfileProcesses(profile.dir) : 0;
        for (let i = 0; remaining && i < 5; i++) {
          await sleep(500);
          remaining = await countProfileProcesses(profile.dir);
        }
        result = remaining
          ? { removed: false, dir: profile.dir, reason: `このプロファイルを使うプロセスが${remaining}件残っている` }
          : await removeProfile(profile, { rm });
      } catch (error) {
        result = { removed: false, dir: profile.dir, reason: `終了を確認できない: ${error.message}` };
      }
      log(result.removed ? "一時プロファイルを削除した(残存なし)" : `削除できない: ${result.dir}\n  理由: ${result.reason}`);
      return result;
    })());

  // 中断(Ctrl+C など)や、task の外で起きた例外でも後片付けをする。強制終了には対応できない。
  const abort = async (cause) => {
    log(`中断: ${cause?.stack ?? cause}`);
    const result = await cleanup();
    process.exit(result.removed ? 1 : 2);
  };
  const events = ["SIGINT", "SIGTERM", "SIGHUP", "SIGBREAK", "uncaughtException", "unhandledRejection"];
  for (const event of events) process.on(event, abort);

  try {
    child = spawn(
      executable,
      [
        "--headless=new",
        "--no-first-run",
        "--remote-debugging-port=0",
        `--user-data-dir=${profile.dir}`,
        ...args,
        "about:blank",
      ],
      { stdio: "ignore" },
    );
    child.once("error", (error) => (child.failure = error.message));
    child.once("exit", (code) => (child.failure ??= `終了コード ${code}`));
    client = await connect(profile.dir, child, timeoutMs);
    await client.send("Runtime.enable");
    const value = await task({ send: client.send, errors: client.errors, profileDir: profile.dir });
    return { value, cleanup: await cleanup() };
  } catch (error) {
    error.cleanup = await cleanup();
    throw error;
  } finally {
    for (const event of events) process.off(event, abort);
  }
}
