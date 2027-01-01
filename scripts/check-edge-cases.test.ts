import { describe, expect, it } from 'vitest'
import {
  checkEdgeCases,
  findTestIds,
  readCases,
  writeTested,
  type TestFile,
} from './check-edge-cases'

const header = ['| ID | Case | Given | Expected | Status | Test data |', '|---|---|---|---|---|---|']

/** A markdown table with one row per case. */
function table(...rows: [id: string, status: string][]): string {
  const lines = rows.map(([id, status]) => `| \`${id}\` | a case | given | expected | ${status} | hand-made |`)
  return ['# Cases', '', ...header, ...lines, ''].join('\n')
}

/** A test file with one test per title. */
function testFile(path: string, ...titles: string[]): TestFile {
  return { path, text: titles.map((title) => `it('${title}', () => {})`).join('\n') }
}

const twoCases = table(['SP-01', 'tested'], ['SP-02', 'planned: step 3'])
const sp01 = testFile('src/a.test.ts', '[SP-01] hides an entity')

describe('checkEdgeCases', () => {
  it('gives no problem when the tested case has a test', () => {
    expect(checkEdgeCases(twoCases, [sp01])).toEqual([])
  })

  it('gives no-test for a tested case that no test carries', () => {
    expect(checkEdgeCases(twoCases, [])).toEqual([
      { code: 'no-test', id: 'SP-01', where: 'docs/edge-cases.md' },
    ])
  })

  it('gives not-marked for a test whose case is not tested in the file', () => {
    const files = [sp01, testFile('src/b.test.ts', '[SP-02] shows a line')]
    expect(checkEdgeCases(twoCases, files)).toEqual([
      { code: 'not-marked', id: 'SP-02', where: 'src/b.test.ts' },
    ])
  })

  it('gives unknown-id, with the file path, for a test whose ID is not in the file', () => {
    const files = [sp01, testFile('src/z.test.ts', '[ZZ-99] does something')]
    expect(checkEdgeCases(twoCases, files)).toEqual([
      { code: 'unknown-id', id: 'ZZ-99', where: 'src/z.test.ts' },
    ])
  })

  it('gives duplicate-id for two rows with the same ID', () => {
    const markdown = table(['SP-01', 'tested'], ['SP-01', 'tested'])
    expect(checkEdgeCases(markdown, [sp01])).toEqual([
      { code: 'duplicate-id', id: 'SP-01', where: 'docs/edge-cases.md' },
    ])
  })

  it('gives one problem for an ID that several tests carry', () => {
    const files = [
      testFile('src/b.test.ts', '[SP-02] shows a line', '[SP-02] shows two lines'),
      testFile('src/c.test.ts', '[SP-02] shows three lines'),
      sp01,
    ]
    expect(checkEdgeCases(twoCases, files)).toEqual([
      { code: 'not-marked', id: 'SP-02', where: 'src/b.test.ts' },
    ])
  })
})

describe('writeTested', () => {
  it('sets tested for an ID that a test carries, and changes nothing else', () => {
    const before = table(['SP-01', 'planned: PR C'], ['SP-02', 'planned: step 3'])
    const after = writeTested(before, [sp01])
    expect(after).toBe(table(['SP-01', 'tested'], ['SP-02', 'planned: step 3']))
    expect(after).toBe(before.replace('planned: PR C', 'tested'))
  })

  it('never removes tested', () => {
    expect(writeTested(twoCases, [])).toBe(twoCases)
    expect(checkEdgeCases(writeTested(twoCases, []), [])).toEqual([
      { code: 'no-test', id: 'SP-01', where: 'docs/edge-cases.md' },
    ])
  })

  it('adds no row for an ID that is not in the file', () => {
    const files = [sp01, testFile('src/z.test.ts', '[ZZ-99] does something')]
    expect(writeTested(twoCases, files)).toBe(twoCases)
  })

  it('changes only the fifth cell of a row that has "|" inside backticks', () => {
    const row = (status: string) =>
      `| \`SP-01\` | \`a\\|b\` and c\\|d | given | \`x|y\` | ${status} | hand-made |`
    const before = [...header, row('planned: PR B'), ''].join('\n')
    expect(readCases(before)).toEqual([{ id: 'SP-01', status: 'planned: PR B' }])
    expect(writeTested(before, [sp01])).toBe([...header, row('tested'), ''].join('\n'))
  })
})

