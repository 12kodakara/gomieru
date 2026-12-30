export type CategoryColor = "red" | "blue" | "orange" | "green" | "purple" | "gray" | "sky";

export interface Category {
  id: string;
  name: string;
  color: CategoryColor;
  /** 施行日(日本時間 YYYY-MM-DD)。それより前は画面に出さない。未設定なら常に有効。 */
  effective_from?: string;
  /**
   * 出し方の種類(任意)。自治体によって、ステーションに出す区分・回収ボックスへ持ち込む区分・
   * 事前申込みが必要な区分が混在するため(例: 北九州市の小物金属・電池類は回収ボックス)。
   * 公式情報で確認できた場合だけ設定する。
   */
  collection_method?: CollectionMethod;
}

/** station: ごみステーション等で収集 / collection_box: 回収ボックス等へ持ち込み / application: 事前申込み制 / not_collected: 市で収集しない */
export type CollectionMethod = "station" | "collection_box" | "application" | "not_collected";

export const COLLECTION_METHODS: readonly CollectionMethod[] = ["station", "collection_box", "application", "not_collected"];

/**
 * 分別区分のアイコンの種類(既存のアイコン素材 components/icons/CategoryIcons.tsx に対応)。
 * どの区分にどのアイコンを使うかは、自治体ごとの管理情報(category_display)で決める。
 */
export const CATEGORY_ICON_KEYS = ["flame", "recycle", "trash-bag", "bottle", "sofa", "plug", "newspaper", "box"] as const;
export type CategoryIconKey = (typeof CATEGORY_ICON_KEYS)[number];

/**
 * 分別区分の表示用の補足(自治体ごと)。同じ区分IDでも自治体によって中身が違うため、
 * 区分IDだけで決めず、その自治体の管理情報に書く。未設定なら説明は空欄、アイコンは色の点で表示する
 * (他の自治体の説明・アイコンで補わない)。
 */
export interface CategoryDisplay {
  /** 自治体ページ「ごみの種類」の概要 */
  description?: string;
  icon?: CategoryIconKey;
}

/** 自治体のデータ公開状態。published 以外の自治体は公開対象にしない(公開制限は後の段階で実装)。 */
export type MunicipalityPublicationStatus = "published" | "unpublished";

/**
 * 自治体ごとに有効・無効を切り替える機能。有効にした機能は、必要なデータが
 * そろっていることをビルド時に検証する(validateMunicipalities.ts)。
 */
export type MunicipalityFeature =
  | "bulky-waste-guide"
  | "bulky-waste-fees"
  | "home-appliance-recycling"
  | "small-appliance-box"
  | "plastic-sorting"
  | "plastic-checker"
  | "battery-devices-guide"
  | "rule-changes";

/**
 * 資料ごとの利用条件。自治体から得た利用許可(MunicipalityProfile.usage_permission)とは別に、資料1件ずつ書く。
 * - open_license: オープンライセンスの資料(CC BY 4.0 など)。ライセンスと帰属表示が必要
 * - permission: 自治体から個別に得た利用許可の範囲に入ることを確認した資料
 * - official_public: その他の公式公開情報。事実を独自の文章で書き、リンクで出典を示す
 * - unconfirmed: 利用条件が未確認(未記入も同じ扱い)。この資料を根拠にした品目は公開できない
 * 記載の内容が資料の間で食い違う場合は、利用条件ではなく品目の data_status を unverified にして表す。
 */
export const SOURCE_USAGE_TERMS = ["open_license", "permission", "official_public", "unconfirmed"] as const;
export type SourceUsageTerms = (typeof SOURCE_USAGE_TERMS)[number];

/**
 * 自治体データの出典(資料単位)。確認できていないライセンス・日付は書かない(自動で補わない)。
 * 公開されていない資料は出典にしない。
 */
export interface MunicipalityDataSource {
  /** 品目の source_refs から参照するID(自治体の中で一意) */
  id?: string;
  title: string;
  url: string;
  kind: "official_site" | "open_data";
  /** 情報提供元(例: "北九州市") */
  publisher?: string;
  usage_terms?: SourceUsageTerms;
  /** 例: "CC BY 4.0"。公式に確認できたものだけを書く */
  license?: string;
  license_url?: string;
  /** 当サイトで編集・加工しているか(open_license では必須) */
  modified?: boolean;
  /** 資料に指定された帰属表示(指定がある場合だけ、そのまま書く) */
  attribution?: string;
  /** 資料の発行日・更新日(YYYY-MM-DD) */
  updated_at?: string;
  /** 利用条件と内容を確認した日(YYYY-MM-DD) */
  checked_at?: string;
}

