# 自動テスト

追加ライブラリなしで、Node.js 標準のテストランナー(`node --test`)と TypeScript の型除去を使う。

**Node.js 24 以上が必要**(動作確認: 24.19.0)。GitHub Actions のビルドは Node.js 20 のままで、テストはCIでは実行しない(ローカルで実行する)。
`src/lib` のモジュールを直接読み込んで検査するため、Next.js のビルドとは独立して実行できる。

## 実行

```sh
npm run build   # SEOテスト(out/ の検査)に必要。ほかのテストだけならビルド不要
npm test        # すべてのテスト。最後に件数(tests / pass / fail)が表示される
```

一部だけ実行する場合: `node --import ./scripts/test/register.mjs --test scripts/test/common/search.test.mjs`

out/ がない場合、SEOテストはスキップされる(skipped に表示)。

## 構成

| ファイル | 対象 |
| --- | --- |
| `common/data.test.mjs` | 全自治体: 品目ID・別名の重複、必須項目、分別区分、粗大ごみ料金・制度変更・共通ルールの参照先、出典URL・確認日の形式、関連品目、他自治体データの混在 |
| `common/search.test.mjs` | 全自治体: 全品目名・別名で見つかること、表記ゆれ、1文字の完全一致ルール、検索結果・候補・ページの一致、下書きが出ないこと、0件 |
| `common/features.test.mjs` | 全自治体: 自治体固有機能(制度変更・プラスチック分別・判定・粗大ごみ・家電・小型家電・電池)の出し分け。架空の自治体で、機能が無効・設定がない・別の自治体の設定・データがない場合に案内が出ないこと。登録済みの自治体では従来の表示と一致すること |
| `common/municipality-registry.test.mjs` | 全自治体: 自治体データのビルド時検証(登録表・管理情報・機能とデータの対応)、存在しない自治体IDで代替表示しないこと、管理情報がクライアントのJSに入らないこと。架空の自治体による異常系 |
| `common/publication.test.mjs` | 全自治体: 公開状態の制御(公開中の自治体・都道府県だけを選ぶ、未公開・未対応のURLは404)、未公開の自治体のデータ登録・下書き品目へのリンク・他自治体の参照・出典URLと確認日の形式の検出、データファイルと登録表の対応、生成ページが公開中の自治体と公開品目だけであること。架空の自治体で公開・未公開の両方を検証 |
| `common/region.test.mjs` | 全自治体: 共通部品の地域(メニュー・フッター・トップ・404・検索の案内)が自治体マスターの値から作られ、架空の自治体で福岡市の値が混ざらないこと。既定の地域の検証。共通部品のソースに福岡市を直接書いていないこと |
| `common/search-index.test.mjs` | 全自治体: 検索の自治体別分離。架空の2自治体で、同じ品目名・同じ別名でも自治体ごとの結果になること、除外条件がその自治体だけに効くこと、施行日の切替、索引に本文・出典が入らないこと。登録データの索引が公開品目と一致し下書き・他自治体を含まないこと、除外条件の検証。索引の読み込み(1回だけ取得、失敗時の再取得、404・不正なIDは補わない)。ビルド後: 索引ファイルが公開中の自治体の分だけで中身が一致、トップ・検索の最初のJSに品目の本文がないこと |
| `common/item-views.test.mjs` | 全自治体: クライアントに渡す品目情報(一覧・自治体ページ・関連する品目・分別が変わる品目・判定結果のリンク)が、施行日の前後とも従来の表示と一致し、公開品目だけであること。検索結果1件時の品目の詳細(1品目分)が公開品目だけで、読み込み(1回だけ取得、失敗時の再取得、別の自治体・別の品目は補わない)。ビルド後: 詳細ファイルが公開品目の分だけで中身が一致、どのJSにも品目の本文がないこと、公開対象のファイルに下書き・未公開の品目がないこと |
| `common/seo.test.mjs` | out/: sitemap とページの一致、canonical、title・description、noindex、構造化データ、AdSenseコード、ads.txt、robots.txt、リンク切れ |
| `municipalities/fukuoka-city/search-regression.test.mjs` | 福岡市: 基準データ(`search-baseline.json`)との比較(施行日の前日・当日) |
| `municipalities/fukuoka-city/search-cases.test.mjs` | 福岡市: 誤ヒット防止・除外条件・0件/1件/複数件の個別ケース |
| `municipalities/fukuoka-city/rule-change.test.mjs` | 福岡市: 2027年2月1日の切替、日本時間の日付境界、判定保留品目 |
| `municipalities/fukuoka-city/plastic-checker.test.mjs` | 福岡市: プラスチック分別判定の全経路 |
| `municipalities/fukuoka-city/profile.test.mjs` | 福岡市: 管理情報(基本情報・団体コード・よく調べる品目・機能)と、プラスチック分別の案内文が移行前の表示内容と一致すること |

共通テストは `src/data/municipalities.json` の全自治体を自動で対象にする。自治体固有のテストは `municipalities/<自治体ID>/` に置く。

## 検索回帰の基準データ

`search-baseline.json` は「これまでの検索結果からの変化」を検出するためのもので、内容が正しいことは保証しない(正しさは `search-cases.test.mjs` で確かめる)。
検索結果を意図して変えたときだけ、次で作り直し、差分をレビューしてからcommitする。

```sh
npm run test:update-search-baseline
```

## 対象外(手動確認・作業用スクリプトで実施)

ブラウザでの操作(検索候補・判定画面・低速回線・JavaScript初期化前の操作)、PC・スマートフォン表示、本番サイトの確認。
