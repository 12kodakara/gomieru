// 検索欄に誤って入力された個人情報を、外部のサービス(広告・解析)に渡さないための処理。
// - 検索結果ページ(URLに入力した文字が入るページ)では、広告タグを読み込まない
// - メールアドレス・電話番号など形で判別できる文字は、URLに入れる前に取り除く
// 氏名や住所は形では判別できないため、前者の「読み込まない」ことで防ぐ。
//
// removePersonalInfo と sanitizeLocation は、toString() して検索ページ内のスクリプトにも使う。
// 関数の外の値を参照しないこと。

/** 検索結果ページか(このページでは広告タグを読み込まない)。 */
export function isSearchPath(pathname: string): boolean {
  return /^\/search(\/|$)/.test(pathname);
}

/** メールアドレス・URL・郵便番号・電話番号などの長い番号を取り除く。該当がなければ入力のまま返す。 */
export function removePersonalInfo(input: string): string {
  // 全角の文字と、二重にエンコードされた貼り付けもそろえてから判定する
  let text = input.normalize("NFKC");
  for (let i = 0; i < 2 && /%[0-9a-f]{2}/i.test(text); i++) {
    try {
      text = decodeURIComponent(text).normalize("NFKC");
    } catch {
      break;
    }
  }
  text = text.replace(/[\u200b-\u200d\u2060\ufeff]/g, "");
  const cleaned = text
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/[a-z0-9._%+-]*\s*@\s*[a-z0-9-]+(\.[a-z0-9-]+)*/gi, " ")
    .replace(/〒\s*\d{3}[\s-]*\d{4}/g, " ")
    // 10桁以上の番号(電話番号・カード番号など)。区切りは空白・かっこ・ハイフンや長音など
    .replace(/\+?\(?\d(?:[\s().\u2010-\u2015\u2212\u30fc-]{0,2}\d){9,}/g, " ")
    // 〒のない郵便番号・市外局番のない電話番号(型番の一部は残す)
    .replace(/(^|[^a-z0-9-])\d{3}[\u2010-\u2015\u2212\u30fc-]\d{4}(?![\d-])/gi, "$1 ");
  return cleaned === text ? input : cleaned.replace(/\s+/g, " ").trim();
}

/** 表示中のURLのクエリとフラグメントから個人情報を取り除く(直接アクセス・再読み込み・JavaScript初期化前の送信)。 */
export function sanitizeLocation(clean: (value: string) => string): void {
  try {
    const url = new URL(window.location.href);
    const params = new URLSearchParams();
    let changed = false;
    url.searchParams.forEach(function (value, key) {
      const k = clean(key);
      const v = clean(value);
      if (k !== key || v !== value) changed = true;
      if (k && v) params.append(k, v);
    });
    const hash = url.hash.slice(1);
    if (hash && clean(hash) !== hash) {
      url.hash = "";
      changed = true;
    }
    if (!changed) return;
    const query = params.toString();
    window.history.replaceState(window.history.state, "", url.pathname + (query ? "?" + query : "") + url.hash);
  } catch {}
}
