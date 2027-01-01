// Turns the data files in `data/` into snapshot files in `public/snapshots/`.
// Run it with `pnpm build:snapshots`.
//
// For every folder in `data/` it imports `index.ts`, reads the export `draft`, and:
// 1. parses it with the `DraftUniverse` schema,
// 2. runs `checkDraft`,
// 3. builds the snapshot,
// 4. parses the snapshot with the `Snapshot` schema,
// 5. writes `public/snapshots/<id>.json`.
// When a step finds a problem, it prints one line per problem and exits with code 1.
// Two folders that give the same universe id are a problem too.
// It writes no file at all when any universe has a problem.

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import type { ZodError } from 'zod'
import { buildSnapshot } from '../src/model/buildSnapshot'
import { checkDraft } from '../src/model/checkDraft'
import { DraftUniverse } from '../src/model/draft'
import { Snapshot } from '../src/model/snapshot'

export type BuildResult =
  | { ok: true; snapshot: Snapshot }
  /** One line of text per problem. */
  | { ok: false; problems: string[] }

function parseProblems(code: string, error: ZodError): string[] {
  return error.issues.map((issue) => `[${code}] ${issue.path.join('.')}: ${issue.message}`)
}

/**
 * Turns one draft into a snapshot. `input` is what a data file exports as `draft`.
 * It is pure. It does not throw for a bad draft: it returns the list of problems.
 * `build` is `buildSnapshot`. A test passes another function to check step 4.
 */
export function buildUniverse(
  input: unknown,
  now: Date,
  build: typeof buildSnapshot = buildSnapshot,
): BuildResult {
  if (input === undefined) {
    return { ok: false, problems: ['[no-draft] the folder has no index.ts with an export named "draft"'] }
  }
  const parsed = DraftUniverse.safeParse(input)
  if (!parsed.success) {
    return { ok: false, problems: parseProblems('does-not-parse', parsed.error) }
  }
  const problems = checkDraft(parsed.data)
  if (problems.length > 0) {
    return {
      ok: false,
      problems: problems.map((p) => `[${p.code}] ${p.recordId}: ${p.message}`),
    }
  }
  // A problem here is a bug in `buildSnapshot`, not in the data.
  const snapshot = Snapshot.safeParse(build(parsed.data, now))
  if (!snapshot.success) {
    return { ok: false, problems: parseProblems('bad-snapshot', snapshot.error) }
  }
  return { ok: true, snapshot: snapshot.data }
}

/**
 * One line per universe id that more than one data folder gives.
 * Two such folders would write the same snapshot file.
 */
export function sameIdProblems(built: { folder: string; id: string }[]): string[] {
  const foldersOf = new Map<string, string[]>()
  for (const { folder, id } of built) foldersOf.set(id, [...(foldersOf.get(id) ?? []), folder])
  return [...foldersOf]
    .filter(([, folders]) => folders.length > 1)
    .map(
      ([id, folders]) =>
        `[same-universe-id] the folders ${folders.join(', ')} all give the universe id "${id}"`,
    )
}

async function main(): Promise<void> {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
  const dataDir = path.join(root, 'data')
  const outDir = path.join(root, 'public', 'snapshots')
  const folders = fs
    .readdirSync(dataDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()

  const now = new Date()
  const built: { folder: string; snapshot: Snapshot }[] = []
  let failed = false
  for (const folder of folders) {
    const file = path.join(dataDir, folder, 'index.ts')
    // A folder with no `index.ts` gives the same problem as a file with no `draft`.
    const module: { draft?: unknown } = fs.existsSync(file)
      ? await import(pathToFileURL(file).href)
      : {}
    const result = buildUniverse(module.draft, now)
    if (result.ok) {
      built.push({ folder, snapshot: result.snapshot })
    } else {
      failed = true
      console.error(`${folder}: ${result.problems.length} problem(s)`)
      for (const line of result.problems) console.error(`  ${line}`)
    }
  }
  const sameIds = sameIdProblems(built.map(({ folder, snapshot }) => ({ folder, id: snapshot.id })))
  for (const line of sameIds) console.error(line)
  if (failed || sameIds.length > 0) {
    process.exitCode = 1
    return
  }

  fs.mkdirSync(outDir, { recursive: true })
  for (const { snapshot } of built) {
    fs.writeFileSync(path.join(outDir, `${snapshot.id}.json`), `${JSON.stringify(snapshot)}\n`)
    console.log(
      `${snapshot.id}: ${snapshot.entities.length} entities, ${snapshot.claims.length} claims, ${snapshot.events.length} events`,
    )
  }
}

// Run `main` only when this file is the script that was started, not when a test imports it.
if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main()
}