export interface MunicipalityContact {
  name: string;
  phone?: string;
}

export interface Prefecture {
  id: string;
  name: string;
  name_kana: string;
}

export interface Municipality {
  id: string;
  prefecture_id: string;
  name: string;
  name_kana: string;
  categories: Category[];
}

/**
 * 自治体マスターの管理情報(data/municipality-profiles.json、自治体IDごと)。
 * 画面の部品に渡す Municipality(municipalities.json)とは分け、サーバー側でだけ読み込む。
 * クライアントのJSやページのデータに含めないため(自治体数が増えても配信量が増えない)。
 * 公式に確認できていない値は書かない(未設定のままにする)。
 */
export interface MunicipalityProfile {
  /** 全国地方公共団体コード(6桁、検査数字を含む) */
  local_government_code?: string;
  official_site_url?: string;
  waste_info_url?: string;
  waste_info_name?: string;
  contact?: MunicipalityContact;
  publication_status: MunicipalityPublicationStatus;
  features: MunicipalityFeature[];
  /** 「よく調べる品目」に出す品目ID(この自治体のverified品目) */
  popular_item_ids?: string[];
  data_sources?: MunicipalityDataSource[];
  /**
   * 自治体から個別に得た利用許可の状況(自治体単位)。資料ごとのライセンスではない。
   * 状況だけを書き、個人の連絡先は書かない。
   */
  usage_permission?: { status: "requested" | "granted"; confirmed_at?: string };
  /**
   * 出典の利用条件の管理(usage_terms・source_refs)を始める前に公開した自治体だけ true。
   * 品目の source_refs と出典の usage_terms を必須にしない。新しい自治体には付けない。
   */
  source_terms_legacy?: true;
  /** 分別区分ごとの説明・アイコン(キーはこの自治体の分別区分ID) */
  category_display?: Record<string, CategoryDisplay>;
}

/**
 * 品目の公開状態。公開(ページ生成・一覧・検索・sitemap)するのは verified だけ。
 * - verified: 公式情報で確認済み。公開できる(出典URL・確認日などをビルド時に検証する)
 * - draft: 確認済みの情報をもとに作成中(下書き)
 * - unverified: 公式情報の確認が済んでいない、または公式資料の間で記載が食い違っている
 * draft / unverified には、公開できない理由(draft_reason)を必ず書く。
 */
export type DataStatus = "verified" | "draft" | "unverified";

/**
 * disposal_method は自治体ごとに自由記述で管理する（固定enumにはしない）。
 * 理由：全国展開すると自治体固有の処分方法（例:「販売店へご相談ください」）が
 * 今後も増えるため、型で選択肢を固定すると拡張性を失う。
 * その代わり、このリストを「同じ意味の表記を増やさないためのチェックリスト」として運用する。
 * 新しい品目を追加する際は、まずこのリストに合う表記がないか確認し、
 * 本当に新しい処分方法が必要な場合だけ追記すること（完了報告に追加理由を残す）。
 */
export const CANONICAL_DISPOSAL_METHODS = [
  "燃えるごみ",
  "燃えないごみ",
  "粗大ごみ",
  "空きびん・ペットボトル",
  "古紙回収へ",
  "小型充電式電池回収へ",
  "小型家電回収ボックスへ",
  "家電リサイクル法に従って処分",
  "メーカー・リネットジャパンへ回収を依頼",
  "購入店・販売店へご相談ください",
] as const;

export interface DisposalCondition {
  /** どのような場合にこの処分方法になるか（例: "指定袋に入らない大きさ・重さの場合"） */
  condition: string;
  /** その条件に該当する場合の処分方法 */
  disposal_method: string;
  /** 補足説明（任意） */
  note?: string;
}