describe('findTestIds', () => {
  it('finds the IDs in the rows of an it.each table', () => {
    const file = {
      path: 'src/each.test.ts',
      text: "it.each([['[SP-01] a'], ['[SP-02] b']])('%s', () => {})",
    }
    expect(findTestIds([file])).toEqual([
      { id: 'SP-01', path: 'src/each.test.ts' },
      { id: 'SP-02', path: 'src/each.test.ts' },
    ])
  })

  it('finds an ID after each kind of quote mark', () => {
    const file = {
      path: 'src/q.test.ts',
      text: ["it('[SP-01] a')", 'it("[SP-02] b")', 'it(`[SP-03] c`)'].join('\n'),
    }
    expect(findTestIds([file]).map((found) => found.id)).toEqual(['SP-01', 'SP-02', 'SP-03'])
  })

  it('skips an ID that is in the middle of a title', () => {
    expect(findTestIds([testFile('src/m.test.ts', 'works like [SP-01] does')])).toEqual([])
  })
})

describe('tests that do not count', () => {
  const lines = (...text: string[]): TestFile => ({ path: 'src/s.test.ts', text: text.join('\n') })

  it.each([
    ["it.skip('[SP-01] a', () => {})"],
    ["test.skip('[SP-01] a', () => {})"],
    ["it.todo('[SP-01] a')"],
    ["test.todo('[SP-01] a')"],
    ["  it.skip(\n    '[SP-01] a',\n    () => {},\n  )"],
    ["// it('[SP-01] a', () => {})"],
    ["    //   ['[SP-01] a'],"],
  ])('findTestIds skips %s', (text) => {
    expect(findTestIds([lines(text)])).toEqual([])
  })

  it('findTestIds still finds a test next to a skipped test and a comment', () => {
    const file = lines(
      "it.skip('[SP-01] a', () => {})",
      "// it('[SP-02] b', () => {})",
      "it('[SP-03] c', () => {}) // see '[SP-04] d'",
      "test('[SP-05] e', () => {})",
    )
    expect(findTestIds([file]).map((found) => found.id)).toEqual(['SP-03', 'SP-04', 'SP-05'])
  })

  it('checkEdgeCases gives no-test for a tested case whose only test is skipped', () => {
    const file = lines("it.skip('[SP-01] hides an entity', () => {})")
    expect(checkEdgeCases(twoCases, [file])).toEqual([
      { code: 'no-test', id: 'SP-01', where: 'docs/edge-cases.md' },
    ])
  })

  it('writeTested does not set tested for a skipped test', () => {
    const before = table(['SP-01', 'planned: PR C'])
    expect(writeTested(before, [lines("it.todo('[SP-01] hides an entity')")])).toBe(before)
  })
})

describe('checkEdgeCases: bad rows and bad IDs', () => {
  it('gives bad-row for a case row with fewer than 5 cells', () => {
    const markdown = [...header, '| `SP-01` | a case | given | tested |', ''].join('\n')
    expect(readCases(markdown)).toEqual([])
    expect(checkEdgeCases(markdown, [])).toEqual([
      { code: 'bad-row', id: 'SP-01', where: 'docs/edge-cases.md' },
    ])
  })

  it('gives bad-row and not unknown-id when a test carries the ID of a short row', () => {
    const markdown = [...header, '| `SP-01` | a case | given | tested |', ''].join('\n')
    expect(checkEdgeCases(markdown, [sp01])).toEqual([
      { code: 'bad-row', id: 'SP-01', where: 'docs/edge-cases.md' },
    ])
  })

  it.each([['SP-001'], ['SP-1'], ['sp-01'], ['SP01'], ['SPX-01'], ['SP_01']])(
    'gives bad-id for the title ID [%s], which looks like a case ID but is not one',
    (id) => {
      const files = [sp01, testFile('src/bad.test.ts', `[${id}] does something`)]
      expect(checkEdgeCases(twoCases, files)).toEqual([
        { code: 'bad-id', id, where: 'src/bad.test.ts' },
      ])
    },
  )

  it('gives no bad-id for other text in square brackets, or for a skipped test', () => {
    const files = [
      sp01,
      testFile('src/ok.test.ts', '[0] first item', '[a] b', '[draft] parses', '[WIP] later'),
      { path: 'src/skip.test.ts', text: "it.skip('[SP-001] a', () => {})" },
    ]
    expect(checkEdgeCases(twoCases, files)).toEqual([])
  })
})

describe('readCases', () => {
  it('reads the ID and the status of every case row', () => {
    expect(readCases(twoCases)).toEqual([
      { id: 'SP-01', status: 'tested' },
      { id: 'SP-02', status: 'planned: step 3' },
    ])
  })

  it('skips a table row whose first cell is not a case ID', () => {
    const markdown = [
      '| Status | Meaning |',
      '|---|---|',
      '| `tested` | A test exists. | c | d | e |',
      '| SP-01 | no backticks | c | d | tested |',
      '| `SP-1` | too short | c | d | tested |',
    ].join('\n')
    expect(readCases(markdown)).toEqual([])
  })
})
