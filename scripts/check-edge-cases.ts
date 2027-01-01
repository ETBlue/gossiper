// Keeps `docs/edge-cases.md` and the test titles in step.
//
// `pnpm check:cases`          checks and changes nothing. CI runs it.
// `pnpm check:cases --write`  first sets the status `tested` for every case ID that a test
//                             carries, then checks.
//
// It reads the test files `src/**/*.test.ts`, `src/**/*.test.tsx` and `data/**/*.test.ts`.
// It does not read `scripts/`, so the sample IDs in its own tests do not count.

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

export type CaseRow = { id: string; status: string }
export type TestFile = { path: string; text: string }
export type CaseProblem = {
  code: 'no-test' | 'not-marked' | 'unknown-id' | 'duplicate-id'
  id: string
  where: string
}

const CASES_FILE = 'docs/edge-cases.md'
/** The first cell of a case row: a case ID in backticks and nothing else. */
const ID_CELL = /^`([A-Z]{2}-\d{2})`$/
/** A quote mark, then a case ID in square brackets. */
const TEST_ID = /['"`]\[([A-Z]{2}-\d{2})\]/g
/** The status is the fifth cell. */
const STATUS_CELL = 4

/** A cell of a table row: where its text starts and ends in the line. */
type Cell = { start: number; end: number }

/**
 * Splits a table row into cells at `|`.
 * A `|` inside backticks, and a `|` written as `\|`, is not a cell border.
 * Returns an empty list for a line that is not a table row.
 */
function splitCells(line: string): Cell[] {
  if (!line.startsWith('|')) return []
  const cells: Cell[] = []
  let inBackticks = false
  let start = 1
  for (let i = 1; i < line.length; i++) {
    const char = line[i]
    if (char === '\\') {
      // Skip the next character. It is escaped.
      i++
    } else if (char === '`') {
      inBackticks = !inBackticks
    } else if (char === '|' && !inBackticks) {
      cells.push({ start, end: i })
      start = i + 1
    }
  }
  return cells
}

/** A case row of the file: its line number (from 0), its ID and where its status text is. */
type FoundRow = { line: number; id: string; status: string; statusStart: number; statusEnd: number }

function findRows(lines: string[]): FoundRow[] {
  const rows: FoundRow[] = []
  lines.forEach((text, line) => {
    const cells = splitCells(text)
    const first = cells[0]
    const statusCell = cells[STATUS_CELL]
    if (!first || !statusCell) return
    const id = ID_CELL.exec(text.slice(first.start, first.end).trim())?.[1]
    if (id === undefined) return
    // The status text without the spaces around it. The spaces stay when the status changes.
    const raw = text.slice(statusCell.start, statusCell.end)
    const statusStart = statusCell.start + (raw.length - raw.trimStart().length)
    const status = raw.trim()
    rows.push({ line, id, status, statusStart, statusEnd: statusStart + status.length })
  })
  return rows
}

/** Reads every table row whose first cell is a case ID in backticks, such as `SP-03`. The status is the fifth cell. */
export function readCases(markdown: string): CaseRow[] {
  return findRows(markdown.split('\n')).map(({ id, status }) => ({ id, status }))
}

/** Finds every string in a test file that starts with a case ID in square brackets. */
export function findTestIds(files: TestFile[]): { id: string; path: string }[] {
  const found: { id: string; path: string }[] = []
  for (const file of files) {
    for (const match of file.text.matchAll(TEST_ID)) {
      if (match[1] !== undefined) found.push({ id: match[1], path: file.path })
    }
  }
  return found
}

/**
 * Compares the cases of the file with the IDs that the tests carry.
 * It gives one problem per ID and code. No problem means the two are in step.
 */
export function checkEdgeCases(markdown: string, files: TestFile[]): CaseProblem[] {
  const cases = readCases(markdown)
  const problems: CaseProblem[] = []

  const statusOf = new Map<string, string>()
  const duplicates = new Set<string>()
  for (const row of cases) {
    if (statusOf.has(row.id)) duplicates.add(row.id)
    else statusOf.set(row.id, row.status)
  }
  for (const id of duplicates) problems.push({ code: 'duplicate-id', id, where: CASES_FILE })

  // The first test file that carries each ID.
  const firstPath = new Map<string, string>()
  for (const { id, path: filePath } of findTestIds(files)) {
    if (!firstPath.has(id)) firstPath.set(id, filePath)
  }
  for (const [id, where] of firstPath) {
    const status = statusOf.get(id)
    if (status === undefined) problems.push({ code: 'unknown-id', id, where })
    else if (status !== 'tested') problems.push({ code: 'not-marked', id, where })
  }
  for (const [id, status] of statusOf) {
    if (status === 'tested' && !firstPath.has(id)) {
      problems.push({ code: 'no-test', id, where: CASES_FILE })
    }
  }
  return problems
}

/** Returns the markdown with the status `tested` set for every ID that a test carries. Nothing else changes. */
export function writeTested(markdown: string, files: TestFile[]): string {
  const carried = new Set(findTestIds(files).map((found) => found.id))
  const lines = markdown.split('\n')
  for (const row of findRows(lines)) {
    const text = lines[row.line]
    if (text === undefined || !carried.has(row.id)) continue
    lines[row.line] = `${text.slice(0, row.statusStart)}tested${text.slice(row.statusEnd)}`
  }
  return lines.join('\n')
}

/** Every file under `dir` whose name ends with one of `endings`. Paths are relative to `root`. */
function findFiles(root: string, dir: string, endings: string[]): string[] {
  const full = path.join(root, dir)
  if (!fs.existsSync(full)) return []
  const found: string[] = []
  for (const entry of fs.readdirSync(full, { withFileTypes: true })) {
    const relative = path.posix.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (entry.name !== 'node_modules') found.push(...findFiles(root, relative, endings))
    } else if (endings.some((ending) => entry.name.endsWith(ending))) {
      found.push(relative)
    }
  }
  return found.sort()
}

function main(): void {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
  const casesPath = path.join(root, CASES_FILE)
  const files: TestFile[] = [
    ...findFiles(root, 'src', ['.test.ts', '.test.tsx']),
    ...findFiles(root, 'data', ['.test.ts']),
  ].map((filePath) => ({ path: filePath, text: fs.readFileSync(path.join(root, filePath), 'utf8') }))

  let markdown = fs.readFileSync(casesPath, 'utf8')
  if (process.argv.includes('--write')) {
    const written = writeTested(markdown, files)
    if (written !== markdown) fs.writeFileSync(casesPath, written)
    markdown = written
  }

  const problems = checkEdgeCases(markdown, files)
  for (const problem of problems) {
    console.error(`${problem.code}: ${problem.id} (${problem.where})`)
  }
  const cases = readCases(markdown)
  const tested = cases.filter((row) => row.status === 'tested').length
  console.log(`${cases.length} cases, ${tested} tested, ${problems.length} problems`)
  if (problems.length > 0) process.exitCode = 1
}

// Run `main` only when this file is the script that was started, not when a test imports it.
if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main()
}
