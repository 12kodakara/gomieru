// 解析の同意状態(Googleの同意管理「プライバシーとメッセージ」を使う基本同意モード)。
// - 同意管理の画面は広告タグが出すため、広告タグのあるページではそこから状態を読む
// - 検索結果ページには広告タグがないため、直前にほかのページで確認した状態を使う(30分まで)
// - 許可(GRANTED)か対象外(NOT_APPLICABLE)を確認できたときだけ "granted"。取得できない状態は対象外とみなさない
// https://developers.google.com/funding-choices/fc-api-docs
import { isSearchPath } from "./privacy";

export type ConsentState = "granted" | "denied" | "unknown";

export const CONSENT_KEY = "gomieru:ga-consent";
export const CONSENT_TTL_MS = 30 * 60 * 1000;

// ConsentModePurposeStatusEnum の値
const GRANTED = 1;
const DENIED = 2;
const NOT_APPLICABLE = 3;
const NOT_CONFIGURED = 4;

type QueueEntry = (() => void) | Record<string, () => void>;

interface ConsentModeValues {
  adStoragePurposeConsentStatus?: number;
  analyticsStoragePurposeConsentStatus?: number;
}

export interface ConsentWindow {
  location: { pathname: string };
  localStorage: { getItem(key: string): string | null; setItem(key: string, value: string): void };
  googlefc?: {
    callbackQueue?: QueueEntry[];
    getGoogleConsentModeValues?: () => ConsentModeValues;
    showRevocationMessage?: () => void;
  };
  __tcfapi?: (command: string, version: number, callback: (data?: { eventStatus?: string }) => void) => void;
  setInterval(handler: () => void, ms: number): unknown;
  addEventListener(type: "storage", listener: () => void): void;
}

interface Stored {
  ok: boolean;
  at: number;
}

export function createConsent(getWindow: () => ConsentWindow | undefined, now: () => number = Date.now) {
  const listeners = new Set<() => void>();
  let win: ConsentWindow | undefined;
  let fromCmp = false;
  let ready = false;
  // 同意の画面を開き直したら、次のページの読み込みまで計測しない(選び直した結果を取り違えないため)
  let revoking = false;
  // Google側の入口を含め、同意の画面が開いている間は計測しない
  let showing = false;
  let since = 0;

  function read(): Stored | undefined {
    try {
      const value = JSON.parse(win?.localStorage.getItem(CONSENT_KEY) ?? "null") as Stored | null;
      return value && typeof value.ok === "boolean" && typeof value.at === "number" ? value : undefined;
    } catch {
      return undefined;
    }
  }

  function write(value: Stored) {
    try {
      win?.localStorage.setItem(CONSENT_KEY, JSON.stringify(value));
    } catch {
      // 保存できない場合、検索結果ページでは計測しない
    }
  }

  /** 検索結果ページとほかのタブに「許可ではない」を伝える。自分の保存は、ほかのタブの拒否とみなさない。 */
  function block() {
    since = now();
    write({ ok: false, at: since });
  }

  function values(): ConsentModeValues | undefined {
    if (!ready) return undefined;
    try {
      return win?.googlefc?.getGoogleConsentModeValues?.();
    } catch {
      return undefined;
    }
  }

  function state(): ConsentState {
    start();
    if (!win) return "unknown";
    const stored = read();
    if (!fromCmp) {
      if (!stored) return "unknown";
      if (!stored.ok) return "denied";
      return now() - stored.at < CONSENT_TTL_MS ? "granted" : "unknown";
    }
    if (revoking) return "denied";
    // このページを開いたあとに、ほかのタブで拒否・撤回された
    if (stored && !stored.ok && stored.at > since) return "denied";
    // 選び直しの途中(画面の表示中、記録が消えて不明)は、以前の許可を残さない
    const status = showing ? undefined : values()?.analyticsStoragePurposeConsentStatus;
    if (status === GRANTED || status === NOT_APPLICABLE) {
      // 書き直しは間をあける(ほかのタブへの通知が繰り返されないように)
      if (!stored?.ok || now() - stored.at >= 60_000) write({ ok: true, at: now() });
      return "granted";
    }
    if (status === DENIED || status === NOT_CONFIGURED) {
      if (!stored || stored.ok) block();
      return "denied";
    }
    // 状態が届く前(ready より前)は、確認済みの許可をそのままにする
    if ((ready || showing) && stored?.ok) block();
    return "unknown";
  }

  /** 同意を選び直せる地域か(同意管理の画面の対象で、状態が設定されている)。 */
  function applies(): boolean {
    start();
    if (revoking) return true;
    const current = values();
    return [current?.adStoragePurposeConsentStatus, current?.analyticsStoragePurposeConsentStatus].some(
      (status) => status === GRANTED || status === DENIED,
    );
  }

  const notify = () => listeners.forEach((listener) => listener());

  function queue(entry: QueueEntry) {
    if (!win) return;
    const fc = (win.googlefc ??= {});
    (fc.callbackQueue ??= []).push(entry);
  }

  function start() {
    if (win) return;
    win = getWindow();
    if (!win) return;
    since = now();
    fromCmp = !isSearchPath(win.location.pathname);
    if (fromCmp) {
      queue({
        CONSENT_MODE_DATA_READY: () => {
          ready = true;
          since = now();
          notify();
        },
      });
      // 同意の画面で選び直されたら、すぐに確認し直す
      queue({
        CONSENT_API_READY: () =>
          win?.__tcfapi?.("addEventListener", 2, (data) => {
            showing = data?.eventStatus === "cmpuishown";
            queueMicrotask(notify);
          }),
      });
    }
    win.addEventListener("storage", notify);
    // 選び直しの通知がない場合に備えて、定期的にも確認する
    win.setInterval(notify, 1000);
  }

  return {
    state,
    applies,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      start();
      return () => void listeners.delete(listener);
    },
    /** 同意の画面を開き直す。開く前に計測を止める。 */
    revoke() {
      start();
      if (!win || !fromCmp) return;
      revoking = true;
      block();
      notify();
      queue(() => win?.googlefc?.showRevocationMessage?.());
    },
  };
}

export type Consent = ReturnType<typeof createConsent>;

export const consent = createConsent(() => (typeof window === "undefined" ? undefined : (window as unknown as ConsentWindow)));