/**
 * 自治体共通で使い回せる処分ルール（粗大ごみの申込手順、家電リサイクル法の
 * 一般的な処分方法、小型家電回収ボックスの説明など）。品目ごとに同じ文章を
 * コピーし続けないよう、municipality-rules データに1か所だけ保持する。
 * キーを増やす場合は MunicipalityRuleKey も合わせて更新すること。
 */
export interface BulkyWasteRule {
  /**
   * この自治体の「粗大ごみ」の分別区分ID。この区分の品目では、案内を「粗大ごみの料金と申込方法」として出し、
   * それ以外の品目では「粗大ごみになる場合の…」として出す(区分IDは自治体ごとに違うため、部品で決め打ちしない)。
   */
  category_id: string;
  /** 自治体ページの粗大ごみガイドの冒頭に出す、この自治体での粗大ごみの説明(未設定なら出さない) */
  definition?: string;
  /** 粗大ごみ区分以外の品目で、粗大ごみになる場合を説明する文(未設定なら出さない。他の自治体の文面で補わない) */
  conditional_note?: string;
  /** 自治体ページの粗大ごみガイドに並べる代表品目の品目ID(この自治体の公開品目) */
  guide_example_item_ids?: string[];
  /**
   * 収集品目一覧にない品目(料金データの unlisted)の案内文。{phone} を電話番号に置き換えて表示する。
   * 未設定なら案内文を出さない(他の自治体の文面で補わない)。
   */
  unlisted_fee_note?: string;
  steps: string[];
  /** 収集品目一覧にない品目(電話受付のみ)向けの手順 */
  phone_steps?: string[];
  notes?: string;
  source_title?: string;
  source_url?: string;
  source_checked_at?: string;
  phone?: string;
  phone_hours?: string;
  apply_url?: string;
  line_url?: string;
  fee_list_url?: string;
  ticket_shop_url?: string;
}

/**
 * 品目別の粗大ごみ処理手数料。data/bulky-waste-fees/<municipality_id>.json で品目idごとに管理する。
 * 公式の収集品目一覧で確認できた金額だけを書くこと。載っていない品目は unlisted にする(類似品目から流用しない)。
 */
export interface BulkyWasteFee {
  fees?: { condition?: string; fee: number }[];
  unlisted?: true;
  /** 一覧での区分名が品目名と異なる場合の、公式の表記 */
  listed_as?: string;
  note?: string;
}

export interface HomeApplianceRecyclingRule {
  description: string;
  notes?: string;
  source_title?: string;
  source_url?: string;
  source_checked_at?: string;
}

export interface SmallApplianceBoxRule {
  description: string;
  source_title?: string;
  source_url?: string;
  source_checked_at?: string;
}

/** 「プラスチック」の共通の出し方と公式情報(2027年2月1日開始)。 */
export interface PlasticSortingRule {
  /** 自治体ページの制度変更の案内文(施行日前・施行日以降)。自治体ごとの文面をデータに持つ */
  notice_before: string;
  notice_after: string;
  steps: string[];
  notes: string;
  source_title: string;
  source_url: string;
  rulebook_title: string;
  rulebook_url: string;
  source_checked_at: string;
  checker?: PlasticChecker;
}

/** プラスチック分別の簡易判定。公式の対象条件・Q&Aにある分岐だけを持つ。 */
export interface PlasticCheckerQuestion {
  id: string;
  text: string;
  hint?: string;
  /** next(次の質問)か result(判定結果)のどちらか一方を持つ */
  options: { label: string; next?: string; result?: string }[];
}

export interface PlasticCheckerResult {
  /** plastic: 対象 / excluded: 対象外 / other: 別の分別が公式に示されている / unknown: 判定できない */
  verdict: "plastic" | "excluded" | "other" | "unknown";
  title: string;
  body: string[];
  item_ids?: string[];
}

export interface PlasticChecker {
  start: string;
  questions: PlasticCheckerQuestion[];
  results: Record<string, PlasticCheckerResult>;
  source_title: string;
  source_url: string;
  source_checked_at: string;
}

/** 電池が入った製品の出し方。状態ごとに取るべき行動を示す。 */
export interface BatteryDevicesRule {
  rows: { condition: string; action: string }[];
  notes: string;
  item_ids: string[];
  source_title: string;
  source_url: string;
  source_checked_at: string;
}

