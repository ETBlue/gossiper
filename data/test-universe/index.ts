import type { DraftUniverseInput } from '../../src/model/draft'

/**
 * The test universe. It is made up, and its names say so.
 * Tests count its records by hand. So it holds exactly the records that Task 6 of the plan
 * lists (`docs/superpowers/plans/2026-12-27-map-prototype-part-1.md`), with the same ids.
 * A new record needs a new row in the plan, a row in `docs/edge-cases.md` and a test.
 */

type Input = Required<DraftUniverseInput>
type NameInput = Input['names'][number]
type ClaimInput = Input['claims'][number]
type EventInput = Input['events'][number]
type NodeInput = NameInput['owner']
/** A step of the version `novel`. */
type NovelStep = 'p1v1' | 'p1v2' | 'p2v1' | 'p2v2'

const zh = (text: string) => ({ 'zh-TW': text })
const both = (text: string, ja: string) => ({ 'zh-TW': text, ja })
const entity = (id: string): NodeInput => ({ type: 'entity', id })
const group = (id: string): NodeInput => ({ type: 'group', id })
const atEvent = (id: string) => ({ kind: 'event' as const, id })
const day = (n: number) => ({ earliest: n, latest: n, precision: 'day' as const })

/** What most records share: certainty `canon` and the source `test-source`. */
const proof = { certainty: 'canon' as const, sources: [{ sourceId: 'test-source' }] }

/** A name of kind `main` with the id `name-<owner id>`, or with `id` when it is given. */
function mainName(
  owner: NodeInput,
  text: string,
  ja: string,
  step: NovelStep,
  more: Partial<NameInput> = {},
): NameInput {
  return {
    id: `name-${owner.id}`,
    owner,
    text: both(text, ja),
    kind: 'main',
    learnAt: { novel: step },
    ...proof,
    ...more,
  }
}

/** A relationship between two nodes. */
function rel(
  id: string,
  relationshipType: NonNullable<ClaimInput['relationshipType']>,
  direction: 'mutual' | 'one-way',
  from: NodeInput,
  to: NodeInput,
  step: NovelStep,
  label: string,
  more: Partial<ClaimInput> = {},
): ClaimInput {
  return {
    id,
    kind: 'relationship',
    relationshipType,
    direction,
    from,
    to,
    label: zh(label),
    learnAt: { novel: step },
    ...proof,
    ...more,
  }
}

/** A membership of an entity in a group. */
function member(
  entityId: string,
  groupId: string,
  step: NovelStep,
  more: Partial<ClaimInput> = {},
): ClaimInput {
  return {
    id: `member-${entityId}-${groupId}`,
    kind: 'membership',
    from: entity(entityId),
    to: group(groupId),
    label: zh('成員'),
    learnAt: { novel: step },
    ...proof,
    ...more,
  }
}

function event(
  id: string,
  title: string,
  participants: NodeInput[],
  step: NovelStep,
  more: Partial<EventInput> = {},
): EventInput {
  return {
    id,
    title: zh(title),
    participants: participants.map((ref) => ({ ref })),
    learnAt: { novel: step },
    ...proof,
    ...more,
  }
}

