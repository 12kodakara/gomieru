// 福岡市で意図して決めた検索結果(誤ヒットの防止・検索漏れの修正)を、語ごとに明示的に確かめる。
import { test } from "node:test";
import assert from "node:assert/strict";
import { search, ruleChange } from "../../helpers.mjs";

const today = ruleChange.todayInJapan();
const ids = (w) => search.searchItems(w, today).filter((r) => r.item.municipality_id === "fukuoka-city").map((r) => r.item.id);

// [検索語, 結果がこの品目だけ(1件)]
const ONE = [
  ["テレビ", "tv"], ["てれび", "tv"], ["TV", "tv"], ["ｔｖ", "tv"],
  ["ラップトップ", "pc"], ["ノートパソコン", "pc"], ["グラス", "cup"], ["コップ", "cup"],
  ["眼鏡", "glasses"], ["メガネ", "glasses"], ["鏡", "mirror"], ["石", "stone"],
  ["石油ストーブ", "kerosene-stove"], ["食用油", "cooking-oil"], ["サラダ油", "cooking-oil"],
  ["加熱式たばこ", "heated-tobacco"], ["加熱式タバコ", "heated-tobacco"], ["電子たばこ", "heated-tobacco"],
  ["スマホ", "mobile-phone"], ["チャリ", "bicycle"],
];
// 誤ヒットを防いだ語: 結果0件
const NONE = ["ラップ", "らっぷ", "サングラス", "グラスファイバー"];
// 複数件: [検索語, 含むべき品目, 含まないべき品目]
const MANY = [
  ["ストーブ", ["oil-heater", "fan-heater", "kerosene-stove"], []],
  ["電池", ["dry-battery", "rechargeable-battery", "button-battery"], []],
  ["油", ["kerosene", "cooking-oil"], []],
];
// 除外の対象: [検索語, 含まないべき品目]
const EXCLUDED = [
  ["デスク", "pc"], ["ノート", "pc"], ["さら", "cooking-oil"], ["サラダ油", "plate"], ["石", "kerosene-stove"],
  ["鏡", "glasses"], ["サングラス", "cup"], ["グラスファイバー", "cup"], ["ラップ", "pc"],
];

for (const [w, id] of ONE) test(`「${w}」は ${id} の1件`, () => assert.deepEqual(ids(w), [id]));
for (const w of NONE) test(`「${w}」は0件(誤ヒット防止)`, () => assert.deepEqual(ids(w), []));
for (const [w, must] of MANY) test(`「${w}」は複数件で ${must.join("・")} を含む`, () => {
  const r = ids(w); assert.ok(r.length > 1 && must.every((id) => r.includes(id)), `[${r.join(",")}]`);
});
for (const [w, id] of EXCLUDED) test(`「${w}」に ${id} が混ざらない(除外条件)`, () => assert.ok(!ids(w).includes(id), `[${ids(w).join(",")}]`));

// 「の捨て方」などを付けても品目名だけと同じ結果になり、短い名前への誤誘導がないこと
const SAME_WITH_SUFFIX = [
  ["電動自転車のバッテリー", ["e-bike-battery"]], ["車のバッテリー", ["car-battery"]], ["ガステーブル", ["gas-stove"]],
  ["ガスボンベ", ["gas-cylinder"]], ["カセットボンベ", ["spray-can"]], ["車いす", ["wheelchair", "electric-wheelchair"]],
  ["電動車いす", ["electric-wheelchair"]], ["ピアノ", ["piano", "electronic-piano"]], ["電子ピアノ", ["electronic-piano"]],
  ["割れたびん", ["glass"]], ["薬品のびん", ["glass"]], ["ガラスびん", ["glass-bottle"]], ["空き缶", ["aluminum-can", "steel-can"]],
  ["アルミ缶", ["aluminum-can"]], ["スチール缶", ["steel-can"]], ["コイン電池", ["coin-battery"]], ["ボタン電池", ["button-battery"]],
  ["注射針", ["syringe-needle"]],
];
for (const [w, expected] of SAME_WITH_SUFFIX) {
  test(`「${w}」は語尾を付けても ${expected.join("・")}`, () => {
    for (const q of [w, `${w}の捨て方`, `${w}の処分方法`]) assert.deepEqual(ids(q), expected, q);
  });
}