export interface MunicipalityRules {
  bulkyWaste?: BulkyWasteRule;
  homeApplianceRecycling?: HomeApplianceRecyclingRule;
  smallApplianceBox?: SmallApplianceBoxRule;
  plasticSorting?: PlasticSortingRule;
  batteryDevices?: BatteryDevicesRule;
}

export type MunicipalityRuleKey = keyof MunicipalityRules;

/**
 * 施行日つきの制度変更。data/rule-changes/<municipality_id>.json で品目idごとに管理し、
 * items.ts で品目に結び付ける(品目データ本体は施行日前の内容のまま)。
 * - changed: 分別が変わる(before/after/patch が必須)
 * - undetermined: 公式情報で個別の扱いを確認できず、従来の分別のまま案内のみ出す
 * - excluded: 公式情報で対象外と明記されている。従来の分別のまま案内のみ出す
 */
export interface RuleChange {
  kind: "changed" | "undetermined" | "excluded";
  effective_from: string;
  before?: string;
  after?: string;
  note?: string;
  /** 施行日以降に品目へ上書きする内容 */
  patch?: Partial<
    Pick<
      WasteItem,
      | "category"
      | "disposal_method"
      | "conditions"
      | "description"
      | "steps"
      | "notes"
      // 施行日以降の案内の根拠が別の公式ページになる場合
      | "source_title"
      | "source_url"
      | "source_checked_at"
    >
  >;
}

export interface WasteItem {
  id: string;
  name: string;
  aliases: string[];
  /** サイト内部の分類・絞り込み用（カテゴリカード、検索結果バッジ等） */
  category: string;
  /**
   * ユーザーが最初に知るべき実際の処分・回収方法（品目ページの結論欄で優先表示）。
   * 未設定の場合は category の名称にフォールバックする。
   * 現時点では任意項目だが、将来的に verified 必須項目へ格上げしやすいよう
   * validateItems.ts の REQUIRED_TEXT_FIELDS に一行追加するだけで済む構造にしている。
   */
  disposal_method?: string;
  /**
   * 「基本はA、ただし〇〇の場合はB」という公式情報が確認できた場合にのみ設定する。
   * 推測で条件を作らないこと。品目ページでは「条件によって捨て方が変わります」として表示する。
   */
  conditions?: DisposalCondition[];
  /**
   * この品目が使う自治体共通ルール（bulkyWaste等）のキー。
   * 品目固有の description/notes は残しつつ、自治体で共通の手順・料金説明等を
   * 二重管理しないようにするための参照。品目ページでは
   * 「自治体共通の処分手順」セクションとして item-specific な内容の後に表示する。
   */
  municipality_rule_refs?: MunicipalityRuleKey[];
  municipality_id: string;
  description: string;
  /** 品目固有の注意点。公式根拠のある情報がなければ空文字にする（空なら「注意点」欄を表示しない）。 */
  notes: string;
  alternatives?: string;
  steps?: string[];
  /**
   * 品目ページの meta description を品目固有の文章で上書きする場合のみ設定する（任意）。
   * 未設定の品目は共通テンプレートの文章のまま。公式情報で確認できる内容だけを書くこと。
   */
  meta_description?: string;
  /**
   * 品目ページの見出しと title を「〜の捨て方」以外にする場合だけ設定する(任意)。
   * 「捨てる」という表現がふさわしくない品目に使う。品目名・URL・検索には影響しない。
   */
  page_title?: string;
  /** @deprecated source_url を優先。既存データ互換のため残置 */
  official_url?: string;
  /** @deprecated source_checked_at を優先。既存データ互換のため残置 */
  last_checked?: string;
  source_title?: string;
  source_url?: string;
  source_checked_at?: string;
  source_excerpt?: string;
  /** 根拠にした資料のID(この自治体の data_sources の id)。source_url は、その資料の中の該当ページを書く */
  source_refs?: string[];
  data_status: DataStatus;
  rule_change?: RuleChange;
  bulky_fee?: BulkyWasteFee;
  /** 回収場所の検索など、source_url とは別に案内する公式ページ */
  related_links?: { title: string; url: string }[];
  /**
   * data_status が verified 以外(draft / unverified)の品目が、なぜ公開できないかの短い理由(必須)。
   * `npm run list:drafts` で一覧表示するために使う。verified品目では通常不要。
   */
  draft_reason?: string;
}
