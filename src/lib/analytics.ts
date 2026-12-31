// Google Analytics 4(Googleタグの直接実装)。送る内容はすべてここで組み立てる。
// - 測定IDは、公開用のビルドで NEXT_PUBLIC_GA_MEASUREMENT_ID を指定したときだけ有効になる
// - さらに、本番のホスト名でだけ動く(開発・テスト・CI・プレビューからは送らない)
// - 検索欄に入力された文字は、どのイベントにも入れない。URLはクエリを落とした値を指定する
//
// gtag.js はストリーム側の設定で、'js' の時点に自分で config を実行し、後からの config は重複として扱う。
// このため config に書いた指定は効かない。指定は必ず 'js' より前の 'set' で行う(2026-12-31に確認)。
// この順序なら自動の page_view は送られず、すべてのイベントが指定した page_location・page_referrer を使う。
// 管理画面の「ブラウザの履歴イベントに基づくページの変更」はオフにする(オンだと二重になる)。

export const ANALYTICS_HOST = "gomieru.jp";

export type SelectType = "suggestion" | "result" | "related";

export interface SearchResultsEvent {
  municipalityId: string;
  resultCount: number;
  /** 結果が1件のときの品目ID(登録データの値) */
  itemId?: string;
}

interface AnalyticsWindow {
  location: { hostname: string; origin: string; pathname: string; search: string };
  document: {
    referrer: string;
    createElement(tag: "script"): { async: boolean; src: string };
    head: { appendChild(node: never): unknown };
  };
  dataLayer?: unknown[];
}

export function parseMeasurementId(value: string | undefined): string {
  return value && /^G-[A-Z0-9]+$/.test(value) ? value : "";
}

export const MEASUREMENT_ID = parseMeasurementId(process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID);

/** サイトのURLは英小文字・数字・ハイフンだけ。それ以外のパス(404で入力された文字など)は送らない。 */
export function safePath(pathname: string): string {
  return /^\/(?:[a-z0-9-]+\/)*[a-z0-9-]*$/.test(pathname) ? pathname : "/(other)/";
}

/** 参照元は、サイト内ならクエリを落としたURL、外部サイトならそのサイトの先頭だけにする。 */
export function safeReferrer(referrer: string, origin: string): string {
  if (!referrer) return "";
  try {
    const url = new URL(referrer);
    return url.origin === origin ? origin + safePath(url.pathname) : `${url.origin}/`;
  } catch {
    return "";
  }
}

/** 品目ページのURL(/都道府県/自治体/品目ID/)から、登録済みのIDだけを取り出す。 */
export function itemFromHref(href: string): { municipality_id: string; item_id: string } | undefined {
  const match = /^\/[a-z0-9-]+\/([a-z0-9-]+)\/([a-z0-9-]+)\/?$/.exec(href);
  return match ? { municipality_id: match[1], item_id: match[2] } : undefined;
}

export function createAnalytics(measurementId: string, getWindow: () => AnalyticsWindow | undefined) {
  let started = false;
  let lastKey = "";
  let lastLocation = "";

  function activeWindow(): AnalyticsWindow | undefined {
    if (!measurementId) return undefined;
    const win = getWindow();
    return win?.location.hostname === ANALYTICS_HOST ? win : undefined;
  }

  // gtag.js は配列ではなく arguments オブジェクトを命令として読む
  const toArguments: (...args: unknown[]) => IArguments = function () {
    // eslint-disable-next-line prefer-rest-params
    return arguments;
  };
  function gtag(win: AnalyticsWindow, ...args: unknown[]) {
    (win.dataLayer ??= []).push(toArguments(...args));
  }

  /** 表示中のページを記録する。同じURLでは1回だけ。ほかのイベントより先に呼ぶ。 */
  function syncPage(): AnalyticsWindow | undefined {
    const win = activeWindow();
    if (!win) return undefined;
    // クエリはページの切り替えを区別するためだけに使い、送らない
    const key = win.location.pathname + win.location.search;
    if (key === lastKey) return win;
    const page = {
      page_location: win.location.origin + safePath(win.location.pathname),
      page_referrer: lastLocation || safeReferrer(win.document.referrer, win.location.origin),
    };
    if (!started) {
      started = true;
      // 順序を変えない: set → js → config
      gtag(win, "set", {
        send_page_view: false,
        allow_google_signals: false,
        allow_ad_personalization_signals: false,
        ...page,
      });
      gtag(win, "js", new Date());
      gtag(win, "config", measurementId);
      const script = win.document.createElement("script");
      script.async = true;
      script.src = `https://www.googletagmanager.com/gtag/js?id=${measurementId}`;
      win.document.head.appendChild(script as never);
    } else {
      // set は、拡張計測(スクロール・外部リンク)を含む以降のイベントに効く
      gtag(win, "set", page);
    }
    gtag(win, "event", "page_view", page);
    lastKey = key;
    lastLocation = page.page_location;
    return win;
  }

  return {
    syncPage: () => void syncPage(),

    trackSearchResults({ municipalityId, resultCount, itemId }: SearchResultsEvent) {
      const win = syncPage();
      if (!win) return;
      gtag(win, "event", "view_search_results", {
        municipality_id: municipalityId,
        result_count: resultCount,
        result_status: resultCount === 0 ? "zero" : resultCount === 1 ? "single" : "multiple",
        ...(itemId ? { item_id: itemId } : {}),
      });
    },

    trackSelect(type: SelectType, href: string) {
      const item = itemFromHref(href);
      if (!item) return;
      const win = syncPage();
      if (win) gtag(win, "event", "select_content", { content_type: type, ...item });
    },
  };
}

export const analytics = createAnalytics(MEASUREMENT_ID, () =>
  typeof window === "undefined" ? undefined : (window as unknown as AnalyticsWindow),
);