// 文字が重なるだけの別の品目は出さない
const NOT_OTHER_ITEMS = [
  "網", "あみ", "テーブルクロス",
  "パソコン周辺機器", "グラスファイバー製品", "布", "針金", "卵",
];
for (const w of NOT_OTHER_ITEMS) {
  test(`「${w}」は別の品目を出さない`, () => {
    for (const q of [w, `${w}の捨て方`]) assert.deepEqual(ids(q), [], q);
  });
}

// 別名や除外データで、正しい品目だけに案内する
const ONLY_THESE = [
  ["こたつ", ["kotatsu"]], ["こたつ布団", ["futon"]], ["灯油", ["kerosene"]], ["灯油用ポリタンク", ["poly-tank"]],
  ["乳白色のびん", ["glass"]], ["食品", ["kitchen-waste"]], ["パック", ["milk-carton"]],
  ["卵パック", ["plastic-container"]], ["食品トレイ", ["plastic-container"]], ["マヨネーズの容器", ["plastic-container"]],
];
for (const [w, expected] of ONLY_THESE) {
  test(`「${w}」は ${expected.join("・")} だけを出す`, () => {
    for (const q of [w, `${w}の捨て方`]) assert.deepEqual(ids(q), expected, q);
  });
}

// 2文字のかなの別名(いし・かさ・くつ・さら 等)は、別の語の一部としては一致させない
for (const w of ["おいしいもの", "かさたて", "くつした", "そんざいしない", "くつ箱", "さらしあめ", "びんせん"]) {
  test(`「${w}」は短い別名の品目を出さない`, () => {
    for (const q of [w, `${w}の捨て方`]) assert.deepEqual(ids(q), [], q);
  });
}
for (const [w, expected] of [
  ["いし", ["stone"]], ["かさ", ["umbrella"]], ["くつ", ["shoes"]], ["さら", ["plate"]],
  ["いしの捨て方", ["stone"]], ["かさの捨て方", ["umbrella"]], ["くつの処分方法", ["shoes"]], ["さらの出し方", ["plate"]],
  ["かさは何ごみ", ["umbrella"]], ["いす 粗大ごみ", ["chair"]], ["一升びん", ["glass-bottle"]],
]) {
  test(`短い別名「${w}」は ${expected.join("・")}`, () => assert.deepEqual(ids(w), expected));
}

// 別名の追加: 正しい品目だけを出す。短い語は限定した別名の部分一致で案内する
const ADDED = [
  ["殺虫剤の缶", "spray-can"], ["卓上コンロ", "cassette-stove"], ["コード", "charger"], ["プラグ", "charger"], ["バリカン", "electric-shaver"],
  ["アルミ箔", "aluminum-foil"], ["缶詰の缶", "steel-can"], ["卵の殻", "kitchen-waste"], ["貝殻", "kitchen-waste"], ["ハガキ", "mixed-paper"],
  ["書類", "mixed-paper"], ["トイレットペーパーの芯", "mixed-paper"], ["ラップの芯", "mixed-paper"], ["ティッシュの箱", "mixed-paper"],
  ["パンフレット", "mixed-paper"], ["ディスプレイ", "pc"], ["ケチャップの容器", "plastic-container"], ["シャンプーのボトル", "plastic-container"],
  ["剪定樹木", "pruned-branches"], ["室外機", "air-conditioner"],
];
for (const [w, id] of ADDED) {
  test(`別名「${w}」は ${id} だけを出す`, () => {
    for (const q of [w, `${w}の捨て方`]) assert.deepEqual(ids(q), [id], q);
  });
}

