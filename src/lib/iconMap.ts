import type { ComponentType, SVGProps } from "react";
import {
  BottleIcon,
  BoxIcon,
  FlameIcon,
  NewspaperIcon,
  PlugIcon,
  RecycleIcon,
  SofaIcon,
  TrashBagIcon,
} from "@/components/icons/CategoryIcons";
import {
  AirConditionerIcon,
  BicycleIcon,
  FridgeIcon,
  FutonIcon,
  LaptopIcon,
  MicrowaveIcon,
  TvIcon,
  WashingMachineIcon,
} from "@/components/icons/ItemIcons";

import type { CategoryIconKey } from "./types";

export type IconComponent = ComponentType<SVGProps<SVGSVGElement>>;

/**
 * 分別区分のアイコンの種類ごとのイラスト。区分IDとの対応は自治体ごとの管理情報
 * (category_display、getCategoryIconKeys)で決める。対応のない区分は、呼び出し側で
 * 従来の色点表示にする(他の自治体のアイコンで補わない)。
 */
export const categoryIconsByKey: Record<CategoryIconKey, IconComponent> = {
  flame: FlameIcon,
  recycle: RecycleIcon,
  "trash-bag": TrashBagIcon,
  bottle: BottleIcon,
  sofa: SofaIcon,
  plug: PlugIcon,
  newspaper: NewspaperIcon,
  box: BoxIcon,
};

/**
 * 品目idごとのイラストアイコン(トップページ「よく調べる品目」用)。
 * 未登録のidは呼び出し側でカテゴリアイコンにフォールバックする。
 */
export const itemIconComponents: Record<string, IconComponent> = {
  bicycle: BicycleIcon,
  microwave: MicrowaveIcon,
  futon: FutonIcon,
  tv: TvIcon,
  refrigerator: FridgeIcon,
  "washing-machine": WashingMachineIcon,
  "air-conditioner": AirConditionerIcon,
  pc: LaptopIcon,
};
