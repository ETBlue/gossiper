import { describe, expect, it } from 'vitest'
import { FAN_STEP, type Part } from './buildElements'
import { COLORS, ENDED_GREY, lineLook, stylesheet } from './style'

const part = (colorKey: string, ended = false): Part => ({ kind: 'relationship', colorKey, ended })

describe('lineLook', () => {
  it('[LN-24] gives a line with one part one plain colour', () => {
    expect(lineLook([part('rel-family')])).toEqual({
      fill: 'solid',
      color: COLORS['rel-family'],
      sourceColor: COLORS['rel-family'],
      targetColor: COLORS['rel-family'],
    })
  })

  it('[LN-24] gives 3 parts hard colour stops, each colour twice', () => {
    const [c1, c2, c3] = [COLORS['rel-family'], COLORS['kind-address'], COLORS['kind-thought']]
    expect(lineLook([part('rel-family'), part('kind-address'), part('kind-thought')])).toEqual({
      fill: 'linear-gradient',
      colors: `${c1} ${c1} ${c2} ${c2} ${c3} ${c3}`,
      positions: '0 33.33 33.33 66.67 66.67 100',
      // The arrow does not take the gradient. Each end has the colour of the part next to it.
      sourceColor: c1,
      targetColor: c3,
    })
  })

  it('[LN-24] gives 2 parts the stops 0, 50, 50, 100', () => {
    const look = lineLook([part('rel-rivalry'), part('kind-membership')])
    expect(look.fill === 'linear-gradient' && look.positions).toBe('0 50 50 100')
  })

  it('[LN-24] draws an ended part grey', () => {
    const debt = COLORS['kind-debt']
    expect(lineLook([part('rel-family', true), part('kind-debt')])).toEqual({
      fill: 'linear-gradient',
      colors: `${ENDED_GREY} ${ENDED_GREY} ${debt} ${debt}`,
      positions: '0 50 50 100',
      sourceColor: ENDED_GREY,
      targetColor: debt,
    })
  })

  it('[LN-24] has a colour for every colour key, and no two are the same', () => {
    const keys = [
      'rel-romance', 'rel-family', 'rel-friendship', 'rel-loyalty', 'rel-mentor', 'rel-employment',
      'rel-rivalry', 'rel-other', 'kind-address', 'kind-thought', 'kind-debt', 'kind-belief',
      'kind-other', 'kind-membership', 'kind-same-person',
    ]
    const colours = keys.map((key) => COLORS[key])
    expect(colours.every((colour) => typeof colour === 'string')).toBe(true)
    expect(new Set([...colours, ENDED_GREY]).size).toBe(keys.length + 1)
  })
})

/** The value of one style of one rule, for an element with this data. */
function styleOf(selector: string, name: string, data: Record<string, unknown> = {}): unknown {
  const rule = stylesheet.find((each) => each.selector === selector)
  if (!rule) throw new Error(`there is no rule "${selector}"`)
  const value = rule.style[name]
  return typeof value === 'function' ? value({ data: (key) => data[key] }) : value
}