// 追加した別名の一部にすぎない語では、その品目を出さない
const NOT_ADDED = [
  ["レコード盤", "charger"], ["レコードプレーヤー", "charger"], ["コードレス掃除機", "charger"], ["圧着ハガキ", "mixed-paper"], ["書類ケース", "mixed-paper"],
  ["給湯器の室外機", "air-conditioner"], ["ラップ", "mixed-paper"], ["トイレ", "mixed-paper"], ["トイレットペーパー", "mixed-paper"], ["ペーパー", "mixed-paper"],
  ["ティッシュ", "mixed-paper"], ["パン", "mixed-paper"], ["郵便", "mixed-paper"], ["プラ", "charger"], ["カン", "electric-shaver"], ["ボトル", "plastic-container"],
];
for (const [w, id] of NOT_ADDED) {
  test(`「${w}」に ${id} を出さない`, () => {
    for (const q of [w, `${w}の捨て方`]) assert.ok(!ids(q).includes(id), `${q}: ${ids(q)}`);
  });
}

// 正式品目の追加分は、その品目だけに案内する
const NEW_ITEMS = [
  ["農薬", "hazardous-chemicals"], ["薬品(劇物・劇薬)", "hazardous-chemicals"], ["薬品類", "hazardous-chemicals"],
  ["ガソリン", "gasoline-diesel"], ["軽油", "gasoline-diesel"], ["水銀温度計", "mercury-thermometer"],
  ["珪藻土のバスマット", "diatomite-bath-mat"], ["レシート", "non-recyclable-paper"], ["圧着ハガキ", "non-recyclable-paper"],
  ["保冷剤", "ice-pack-desiccant"], ["乾燥剤", "ice-pack-desiccant"],
  ["紙コップ", "paper-cup-plate"], ["紙コップ・紙皿", "paper-cup-plate"],
  ["照明器具のかさ", "lamp-shade"], ["照明のかさ", "lamp-shade"],
  ["空気清浄機", "air-purifier-dehumidifier"], ["除湿器", "air-purifier-dehumidifier"],
  ["カセットテープ", "cassette-video-tape"], ["ビデオテープ", "cassette-video-tape"],
];
for (const [w, id] of NEW_ITEMS) {
  test(`「${w}」は${id}だけを出す`, () => {
    for (const q of [w, `${w}の捨て方`]) assert.deepEqual(ids(q), [id], q);
  });
}

// 追加した品目が、区分の違う語の候補に出ないようにする
const NOT_SHOWN = [
  ["コップ", "paper-cup-plate"], ["皿", "paper-cup-plate"], ["かさ", "lamp-shade"], ["ランプ", "lamp-shade"],
  ["薬", "hazardous-chemicals"], ["油", "gasoline-diesel"], ["油", "non-recyclable-paper"], ["着物", "non-recyclable-paper"],
  ["紙箱", "non-recyclable-paper"], ["ハガキ", "non-recyclable-paper"], ["ビニール", "non-recyclable-paper"], ["土", "diatomite-bath-mat"],
  ["バスマット", "diatomite-bath-mat"], ["温度計", "mercury-thermometer"], ["テープ", "cassette-video-tape"], ["ビデオ", "cassette-video-tape"],
];
for (const [w, id] of NOT_SHOWN) {
  test(`「${w}」に${id}を出さない`, () => {
    for (const q of [w, `${w}の捨て方`]) assert.ok(!ids(q).includes(id), q);
  });
}

