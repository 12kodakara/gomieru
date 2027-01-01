import type { Metadata } from "next";
import Link from "next/link";
import Breadcrumbs from "@/components/Breadcrumbs";
import PageShell from "@/components/PageShell";
import { MEASUREMENT_ID } from "@/lib/analytics";
import { SITE_NAME, buildOpenGraph } from "@/lib/site";

const TITLE = "プライバシーポリシー";
const DESCRIPTION = `${SITE_NAME}における個人情報の取り扱い、アクセス解析、Google AdSenseの広告コード、Cookieの利用等についてご案内します。`;

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/privacy/" },
  openGraph: buildOpenGraph(TITLE, DESCRIPTION),
};

export default function PrivacyPage() {
  return (
    <PageShell>
      <div className="py-6">
        <Breadcrumbs items={[{ name: "トップ", href: "/" }, { name: TITLE }]} />
        <h1 className="mt-3 text-xl font-bold text-gray-900 sm:text-2xl">プライバシーポリシー</h1>
        <p className="mt-2 text-sm text-gray-500">
          「{SITE_NAME}」（以下「当サイト」といいます）における、利用者情報の取り扱いについて説明します。
        </p>

        <div className="mt-6 space-y-6 text-sm leading-relaxed text-gray-700">
        <section>
          <h2 className="text-base font-bold text-gray-900">個人情報の取り扱いについて</h2>
          <p className="mt-2">
            当サイトは、会員登録など利用者が個人情報を登録する仕組みを設けていません。利用者から情報をお預かりするのは、次の「お問い合わせについて」に記載するお問い合わせフォームをご利用いただいた場合のみです。
          </p>
        </section>

        <section>
          <h2 className="text-base font-bold text-gray-900">お問い合わせについて</h2>
          <p className="mt-2">
            当サイトでは、お問い合わせの受付にGoogle LLCが提供するGoogleフォームを利用しています。お問い合わせの際にご入力いただく内容（お問い合わせ種別・お問い合わせ内容、および任意でご入力いただくお名前・メールアドレス）は、お問い合わせへの確認・回答、掲載情報の修正などサイトの改善のためにのみ利用し、法令に基づく場合を除き、ご本人の同意なく第三者に提供することはありません。フォームに入力された情報はGoogleのサービス上で管理されます。Googleによる情報の取り扱いについては、Googleのプライバシーポリシーをご確認ください。
          </p>
        </section>

        <section>
          <h2 className="text-base font-bold text-gray-900">アクセス解析について</h2>
          {/* 計測を有効にしたビルドでだけ「利用している」と表示し、実際の動作と一致させる */}
          {MEASUREMENT_ID ? (
            <>
              <p className="mt-2">
                当サイトでは、利用状況を把握してサイトを改善する（品目の追加や検索の改善など）ために、Google LLCのアクセス解析サービス「Google Analytics」を利用しています。
              </p>
              <p className="mt-2">
                Google Analyticsは、Cookie等を利用して、閲覧したページ、参照元のサイト、スクロールや外部サイトへのリンクのクリックなどの操作、検索結果の件数や選んだ品目、利用端末・ブラウザの情報、おおよその地域などを収集し、Googleに送信します。検索欄に入力した文字は、Google Analyticsに送信しません。収集された情報は、Googleのプライバシーポリシーに基づいて管理されます。
              </p>
              <p className="mt-2">
                欧州経済領域・英国・スイスなど、同意が必要な地域から利用する場合は、同意の画面でアクセス解析を許可したときだけ情報を収集します。許可するまで、また拒否した場合は、Google Analyticsを読み込みません。同意はページ下部の「Cookieの同意設定を変更」からいつでも変更でき、変更の画面を開くと収集を止め、Google Analyticsが保存したCookieを削除します。同意の状態を確認できない場合も、情報を収集しません。
              </p>
              <p className="mt-2">
                検索結果ページには同意の画面がないため、直前にほかのページで確認した同意の状態（このブラウザに保存し、30分を過ぎると使いません）に従います。
              </p>
              <p className="mt-2">
                収集を無効にするには、ブラウザの設定でCookieを無効にするか、Googleが提供する
                <a href="https://tools.google.com/dlpage/gaoptout?hl=ja" target="_blank" rel="noopener noreferrer" className="text-green-700 underline underline-offset-2 hover:text-green-800">
                  Google アナリティクス オプトアウト アドオン
                </a>
                をご利用ください。
              </p>
            </>
          ) : (
            <p className="mt-2">
              当サイトでは、サイトの改善を目的として、Google Analyticsなどのアクセス解析サービスを利用する場合があります。導入した場合、これらのサービスはCookie等を利用して、個人を特定しない形でアクセス状況（閲覧ページ、滞在時間、利用端末の種類など）を収集することがあります。取得されたデータの取り扱いについては、各サービス提供者のプライバシーポリシーをご確認ください。
            </p>
          )}
        </section>

        <section>
          <h2 className="text-base font-bold text-gray-900">広告配信について</h2>
          <p className="mt-2">
            当サイトは、Google LLCが提供する広告配信サービス「Google AdSense」を利用するため、検索結果ページを除く各ページに広告コードを設置しています。広告の配信は、Googleによる審査と設定に基づいて行われます。
          </p>
          <p className="mt-2">
            検索欄に入力した文字は検索結果ページのURLに含まれるため、検索結果ページには広告コードを設置していません。また、メールアドレスや電話番号とみられる文字は、URLに入れる前に取り除きます。すべての個人情報を判別できるわけではないため、検索欄には氏名や住所などの個人情報を入力しないでください。
          </p>
          <p className="mt-2">
            この広告コードを通じて、Googleなどの第三者配信事業者が、利用者のブラウザにCookieを保存したり、保存されたCookieを読み取ったりする場合があります。また、ウェブビーコン、IPアドレス、その他の識別子を利用して情報を収集する場合があります。収集される情報には、当サイトや他のサイトへのアクセス状況などが含まれ、広告の配信や広告効果の測定などのために、Googleやそのパートナーによって利用・共有される場合があります。
          </p>
          <p className="mt-2">
            Googleは、こうした情報をもとに、利用者の興味・関心に合わせた広告（パーソナライズド広告）を表示する場合があります。パーソナライズド広告は、Googleの「広告設定」（My Ad Center）で無効にできます。Googleによる情報の使用については、下記の「Googleの関連ページ」をご確認ください。
          </p>
        </section>

        <section>
          <h2 className="text-base font-bold text-gray-900">Cookieについて</h2>
          <p className="mt-2">
            Cookieとは、利用者のブラウザに保存される情報で、サイトの利用状況などを記憶する仕組みです。Cookieの保存を望まない場合は、ブラウザの設定でCookieを無効にしたり、保存済みのCookieを削除したりできます。ただし、その場合、当サイトの一部機能が正しく動作しない可能性があります。パーソナライズド広告だけを無効にしたい場合は、Googleの「広告設定」をご利用ください。
          </p>
        </section>

        <section>
          <h2 className="text-base font-bold text-gray-900">Googleの関連ページ</h2>
          <ul className="mt-2 list-disc space-y-1.5 pl-5">
            <li>
              <a href="https://policies.google.com/technologies/partner-sites?hl=ja" target="_blank" rel="noopener noreferrer" className="text-green-700 underline underline-offset-2 hover:text-green-800">
                Google のサービスを使用するサイトやアプリから収集した情報の Google による使用
              </a>
            </li>
            <li>
              <a href="https://myadcenter.google.com/" target="_blank" rel="noopener noreferrer" className="text-green-700 underline underline-offset-2 hover:text-green-800">
                Google 広告設定（My Ad Center）
              </a>
            </li>
            <li>
              <a href="https://policies.google.com/privacy?hl=ja" target="_blank" rel="noopener noreferrer" className="text-green-700 underline underline-offset-2 hover:text-green-800">
                Google プライバシーポリシー
              </a>
            </li>
          </ul>
          <p className="mt-1 text-xs text-gray-500">いずれもGoogleの外部サイトが新しいタブで開きます。</p>
        </section>

        <section>
          <h2 className="text-base font-bold text-gray-900">第三者配信事業者について</h2>
          <p className="mt-2">
            アクセス解析・広告配信サービスを提供する第三者事業者は、それぞれ独自のプライバシーポリシーに基づいてデータを取り扱います。当サイトは、これら第三者事業者によるデータの取り扱いについて、直接管理する立場にありません。各事業者のポリシーについては、各事業者の公式サイトをご確認ください。
          </p>
        </section>

        <section>
          <h2 className="text-base font-bold text-gray-900">外部リンクについて</h2>
          <p className="mt-2">
            当サイトには、各自治体の公式サイトなど外部サイトへのリンクを掲載しています。リンク先のサイトで提供される情報の正確性やプライバシーに関する取り扱いについて、当サイトは責任を負いかねます。リンク先のサイトをご利用の際は、各サイトの利用規約・プライバシーポリシーをご確認ください。
          </p>
        </section>

        <section>
          <h2 className="text-base font-bold text-gray-900">免責事項</h2>
          <p className="mt-2">
            当サイトは、掲載内容の正確性・完全性・有用性についてできる限りの注意を払っていますが、これを保証するものではありません。ごみの分別・収集方法・料金・制度は自治体の都合により変更される場合があります。当サイトの情報を利用したことにより生じたいかなる損害についても、当サイトは責任を負いかねます。最終的なご判断は、必ず各自治体の公式情報をご確認のうえ行ってください。
          </p>
        </section>

        <section>
          <h2 className="text-base font-bold text-gray-900">著作権について</h2>
          <p className="mt-2">
            当サイトに掲載している文章・構成等の著作権は、特に明記がない限り当サイトに帰属します。自治体公式サイト等から確認した情報を参考に作成したコンテンツについては、出典元を明記するよう努めています。
          </p>
        </section>

        <section>
          <h2 className="text-base font-bold text-gray-900">プライバシーポリシーの変更について</h2>
          <p className="mt-2">
            当サイトは、法令の変更やサービス内容の変更等に応じて、本ポリシーの内容を予告なく変更することがあります。変更後の内容は、本ページに掲載した時点から効力を生じるものとします。
          </p>
        </section>

        <section>
          <h2 className="text-base font-bold text-gray-900">お問い合わせ窓口</h2>
          <p className="mt-2">
            本ポリシーに関するお問い合わせは、
            <Link href="/contact/" className="text-green-700 underline underline-offset-2 hover:text-green-800">
              お問い合わせページ
            </Link>
            よりご連絡ください。
          </p>
        </section>
        </div>
      </div>
    </PageShell>
  );
}