export const draft: DraftUniverseInput = {
  id: 'test-universe',
  name: both('測試宇宙', 'テスト宇宙'),
  defaultAnchor: 'jia',

  versions: [
    {
      id: 'novel',
      name: both('測試小說', 'テスト小説'),
      isReference: true,
      isDefault: true,
      steps: [
        { id: 'p1v1', label: zh('第一部 1'), part: zh('第一部') },
        { id: 'p1v2', label: zh('第一部 2'), part: zh('第一部') },
        { id: 'p2v1', label: zh('第二部 1'), part: zh('第二部') },
        { id: 'p2v2', label: zh('第二部 2'), part: zh('第二部') },
      ],
    },
    {
      id: 'comic',
      name: both('測試漫畫', 'テスト漫画'),
      steps: [
        { id: 'c1', label: zh('漫畫 1') },
        { id: 'c2', label: zh('漫畫 2') },
        { id: 'c3', label: zh('漫畫 3') },
      ],
      // No comic step maps to `p2v2`. A record learned at `p2v2` is not in `comic`.
      stepTable: { c1: 'p1v1', c2: 'p1v2', c3: 'p2v1' },
    },
  ],

  sources: [
    { id: 'test-source', title: zh('測試小說'), kind: 'novel' },
    { id: 'test-source-2', title: zh('測試設定集'), kind: 'fanbook' },
  ],

  entities: [
    { id: 'jia' },
    { id: 'yi' },
    { id: 'bing' },
    { id: 'ding' },
    { id: 'wu' },
    { id: 'ji' },
    { id: 'geng' },
    { id: 'xin' },
    { id: 'mask' },
  ],

  groups: [
    { id: 'house-a', kind: 'family' },
    { id: 'house-b', kind: 'family' },
    { id: 'shop', kind: 'company' },
    { id: 'guild', kind: 'company' },
    { id: 'temple', kind: 'temple' },
  ],

  names: [
    mainName(entity('jia'), '測試甲', 'テスト甲', 'p1v1'),
    mainName(entity('yi'), '測試乙', 'テスト乙', 'p1v1', { usedUntil: atEvent('ev-adoption') }),
    mainName(entity('yi'), '新乙', '新乙', 'p2v1', {
      id: 'name-yi-new',
      usedFrom: atEvent('ev-adoption'),
    }),
    mainName(entity('bing'), '測試丙', 'テスト丙', 'p1v1'),
    mainName(entity('ding'), '測試丁', 'テスト丁', 'p1v1'),
    mainName(entity('wu'), '測試戊', 'テスト戊', 'p1v1'),
    mainName(entity('ji'), '測試己', 'テスト己', 'p1v1'),
    // The only name of `geng`. So `geng` is learned at `p1v2`.
    mainName(entity('geng'), '測試庚', 'テスト庚', 'p1v2'),
    mainName(entity('xin'), '測試辛', 'テスト辛', 'p1v1'),
    mainName(entity('mask'), '面具人', '仮面の人', 'p1v1'),

    mainName(group('house-a'), '甲家', '甲家', 'p1v1'),
    mainName(group('house-b'), '乙家', '乙家', 'p1v1'),
    mainName(group('shop'), '測試商會', 'テスト商会', 'p1v1'),
    mainName(group('guild'), '測試公會', 'テストギルド', 'p1v1', {
      usedUntil: atEvent('ev-leave'),
    }),
    mainName(group('guild'), '新公會', '新ギルド', 'p1v2', {
      id: 'name-guild-new',
      usedFrom: atEvent('ev-leave'),
    }),
    mainName(group('temple'), '測試神殿', 'テスト神殿', 'p1v1'),
  ],

  periods: [{ id: 'period-early', name: zh('測試早期') }],

  events: [
    // The two swap events come in a different order in `comic`.
    event('ev-swap-1', '測試事件一', [entity('jia'), entity('yi')], 'p1v2', {
      date: day(110),
      learnAt: { novel: 'p1v2', comic: 'c2' },
    }),
    event('ev-swap-2', '測試事件二', [entity('jia'), entity('yi')], 'p2v1', {
      date: day(200),
      learnAt: { novel: 'p2v1', comic: 'c1' },
    }),
    event('ev-leave', '戊離開己', [entity('wu'), entity('ji')], 'p1v2', { date: day(120) }),
    // No date, no period and no order link. It is the only undated event.
    event('ev-undated', '時間不明的事件', [entity('yi')], 'p1v2'),
    // A vague time that is still inside a period. So it is not undated.
    event('ev-adoption', '乙被收養並改名', [entity('jia'), entity('yi')], 'p2v1', {
      periodId: 'period-early',
      timeBasis: 'estimated',
    }),
    event('ev-reveal', '丁發現真相', [entity('jia'), entity('ding')], 'p2v1', { date: day(210) }),
    event('ev-move', '丙轉到神殿', [entity('bing')], 'p2v1', { date: day(220) }),
    // A group-level event: the two groups took part, and no entity is named.
    event('ev-contract', '商會與公會簽約', [group('shop'), group('guild')], 'p1v2', {
      date: day(100),
    }),
  ],

  orderLinks: [{ id: 'order-leave', a: 'ev-leave', relation: 'before', b: 'ev-adoption', ...proof }],

  claims: [
    // Ties between entities.
    rel('rel-jia-yi', 'family', 'mutual', entity('jia'), entity('yi'), 'p1v1', '姊妹', {
      eventIds: ['ev-adoption'],
    }),
    rel('rel-yi-bing', 'friendship', 'mutual', entity('yi'), entity('bing'), 'p1v1', '朋友'),
    rel('rel-bing-ding', 'mentor', 'mutual', entity('bing'), entity('ding'), 'p1v1', '師徒'),
    rel('rel-ding-wu', 'family', 'mutual', entity('ding'), entity('wu'), 'p1v1', '兄弟'),
    rel('claim-ended', 'employment', 'mutual', entity('wu'), entity('ji'), 'p1v1', '雇用', {
      happensUntil: atEvent('ev-leave'),
      knownBy: [{ knower: group('guild') }],
    }),
    rel('claim-late', 'friendship', 'mutual', entity('jia'), entity('ji'), 'p2v2', '朋友', {
      certainty: 'author',
    }),
    rel('claim-mask-jia', 'rivalry', 'one-way', entity('mask'), entity('jia'), 'p1v1', '敵視'),
    {
      id: 'same-xin-mask',
      kind: 'same-person',
      from: entity('xin'),
      to: entity('mask'),
      label: zh('同一人'),
      learnAt: { novel: 'p2v2' },
      knownBy: [{ knower: entity('jia'), since: atEvent('ev-reveal') }],
      ...proof,
    },
    rel('rel-mask-ji', 'loyalty', 'mutual', entity('mask'), entity('ji'), 'p2v2', '效忠', {
      knownBy: [{ knower: entity('mask') }, { knower: entity('ji') }],
    }),
    rel('rel-private', 'romance', 'mutual', entity('bing'), entity('ding'), 'p1v2', '戀人', {
      knownBy: [{ knower: entity('bing') }, { knower: entity('ding') }],
    }),
    {
      id: 'belief-ding',
      kind: 'belief',
      from: entity('ding'),
      to: entity('wu'),
      label: zh('以為戊已經死了'),
      truth: 'false',
      truthLearnAt: { novel: 'p2v1' },
      learnAt: { novel: 'p1v2' },
      ...proof,
    },
    {
      id: 'claim-novel-only',
      kind: 'debt',
      from: entity('yi'),
      to: entity('bing'),
      label: zh('欠債'),
      learnAt: { novel: 'p1v1' },
      appliesTo: ['novel'],
      ...proof,
    },
    {
      id: 'addr-jia-yi',
      kind: 'address',
      from: entity('jia'),
      to: entity('yi'),
      label: both('小乙', '乙ちゃん'),
      learnAt: { novel: 'p1v1' },
      ...proof,
    },
    {
      id: 'addr-yi-jia',
      kind: 'address',
      from: entity('yi'),
      to: entity('jia'),
      label: both('甲姊', '甲姉さん'),
      learnAt: { novel: 'p1v1' },
      ...proof,
    },
    {
      id: 'thought-jia-yi-pos',
      kind: 'thought',
      from: entity('jia'),
      to: entity('yi'),
      label: zh('覺得乙很可靠'),
      tone: 'positive',
      learnAt: { novel: 'p1v1' },
      ...proof,
    },
    {
      id: 'thought-yi-jia-neg',
      kind: 'thought',
      from: entity('yi'),
      to: entity('jia'),
      label: zh('覺得甲很煩'),
      tone: 'negative',
      learnAt: { novel: 'p1v1' },
      ...proof,
      certainty: 'implied',
    },

    // Other claims. A group can have every kind of claim that an entity can.
    {
      id: 'fact-bing',
      kind: 'fact',
      from: entity('bing'),
      label: zh('怕火'),
      learnAt: { novel: 'p1v2' },
      knownBy: [
        // No certainty and no sources. Both come from the claim.
        { knower: entity('jia') },
        {
          knower: entity('ding'),
          since: atEvent('ev-reveal'),
          certainty: 'implied',
          sources: [{ sourceId: 'test-source-2' }],
        },
      ],
      ...proof,
    },
    rel('claim-group-group', 'rivalry', 'mutual', group('shop'), group('guild'), 'p1v1', '競爭', {
      knownBy: [{ knower: { type: 'common' } }],
      eventIds: ['ev-contract'],
    }),
    member('jia', 'house-a', 'p1v1'),
    member('yi', 'house-a', 'p1v1'),
    member('yi', 'shop', 'p1v1'),
    member('bing', 'shop', 'p1v1', { happensUntil: atEvent('ev-move') }),
    member('bing', 'temple', 'p2v1', { happensFrom: atEvent('ev-move') }),
    member('ding', 'house-b', 'p1v1'),
    member('wu', 'house-b', 'p1v1'),
    member('wu', 'guild', 'p1v1'),
    member('ji', 'guild', 'p1v1'),
    member('geng', 'shop', 'p1v2'),
    // A group inside a group: `shop` is part of `guild`. Both are companies.
    // The reader learns it at `p1v2`, later than the two groups.
    {
      id: 'member-shop-guild',
      kind: 'membership',
      from: group('shop'),
      to: group('guild'),
      label: zh('加盟'),
      learnAt: { novel: 'p1v2' },
      ...proof,
    },
  ],
}