// 別名の追加分は、対応する品目だけに案内する
const ADDED_ALIASES = [
  ["あんま機", "massage-device"], ["OAチェア", "chair"], ["牡蠣殻", "kitchen-waste"], ["動物のエサ", "kitchen-waste"], ["ペットフード", "kitchen-waste"],
  ["角材", "lumber"], ["木くず", "lumber"], ["合板", "lumber"], ["ベニヤ板", "lumber"],
  ["カセットデッキ", "cd-dvd-player"], ["ビデオデッキ", "cd-dvd-player"], ["レコードプレーヤー", "cd-dvd-player"],
  ["紙の芯", "mixed-paper"], ["キッチンペーパーの芯", "mixed-paper"], ["付箋", "mixed-paper"], ["名刺", "mixed-paper"], ["メモ紙", "mixed-paper"],
  ["岩石", "stone"], ["ゴム靴", "shoes"], ["スキー靴", "shoes"], ["芝生", "weeds"], ["石油缶", "18l-can"], ["壺", "vase"],
  ["電話帳", "books"], ["百科事典", "books"], ["土砂", "soil"], ["鳥小屋", "pet-house"], ["生木", "pruned-branches"],
  ["ニット素材の服", "clothing"], ["PHS", "mobile-phone"], ["漂白剤の容器", "detergent-container"], ["薬味のチューブ容器", "plastic-container"],
  ["よしず", "bamboo-blind"], ["エレクトーン", "electronic-piano"], ["プラスチック製の茶碗", "tableware"], ["茶碗類（プラスチック製）", "tableware"],
];
for (const [w, id] of ADDED_ALIASES) {
  test(`「${w}」は${id}だけを案内する`, () => {
    for (const q of [w, `${w}の捨て方`]) assert.deepEqual(ids(q), [id], q);
  });
}

const NOT_SHOWN_BY_ALIAS = [
  ["コード", "cd-dvd-player"], ["レコード", "cd-dvd-player"], ["ビデオ", "cd-dvd-player"], ["デッキ", "cd-dvd-player"],
  ["石", "18l-can"], ["石油", "18l-can"], ["油", "18l-can"], ["薬", "plastic-container"], ["チューブ", "plastic-container"],
  ["板", "lumber"], ["生", "pruned-branches"], ["生", "weeds"], ["ゴム", "shoes"], ["スキー", "shoes"],
  ["ペット", "kitchen-waste"], ["フード", "kitchen-waste"], ["動物", "kitchen-waste"], ["漂白剤", "detergent-container"],
  ["電話", "books"], ["鳥", "pet-house"], ["茶碗", "tableware"],
];
for (const [w, id] of NOT_SHOWN_BY_ALIAS) {
  test(`「${w}」に${id}を出さない`, () => {
    for (const q of [w, `${w}の捨て方`]) assert.ok(!ids(q).includes(id), q);
  });
}

// 正式品目の追加分(第4弾)は、その品目だけに案内する
const NEW_ITEMS_4 = [
  ["ペットのトイレ砂", "pet-toilet-sand"], ["猫砂", "pet-toilet-sand"], ["哺乳瓶", "baby-bottle"], ["ほ乳びん", "baby-bottle"],
  ["布団乾燥機", "futon-dryer"], ["ホース", "garden-hose"], ["インクカートリッジ", "ink-cartridge"], ["畳", "tatami"],
  ["ゴルフバッグ", "golf-bag"], ["タイヤチェーン", "tire-chain"], ["釣り針", "fishing-hook-line"], ["釣り糸", "fishing-hook-line"],
  ["補聴器", "hearing-aid"], ["デジタルオーディオプレーヤー", "digital-audio-player"], ["電話機", "telephone"], ["マウス", "computer-mouse"],
  ["外付けHDD", "external-drive"], ["外付けドライブ（ＣＤ，ＤＶＤなど）", "external-drive"], ["犬の死体", "animal-carcass"], ["ペットの死体", "animal-carcass"],
];
for (const [w, id] of NEW_ITEMS_4) {
  test(`「${w}」は${id}だけを出す`, () => {
    for (const q of [w, `${w}の捨て方`]) assert.deepEqual(ids(q), [id], q);
  });
}

