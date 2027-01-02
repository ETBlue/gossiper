import { describe, expect, it } from 'vitest'
import type { Part } from './buildElements'
import { COLORS, ENDED_GREY, lineLook } from './style'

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
