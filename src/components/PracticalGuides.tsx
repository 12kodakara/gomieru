import BulkyWasteGuide from "./BulkyWasteGuide";
import FormattedText from "./FormattedText";
import ItemLinkGrid from "./ItemLinkGrid";
import { getMunicipalityGuides } from "@/lib/features";
import { getItemById, getItemPath } from "@/lib/items";
import { getMunicipalityFeatureSet } from "@/lib/municipalityProfile";
import { getMunicipalityRules } from "@/lib/municipalityRules";
import type { Municipality } from "@/lib/types";

const linkClass = "text-green-700 underline underline-offset-2 hover:text-green-800";
const summaryClass =
  "flex min-h-11 cursor-pointer items-center px-3 py-2 text-sm font-bold text-gray-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-700";

/** 粗大ごみの料金が載っている代表的な品目(料金は各品目ページで条件別に示す)。 */
const BULKY_EXAMPLE_IDS = ["sofa", "bed", "mattress", "chest", "table", "bicycle"];

function itemLinks(municipality: Municipality, ids: string[]) {
  return ids.flatMap((id) => {
    const item = getItemById(municipality.id, id);
    return item ? [{ name: item.name, href: getItemPath(item, municipality) }] : [];
  });
}

/**
 * 自治体ページの「迷いやすいごみ」ガイド。品目ページと同じ共通データ(municipality-rules)を使い、
 * 判断の分かれ目と次の行動、品目ページへの導線だけをまとめる。初期状態は折りたたむ。
 */
export default function PracticalGuides({ municipality }: { municipality: Municipality }) {
  // 機能の設定(bulky-waste-guide / battery-devices-guide)が有効で、データがあるものだけ表示する
  const guides = getMunicipalityGuides(
    getMunicipalityFeatureSet(municipality.id),
    municipality.id,
    getMunicipalityRules(municipality.id),
    undefined,
  );
  const bulky = guides.bulkyWaste;
  const battery = guides.batteryDevices;
  if (!bulky && !battery) return null;

  return (
    <section id="guides" className="mt-8 scroll-mt-16">
      <h2 className="border-l-2 border-green-700 pl-2 text-sm font-bold text-gray-900">迷いやすいごみの出し方</h2>
      <div className="mt-3 divide-y divide-gray-200 rounded-md border border-gray-200">
        {bulky && (
          <details id="bulky-guide" className="scroll-mt-16">
            <summary className={summaryClass}>粗大ごみの料金と申し込み</summary>
            <div className="px-3 pb-4">
              <p className="text-sm leading-relaxed text-gray-700">
                指定袋に入らない大きさ・重さのものが「粗大ごみ」です。料金は品目や大きさで異なるため、品目ページで確認してから申し込んでください。
              </p>
              <div className="mt-2">
                <ItemLinkGrid items={itemLinks(municipality, BULKY_EXAMPLE_IDS)} />
              </div>
              <div className="mt-4">
                <BulkyWasteGuide rule={bulky} municipalityName={municipality.name} conditional={false} />
              </div>
            </div>
          </details>
        )}
        {battery && (
          <details id="battery-guide" className="scroll-mt-16">
            <summary className={summaryClass}>電池が入った製品の捨て方</summary>
            <div className="px-3 pb-4 text-sm leading-relaxed text-gray-700">
              <p className="font-bold text-gray-900">{battery.notes}</p>
              <dl className="mt-2 divide-y divide-gray-200 border-y border-gray-200">
                {battery.rows.map((row) => (
                  <div key={row.condition} className="py-2">
                    <dt className="font-bold text-gray-900">{row.condition}</dt>
                    <dd>
                      <FormattedText text={row.action} className="mt-0.5" />
                    </dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 text-xs font-semibold text-gray-500">よく調べる電池入りの品目</p>
              <div className="mt-1">
                <ItemLinkGrid items={itemLinks(municipality, battery.item_ids)} />
              </div>
              <p className="mt-3">
                <a href={battery.source_url} target="_blank" rel="noopener noreferrer" className={linkClass}>
                  {battery.source_title}
                  <span aria-hidden="true"> ↗</span>
                </a>
                <span className="ml-2 text-xs text-gray-500">確認日 {battery.source_checked_at}</span>
              </p>
            </div>
          </details>
        )}
      </div>
    </section>
  );
}