const NOT_SHOWN_4 = [
  ["タイヤ", "tire-chain"], ["布団", "futon-dryer"], ["布", "futon-dryer"], ["乾燥機", "futon-dryer"], ["ペット", "animal-carcass"], ["ペット", "pet-toilet-sand"],
  ["猫", "animal-carcass"], ["犬", "animal-carcass"], ["動物", "animal-carcass"], ["砂", "pet-toilet-sand"], ["トイレ", "pet-toilet-sand"],
  ["バッグ", "golf-bag"], ["ゴルフ", "golf-bag"], ["びん", "baby-bottle"], ["プリンター", "ink-cartridge"], ["プレーヤー", "digital-audio-player"],
  ["オーディオ", "digital-audio-player"], ["デジタル", "digital-audio-player"], ["釣り", "fishing-hook-line"], ["針", "fishing-hook-line"], ["糸", "fishing-hook-line"],
  ["チェーン", "tire-chain"], ["ディスク", "external-drive"], ["マウスピース", "computer-mouse"], ["ホースリール", "garden-hose"],
];
for (const [w, id] of NOT_SHOWN_4) {
  test(`「${w}」に${id}を出さない`, () => {
    for (const q of [w, `${w}の捨て方`]) assert.ok(!ids(q).includes(id), q);
  });
}

const NEW_ITEMS_5 = [
  ["バイク", "motorcycle"], ["スクーター", "motorcycle"], ["原付", "motorcycle"], ["車のシート", "car-parts"], ["車のホイール", "car-parts"],
  ["レンガ", "brick-block"], ["ブロック", "brick-block"], ["瓦", "brick-block"], ["温水便座", "toilet-seat"], ["暖房便座", "toilet-seat"],
  ["ブラインド", "blind"], ["額縁", "picture-frame"], ["ランニングマシン", "training-machine"], ["エアロバイク", "training-machine"],
  ["食洗機", "dishwasher"], ["食器乾燥機", "dish-dryer"], ["手押し車", "silver-car"], ["水槽", "aquarium"], ["造花", "artificial-flower"], ["ウォーターサーバー", "water-server"],
];
for (const [w, id] of NEW_ITEMS_5) {
  test(`「${w}」は${id}だけを出す`, () => {
    for (const q of [w, `${w}の捨て方`]) assert.deepEqual(ids(q), [id], q);
  });
}

const NOT_SHOWN_5 = [
  ["自転車", "motorcycle"], ["マウンテンバイク", "motorcycle"], ["ロードバイク", "motorcycle"], ["キックバイク", "motorcycle"], ["バイクのタイヤ", "motorcycle"],
  ["自転車のホイール", "car-parts"], ["自転車のシート", "car-parts"], ["車のシートカバー", "car-parts"], ["レゴブロック", "brick-block"], ["おもちゃのブロック", "brick-block"],
  ["食器", "dishwasher"], ["食器", "dish-dryer"], ["電動シルバーカー", "silver-car"], ["ウォーターサーバーのボトル", "water-server"], ["温水器", "water-server"], ["わら", "brick-block"], ["子供用マウンテンバイク", "motorcycle"],
];
for (const [w, id] of NOT_SHOWN_5) {
  test(`「${w}」に${id}を出さない`, () => {
    for (const q of [w, `${w}の捨て方`]) assert.ok(!ids(q).includes(id), q);
  });
}

// 複合語で、修飾語の側の品目だけが出ないようにする
// 「自転車のタイヤ」は、タイヤのページの結論(販売店へ相談)が自転車に当てはまらないため0件にする(専用の品目を追加するまで)
const COMPOUND_MISMATCH = [
  ["アイロンプリント紙", "iron"], ["こたつのヒーター", "kotatsu"], ["自転車のタイヤ", "tire"], ["自転車のタイヤ", "bicycle"], ["かがみもち", "mirror"],
  ["子供用レゴブロック", "brick-block"], ["子供用ロードバイク", "motorcycle"], ["子供用バイク", "motorcycle"], ["電動マウンテンバイク", "motorcycle"],
];
for (const [w, id] of COMPOUND_MISMATCH) {
  test(`「${w}」に${id}を出さない`, () => {
    for (const q of [w, `${w}の捨て方`]) assert.ok(!ids(q).includes(id), q);
  });
}

