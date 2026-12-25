import FormattedText from "./FormattedText";
import { splitUnlistedFeeNote } from "@/lib/features";
import type { BulkyWasteFee, BulkyWasteRule } from "@/lib/types";

const linkClass = "text-green-700 underline underline-offset-2 hover:text-green-800";

function formatFee(fee: number): string {
  return `${fee.toLocaleString("ja-JP")}円`;
}

function ExternalLink({ href, children, className = linkClass }: { href: string; children: string; className?: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {children}
      <span aria-hidden="true"> ↗</span>
      <span className="sr-only">(外部サイトが新しいタブで開きます)</span>
    </a>
  );
}

/** 品目別の粗大ごみ処理手数料。公式の収集品目一覧にない品目は、金額を出さず電話での確認を案内する。 */
function BulkyWasteFeeTable({
  fee,
  rule,
  municipalityName,
}: {
  fee: BulkyWasteFee;
  rule: BulkyWasteRule;
  municipalityName: string;
}) {
  const rows = fee.fees ?? [];
  const unlistedNote = splitUnlistedFeeNote(rule);

  return (
    <div className="mt-2 rounded-md border border-orange-300 p-3 text-sm leading-relaxed text-gray-700">
      <h3 className="font-bold text-gray-900">粗大ごみの料金</h3>
      {rows.length === 1 && !rows[0].condition && (
        <p className="mt-1 text-2xl font-bold text-orange-700">{formatFee(rows[0].fee)}</p>
      )}
      {(rows.length > 1 || rows[0]?.condition) && (
        <table className="mt-1 w-full border-collapse">
          <tbody>
            {rows.map((row) => (
              <tr key={row.condition} className="border-b border-gray-200 last:border-b-0">
                <th className="py-1.5 pr-3 text-left font-normal">{row.condition}</th>
                <td className="whitespace-nowrap py-1.5 text-right text-base font-bold text-orange-700">{formatFee(row.fee)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {fee.unlisted && unlistedNote && (
        <p className="mt-1">
          {unlistedNote.before}
          {unlistedNote.after !== undefined && (
            <>
              <span className="whitespace-nowrap">{rule.phone}</span>
              {unlistedNote.after}
            </>
          )}
        </p>
      )}
      {fee.note && <p className="mt-1">{fee.note}</p>}
      {fee.listed_as && <p className="mt-1 text-xs text-gray-500">収集品目一覧では「{fee.listed_as}」の区分です。</p>}
      {rule.fee_list_url && (
        <p className="mt-1 text-xs text-gray-500">
          <ExternalLink href={rule.fee_list_url}>{`${municipalityName}の収集品目一覧`}</ExternalLink>（{rule.source_checked_at}確認）
        </p>
      )}
    </div>
  );
}

interface BulkyWasteGuideProps {
  rule: BulkyWasteRule;
  fee?: BulkyWasteFee;
  municipalityName: string;
  /** 基本は別の分別で、大きさなどの条件によって粗大ごみになる品目の場合にtrue。 */
  conditional: boolean;
}

/** 粗大ごみの料金・申込方法。共通の手順は municipality-rules の1か所だけで管理する。 */
export default function BulkyWasteGuide({ rule, fee, municipalityName, conditional }: BulkyWasteGuideProps) {
  const steps = fee?.unlisted && rule.phone_steps ? rule.phone_steps : rule.steps;

  return (
    <div>
      <h2 className="border-l-2 border-orange-500 pl-2 text-base font-bold text-gray-900">
        {conditional ? "粗大ごみになる場合の料金と申込方法" : "粗大ごみの料金と申込方法"}
      </h2>
      {conditional && (
        <p className="mt-2 text-sm leading-relaxed text-gray-700">
          指定袋に入れて口が結べない大きさのものや、重さで袋が破れるものなど、「粗大ごみ」になる場合だけ申し込みが必要です。
        </p>
      )}
      {fee && <BulkyWasteFeeTable fee={fee} rule={rule} municipalityName={municipalityName} />}
      <h3 className="mt-4 text-sm font-bold text-gray-900">{municipalityName}の粗大ごみ受付に申し込む</h3>
      <div className="mt-2 flex flex-col gap-2 text-sm sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4">
        {rule.apply_url && !fee?.unlisted && (
          <ExternalLink
            href={rule.apply_url}
            className="inline-flex min-h-11 items-center justify-center rounded-md bg-green-700 px-4 py-2.5 font-bold text-white hover:bg-green-800"
          >
            インターネットで申し込む
          </ExternalLink>
        )}
        {rule.phone && (
          <span>
            <a href={`tel:${rule.phone}`} className={`${linkClass} whitespace-nowrap font-bold`}>
              電話 {rule.phone}
            </a>
            <span className="block text-xs text-gray-500">{rule.phone_hours}</span>
          </span>
        )}
        {rule.line_url && !fee?.unlisted && <ExternalLink href={rule.line_url}>LINEでの申込方法</ExternalLink>}
      </div>
      <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-gray-700">
        {steps.map((step, index) => (
          <li key={index}>{step}</li>
        ))}
      </ol>
      {rule.notes && (
        <FormattedText text={rule.notes} className="mt-2 whitespace-pre-line text-sm leading-relaxed text-gray-700" />
      )}
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {rule.ticket_shop_url && <ExternalLink href={rule.ticket_shop_url}>粗大ごみ処理券の取扱店</ExternalLink>}
        {rule.source_url && rule.source_title && <ExternalLink href={rule.source_url}>{rule.source_title}</ExternalLink>}
      </p>
    </div>
  );
}
