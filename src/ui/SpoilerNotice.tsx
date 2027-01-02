import type { Step, Text } from '../model/draft'
import { strings } from './strings'

type Props = {
  universeName: Text
  /** The steps of the version, in order. */
  steps: Step[]
  /** The index of the chosen step, or `'all'`. */
  onChoose: (limit: number | 'all') => void
}

/**
 * The first thing a new reader sees (design 4.6). It asks how far the reader has read.
 * Nothing of the story is on the page with it: only the name of the universe and the
 * names of the steps.
 */
export function SpoilerNotice({ universeName, steps, onChoose }: Props) {
  return (
    <main className="spoiler">
      <div className="spoiler-sheet">
        <p className="spoiler-universe">{universeName['zh-TW']}</p>
        <h1 className="spoiler-title">{strings.spoilerTitle}</h1>
        <p className="spoiler-body">{strings.spoilerBody}</p>
        <h2 className="spoiler-choose" id="spoiler-choose">{strings.spoilerChoose}</h2>
        <ol className="spoiler-steps" aria-labelledby="spoiler-choose">
          {steps.map((step, index) => (
            <li key={step.id}>
              <button type="button" className="spoiler-step" onClick={() => onChoose(index)}>
                {step.label['zh-TW']}
              </button>
            </li>
          ))}
        </ol>
        <div className="spoiler-all">
          <button type="button" className="spoiler-step" aria-describedby="spoiler-warning" onClick={() => onChoose('all')}>
            {strings.everything}
          </button>
          <p id="spoiler-warning" className="spoiler-warning">{strings.everythingWarning}</p>
        </div>
      </div>
    </main>
  )
}
