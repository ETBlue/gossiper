import type { Certainty, ClaimKind, GroupKind, RelationshipType, Tone } from '../model/draft'

/**
 * Every text of the interface, in TW Mandarin. No component holds a text of its own.
 * A text with a changing part is a function.
 */

const claimKinds: Record<ClaimKind, string> = {
  'same-person': '同一人',
  relationship: '關係',
  membership: '成員',
  debt: '恩怨',
  address: '稱呼',
  thought: '想法',
  belief: '認知',
  fact: '事實',
  other: '其他',
}

const relationshipTypes: Record<RelationshipType, string> = {
  family: '家人',
  romance: '戀愛',
  employment: '雇傭',
  loyalty: '效忠',
  mentor: '師徒',
  friendship: '朋友',
  rivalry: '敵對',
  other: '其他關係',
}

const groupKinds: Record<GroupKind, string> = {
  family: '家族',
  company: '商會',
  temple: '神殿',
  duchy: '領地',
  'noble-rank': '貴族階級',
  retainers: '近侍',
  faction: '派系',
  other: '其他群組',
}

const certainties: Record<Certainty, string> = {
  canon: '原作',
  author: '作者說明',
  implied: '推測',
  'fan-theory': '讀者推論',
}

const tones: Record<Tone, string> = {
  positive: '正面',
  negative: '負面',
  mixed: '複雜',
  neutral: '中性',
}

export const strings = {
  loading: '載入中…',

  // Notices above the map.
  anchorReplaced: '連結指定的中心目前無法顯示，已改用預設的中心。',
  nothingToShow: '以你目前的閱讀進度，還沒有可以顯示的角色。',
  emptyGroup: '這個群組目前沒有你可以看到的成員。',
  dismiss: '關閉提示',

  // The spoiler notice.
  spoilerTitle: '先告訴我們你讀到哪裡',
  spoilerBody: '這張關係圖會藏起你還沒讀到的內容。請選擇你已經讀完的進度，之後可以隨時在上方更改。',
  spoilerChoose: '我已經讀完',
  everything: '全部讀完，顯示所有內容',
  everythingShort: '全部',
  everythingWarning: '選擇「全部」會看到所有劇情。',

  // The top bar.
  controls: '地圖設定',
  readUpTo: '我讀到',
  search: '搜尋',
  searchPlaceholder: '搜尋角色或群組',
  searchResults: '搜尋結果',
  searchNothing: '找不到符合的角色或群組。',
  entity: '角色',
  group: '群組',
  depth: '層數',
  all: '全部',
  lineMode: '連線',
  lineModeSingle: '單線',
  lineModeMultiple: '多線',
  groupBy: '分組',
  groupByNone: '不分組',
  groupByNoneHint: '每個群組顯示為一個節點',
  groupByKindHint: '這類群組顯示為外框',
  filters: '篩選',
  filtersActive: (count: number) => `篩選（${count}）`,
  filterKinds: '連線種類',
  filterCertainties: '可信度',
  filterHint: '都不勾選時，顯示全部。',
  filterClear: '清除篩選',
  legend: '圖例',
  legendColors: '線的顏色',
  legendStyles: '線的樣式',
  legendEnded: '灰色：已經結束',
  legendPrivate: '虛線：只有特定角色知道',
  legendArrow: '箭頭：單方面，從一方指向另一方',
  legendTwoWay: '⇄：雙方各有不同的內容',

  // The panels.
  panel: '詳細資料',
  line: '兩者之間',
  and: '與',
  groupOfKind: (kind: string) => `群組：${kind}`,
  close: '關閉',
  makeAnchor: '設為中心',
  otherNames: '其他名稱',
  groups: '所屬群組',
  partOf: '所屬群組',
  members: '成員',
  facts: '事實',
  claims: '與其他角色或群組',
  events: '事件',
  ended: '已結束',
  endedCount: (count: number) => `已結束（${count}）`,
  mutual: '互相',
  toward: (from: string, to: string) => `${from} 對 ${to}`,
  kindCount: (kind: string, count: number) => `${kind}：${count}`,
  relatedEvents: '相關事件',
  eventsWithBoth: '兩者都參與的事件',
  noClaims: '目前沒有可以顯示的內容。',
  estimated: '時間為推估',
  privateMark: '只有特定角色知道',
  endedMark: '已結束',
  truth: { true: '屬實', false: '不屬實', unknown: '真假未知' },
  source: '來源',

  claimKinds,
  relationshipTypes,
  groupKinds,
  certainties,
  tones,
}