for (const w of ["プランターの土", "植木鉢の土"]) {
  test(`「${w}」は土だけを出す`, () => {
    for (const q of [w, `${w}の捨て方`]) assert.deepEqual(ids(q), ["soil"], q);
  });
}

test("土の別名を入力する途中の語には、土を出さない", () => {
  for (const q of ["プラ", "ぷら", "プランター", "植木", "植木鉢", "鉢", "の"]) assert.ok(!ids(q).includes("soil"), q);
});

// 区分が異なる品目は、専用の品目に案内する
const DEDICATED = [
  ["自転車のタイヤ", "bicycle-tire"], ["自転車タイヤ", "bicycle-tire"], ["自転車用タイヤ", "bicycle-tire"],
  ["こたつのヒーター", "kotatsu-heater"], ["こたつヒーター", "kotatsu-heater"], ["アイロンプリント紙", "non-recyclable-paper"],
];
for (const [w, id] of DEDICATED) {
  test(`「${w}」は${id}だけを出す`, () => {
    for (const q of [w, `${w}の捨て方`]) assert.deepEqual(ids(q), [id], q);
  });
}

const NOT_SHOWN_6 = [
  ["車のタイヤ", "bicycle-tire"], ["自転車", "bicycle-tire"], ["一輪車", "bicycle-tire"], ["リヤカー", "bicycle-tire"],
  ["こたつ", "kotatsu-heater"], ["アイロン", "non-recyclable-paper"], ["自転車のチューブ", "bicycle"],
];
for (const [w, id] of NOT_SHOWN_6) {
  test(`「${w}」に${id}を出さない`, () => {
    for (const q of [w, `${w}の捨て方`]) assert.ok(!ids(q).includes(id), q);
  });
}

test("「チラシ」は新聞紙だけを出す(新聞折り込み以外は、ページの注意点で雑がみを案内する)", () => {
  assert.deepEqual(ids("チラシ"), ["newspaper"]);
});

// 内蔵電池のある製品などを、電池の注意がないページへ案内しない
const DEVICE_WORDS = [
  ["電気かみそり", ["electric-shaver"]], ["電動カミソリ", ["electric-shaver"]], ["充電式かみそり", ["electric-shaver"]],
  ["電気シェーバー", ["electric-shaver"]], ["電動シェーバー", ["electric-shaver"]], ["電気ひげそり", ["electric-shaver"]],
  ["充電式カイロ", ["rechargeable-battery"]], ["電子カイロ", ["rechargeable-battery"]], ["USBカイロ", ["rechargeable-battery"]],
  ["充電式ホッカイロ", ["rechargeable-battery"]], ["USB充電式カイロ", ["rechargeable-battery"]],
  ["USBライター", ["rechargeable-battery"]], ["充電式ライター", ["rechargeable-battery"]], ["プラズマライター", ["rechargeable-battery"]],
  ["灯油ストーブ", ["kerosene-stove"]],
  ["電子辞書", []], ["電子辞典", []], ["電子書籍", []], ["オイルライター", []], ["薬", []],
  // これまでの案内を変えない
  ["カミソリ", ["razor"]], ["カイロ", ["disposable-warmer"]], ["ホッカイロ", ["disposable-warmer"]], ["使い捨てカイロ", ["disposable-warmer"]],
  ["ライター", ["lighter"]], ["使い捨てライター", ["lighter"]], ["辞書", ["books"]], ["灯油", ["kerosene"]], ["石油ストーブ", ["kerosene-stove"]],
  ["薬品", ["hazardous-chemicals"]], ["注射針", ["syringe-needle"]],
];
for (const [w, expected] of DEVICE_WORDS) {
  test(`「${w}」の案内先`, () => {
    for (const q of [w, `${w}の捨て方`, `${w}の処分方法`]) assert.deepEqual(ids(q), expected, q);
  });
}