describe('stylesheet', () => {
  const box = { shape: { shape: 'empty', width: 240, height: 140 } }
  const circle = { shape: { shape: 'circle', radius: 50 } }

  it('[GR-50] gives the tag of a frame that is a box no fill and no border, by its shape', () => {
    expect(styleOf('node.frame', 'background-opacity', box)).toBe(0)
    expect(styleOf('node.frame', 'border-width', box)).toBe(0)
    expect(styleOf('node.frame', 'width', box)).toBe(240)
    expect(styleOf('node.frame', 'height', box)).toBe(140)
    // The anchor rule comes later. It must not give the box a border again.
    expect(styleOf('node.frame.anchor', 'border-width', box)).toBe(0)
    // No rule decides the fill or the border by the classes `bare` or `empty`. The one
    // rule for `empty` sets only the text.
    const byClass = stylesheet.filter((rule) => /\.(bare|empty)/.test(rule.selector))
    expect(byClass.flatMap((rule) => Object.keys(rule.style)).sort()).toEqual([
      'label', 'line-height', 'text-max-width', 'text-wrap',
    ])
  })

  it('[LY-22] writes the text of an empty anchor group under its name, wrapped, in both views', () => {
    // One rule for a frame and for a plain group node: both carry the class `empty`.
    expect(styleOf('node.empty', 'label', { label: '測試神殿' })).toBe('測試神殿\n這個群組目前沒有你可以看到的成員。')
    expect(styleOf('node.empty', 'text-wrap')).toBe('wrap')
    // The text is narrower than the empty anchor frame, which is 240 wide.
    expect(styleOf('node.empty', 'text-max-width')).toBe(220)
  })

  it('[GR-50] gives the tag of a frame that holds a node a white fill and a border', () => {
    expect(styleOf('node.frame', 'background-opacity', circle)).toBe(1)
    expect(styleOf('node.frame', 'border-width', circle)).toBe(1)
    expect(styleOf('node.frame.anchor', 'border-width', circle)).toBe(2.5)
    // The tag is as wide as its name: 13 for each character, and 14.
    expect(styleOf('node.frame', 'width', { ...circle, label: '測試商會' })).toBe(66)
    expect(styleOf('node.frame', 'height', circle)).toBe(22)
  })

  it('[LN-27] writes the label of a line level, on a solid background', () => {
    expect(styleOf('edge', 'text-rotation')).toBe('none')
    expect(styleOf('edge', 'text-background-opacity')).toBe(1)
    expect(styleOf('edge', 'text-margin-y')).toBe(-11)
  })

  it('[LN-25] draws a line with the class `bend` as a curve with one control point', () => {
    expect(styleOf('edge.bend', 'curve-style')).toBe('unbundled-bezier')
    expect(styleOf('edge.bend', 'control-point-distances', { bend: -60 })).toBe(-60)
    expect(styleOf('edge.bend', 'control-point-weights')).toBe(0.5)
    // Cytoscape measures the bend from the middle of the two node centres, as `buildElements` does.
    expect(styleOf('edge.bend', 'edge-distances')).toBe('node-position')
    // The rule comes after the rule `edge`, so it wins over the plain curve style.
    const selectors = stylesheet.map((rule) => rule.selector)
    expect(selectors.indexOf('edge.bend')).toBeGreaterThan(selectors.indexOf('edge'))
  })

  it('[LN-25] fans the lines of one pair out by the step that `buildElements` counts with', () => {
    expect(styleOf('edge', 'control-point-step-size')).toBe(FAN_STEP)
    expect(FAN_STEP).toBe(48)
    expect(styleOf('edge', 'curve-style')).toBe('bezier')
  })

  it('[LN-28] draws a moved label as a source label at its distance, and hides the label at the middle', () => {
    expect(styleOf('edge.label-moved', 'label')).toBe('')
    expect(styleOf('edge.label-moved', 'source-label')).toBe('data(label)')
    expect(styleOf('edge.label-moved', 'source-text-offset', { labelOffset: 125 })).toBe(125)
    expect(styleOf('edge.label-moved', 'source-text-margin-y')).toBe(-11)
    expect(styleOf('edge.label-moved', 'source-text-rotation')).toBe('none')
    // The marks move with the label.
    expect(styleOf('edge.label-moved.two-way-differs', 'source-label', { label: '姊妹' })).toBe('⇄ 姊妹')
    expect(styleOf('edge.label-moved.kind-same-person', 'source-label', { label: '同一人' })).toBe('＝同一人')
    // The rule comes after the rules that write a mark into `label`, so the label at the middle stays empty.
    const selectors = stylesheet.map((rule) => rule.selector)
    expect(selectors.indexOf('edge.label-moved')).toBeGreaterThan(selectors.indexOf('edge.two-way-differs'))
    expect(selectors.indexOf('edge.label-moved')).toBeGreaterThan(selectors.indexOf('edge.kind-same-person'))
  })
})
