import type { CampaignDef } from '@/engine/campaign';

export const BLITZKRIEG_CAMPAIGN: CampaignDef = {
  id: 'western_blitzkrieg_1939_1940',
  name: '1939–1940 欧州電撃戦キャンペーン',
  description:
    '戦果に応じて次作戦が分岐し、生き残った精鋭ドイツ軍コア部隊（XP・ランク・進化兵器）を次戦へ引き継ぐキャンペーンモード。',
  startNodeId: 'poland_1939',
  nodes: [
    {
      scenarioId: 'poland_1939',
      stage: 1,
      title: '第1作戦：ポーランド国境突破',
      subtitle: '1939年9月 — 欧州電撃戦の幕開け',
      branches: {
        major_victory: {
          nextScenarioId: 'low_countries_1940',
          routeLabel: '電撃ルート',
          summary: '早期突破に成功！軍資金 +300 と生存精鋭部隊を引き継ぎ、低地諸国へ電撃進軍。',
          bonusFunds: 300,
        },
        victory: {
          nextScenarioId: 'ardennes_1940',
          routeLabel: '通常ルート',
          summary: 'ポーランド制圧完了。軍資金 +150 と生存精鋭部隊を引き継ぎ、アルデンヌ突破作戦へ。',
          bonusFunds: 150,
        },
        draw: {
          nextScenarioId: 'dunkirk_1940',
          routeLabel: '消耗戦ルート',
          summary: '決着が長引き、英仏連合軍が集結。ダンケルク橋頭堡での最終決戦へ。',
          bonusFunds: 0,
        },
        defeat: {
          nextScenarioId: null,
          routeLabel: '敗北',
          summary: '作戦失敗。編成を見直して第1作戦から再挑戦してください。',
          bonusFunds: 0,
        },
      },
    },
    {
      scenarioId: 'low_countries_1940',
      stage: 2,
      title: '第2作戦：低地諸国電撃突破',
      subtitle: '1940年5月 — 運河網と橋梁を巡る機甲電撃戦',
      branches: {
        major_victory: {
          nextScenarioId: 'ardennes_1940',
          routeLabel: '電撃縦深ルート',
          summary: '運河線を電撃突破！軍資金 +300 と精鋭部隊を引き継ぎ、アルデンヌ奇襲へ転進。',
          bonusFunds: 300,
        },
        victory: {
          nextScenarioId: 'dunkirk_1940',
          routeLabel: '包囲殲滅ルート',
          summary: '低地諸国を制圧。軍資金 +150 と精鋭部隊を引き継ぎ、ダンケルク包囲戦へ。',
          bonusFunds: 150,
        },
        draw: {
          nextScenarioId: 'dunkirk_1940',
          routeLabel: '強行決戦ルート',
          summary: '膠着した戦線を打開するため、ダンケルク方面へ全軍を集結。',
          bonusFunds: 0,
        },
        defeat: {
          nextScenarioId: null,
          routeLabel: '敗北',
          summary: '運河防衛線を突破できず作戦失敗。',
          bonusFunds: 0,
        },
      },
    },
    {
      scenarioId: 'ardennes_1940',
      stage: 2,
      title: '第3作戦：アルデンヌの森突破',
      subtitle: '1940年5月 — 密林と山岳を抜ける奇襲強行渡河',
      branches: {
        major_victory: {
          nextScenarioId: 'dunkirk_1940',
          routeLabel: '電撃包囲ルート',
          summary: 'ムーズ川渡河に電撃成功！軍資金 +300 と精鋭部隊を引き継ぎ、ダンケルク完全包囲へ。',
          bonusFunds: 300,
        },
        victory: {
          nextScenarioId: 'dunkirk_1940',
          routeLabel: '通常進撃ルート',
          summary: 'アルデンヌ突破完了。軍資金 +150 と精鋭部隊を引き継ぎ、最終決戦ダンケルクへ。',
          bonusFunds: 150,
        },
        draw: {
          nextScenarioId: null,
          routeLabel: '戦線膠着（キャンペーン終了）',
          summary: 'ムーズ川で戦線が膠着し、西部戦線攻勢は一時停止となりました。',
          bonusFunds: 0,
        },
        defeat: {
          nextScenarioId: null,
          routeLabel: '敗北',
          summary: '密林での強行渡河に失敗しました。',
          bonusFunds: 0,
        },
      },
    },
    {
      scenarioId: 'dunkirk_1940',
      stage: 3,
      title: '第4作戦：ダンケルク包囲戦',
      subtitle: '1940年5月 — 悪天候下の橋頭堡攻略と制空権争奪',
      branches: {
        major_victory: {
          nextScenarioId: null,
          routeLabel: '西部戦線 電撃完全制覇！',
          summary: '悪天候を物ともせず英仏連合軍を完全包囲。欧州電撃戦キャンペーン大勝利！',
          bonusFunds: 0,
        },
        victory: {
          nextScenarioId: null,
          routeLabel: '西部戦線 勝利達成',
          summary: 'ダンケルク橋頭堡を制圧。欧州電撃戦キャンペーンを完遂しました。',
          bonusFunds: 0,
        },
        draw: {
          nextScenarioId: null,
          routeLabel: 'ダンケルク撤退許容（終了）',
          summary: '敵主力の撤退を許したものの、大陸本土の制圧を達成して作戦終了。',
          bonusFunds: 0,
        },
        defeat: {
          nextScenarioId: null,
          routeLabel: '敗北',
          summary: 'ダンケルク攻略に失敗しました。',
          bonusFunds: 0,
        },
      },
    },
  ],
};
