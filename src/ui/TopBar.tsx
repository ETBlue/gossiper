import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { KIND_ORDER } from '../graph/buildElements'
import { COLORS, ENDED_GREY } from '../graph/style'
import { Certainty, GroupKind, type ClaimKind, type RelationshipType, type Step, type Text } from '../model/draft'
import type { Settings } from '../state/settings'
import type { UpdateSettings } from '../state/useSettings'
import type { GroupBy } from '../view/computeLayout'
import type { Depth } from '../view/computeLevels'
import { searchVisible, type SearchResult } from '../view/searchVisible'
import type { Visible } from '../view/selectVisible'
import { strings } from './strings'

type Props = {
  universeName: Text
  /** What the reader may see. The search and the group-by list read only this. */
  visible: Visible
  settings: Settings
  update: UpdateSettings
  /** The steps of the version, in order. */
  steps: Step[]
  limit: number | 'all'
  onLimit: (limit: number | 'all') => void
}

const DEPTHS: Depth[] = [1, 2, 3, 'all']
/** The kinds that can be a line, or a part of a line. A fact has no second end. */
const LINE_KINDS: ClaimKind[] = KIND_ORDER.filter((kind) => kind !== 'fact')
/** The order of the relationship types in the legend: the order of the main claim sort. */
const RELATIONSHIP_TYPES: RelationshipType[] = [
  'family', 'romance', 'employment', 'loyalty', 'mentor', 'friendship', 'rivalry', 'other',
]
const MAX_RESULTS = 12

/** A button that opens a small sheet under it. Escape and a click outside close it. */
function Popover({ label, title, children }: { label: string; title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const holder = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const id = useId()

  useEffect(() => {
    if (!open) return undefined
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      button.current?.focus()
    }
    const onPointer = (event: PointerEvent) => {
      if (event.target instanceof Node && !holder.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointer)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointer)
    }
  }, [open])

  return (
    <div className="popover" ref={holder}>
      <button
        ref={button}
        type="button"
        className="bar-button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        {label}
      </button>
      {open && (
        <section id={id} className="popover-sheet" aria-label={title}>
          {children}
        </section>
      )}
    </div>
  )
}

/** A row of choices where one is chosen. Real radio inputs, so the arrow keys work. */
function Segments<T extends string | number>(props: {
  label: string
  value: T
  choices: { value: T; label: string }[]
  onChoose: (value: T) => void
}) {
  const name = useId()
  return (
    <div className="segments" role="radiogroup" aria-label={props.label}>
      <span className="bar-label" aria-hidden="true">{props.label}</span>
      {props.choices.map((choice) => (
        <label key={choice.value} className="segment">
          <input
            type="radio"
            name={name}
            checked={choice.value === props.value}
            onChange={() => props.onChoose(choice.value)}
          />
          <span>{choice.label}</span>
        </label>
      ))}
    </div>
  )
}

/** Adds or removes one value, and keeps the order of `order`. */
function toggled<T>(list: T[], value: T, order: readonly T[]): T[] {
  const next = list.includes(value) ? list.filter((each) => each !== value) : [...list, value]
  return order.filter((each) => next.includes(each))
}

function Search({ visible, update }: Pick<Props, 'visible' | 'update'>) {
  const [typed, setTyped] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const listId = useId()
  const results = useMemo(() => searchVisible(visible, typed).slice(0, MAX_RESULTS), [visible, typed])
  const showList = open && typed.trim() !== ''

  const choose = (result: SearchResult) => {
    update({ selected: result.key })
    setOpen(false)
    setActive(-1)
  }
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      setOpen(false)
      return
    }
    if (!showList || results.length === 0) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      setActive((active + step + results.length + (active === -1 && step === -1 ? 1 : 0)) % results.length)
    } else if (event.key === 'Enter') {
      const result = results[active === -1 ? 0 : active]
      if (result) choose(result)
    }
  }

  return (
    <div className="search">
      <input
        type="search"
        className="search-box"
        role="combobox"
        aria-label={strings.search}
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined}
        placeholder={strings.searchPlaceholder}
        value={typed}
        onChange={(event) => {
          setTyped(event.target.value)
          setOpen(true)
          setActive(-1)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
      />
      {showList && (
        <div className="search-sheet">
          <ul id={listId} className="search-list" role="listbox" aria-label={strings.searchResults}>
            {results.map((result, index) => (
              <li
                key={result.key}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === active}
                data-key={result.key}
                className="search-result"
                // The box loses the focus on a press. `preventDefault` keeps the list open until the click.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(result)}
              >
                <span className="search-name">{result.node.name['zh-TW']}</span>
                {result.matched !== undefined && <span className="search-matched">{result.matched}</span>}
                <span className="search-type">{result.node.type === 'entity' ? strings.entity : strings.group}</span>
              </li>
            ))}
          </ul>
          {results.length === 0 && <p className="search-nothing" role="status">{strings.searchNothing}</p>}
        </div>
      )}
    </div>
  )
}

function Legend() {
  return (
    <div className="legend">
      <h3>{strings.legendColors}</h3>
      <ul className="legend-list">
        {LINE_KINDS.map((kind) =>
          kind === 'relationship' ? (
            <li key={kind} data-legend-kind={kind}>
              <span className="legend-name">{strings.claimKinds[kind]}</span>
              <ul className="legend-list legend-types">
                {RELATIONSHIP_TYPES.map((type) => (
                  <li key={type} data-legend-type={type}>
                    <span className="swatch" style={{ background: COLORS[`rel-${type}`] }} aria-hidden="true" />
                    <span className="legend-name">{strings.relationshipTypes[type]}</span>
                  </li>
                ))}
              </ul>
            </li>
          ) : (
            <li key={kind} data-legend-kind={kind}>
              <span className="swatch" style={{ background: COLORS[`kind-${kind}`] }} aria-hidden="true" />
              <span className="legend-name">{strings.claimKinds[kind]}</span>
            </li>
          ),
        )}
      </ul>
      <h3>{strings.legendStyles}</h3>
      <ul className="legend-list">
        <li>
          <span className="swatch" style={{ background: ENDED_GREY }} aria-hidden="true" />
          <span className="legend-name">{strings.legendEnded}</span>
        </li>
        <li>
          <span className="swatch swatch-dashed" aria-hidden="true" />
          <span className="legend-name">{strings.legendPrivate}</span>
        </li>
        <li>
          <span className="swatch swatch-arrow" aria-hidden="true" />
          <span className="legend-name">{strings.legendArrow}</span>
        </li>
        <li>
          <span className="legend-name">{strings.legendTwoWay}</span>
        </li>
      </ul>
    </div>
  )
}

/**
 * The top bar (design 4.1): the name of the universe, the search, the reader's limit,
 * and the controls of the map. Every control writes through `update`, so it ends in the
 * address. The reader's limit is the one exception: it goes to `onLimit`, and never to
 * the address.
 */
export function TopBar({ universeName, visible, settings, update, steps, limit, onLimit }: Props) {
  const limitId = useId()
  const groupById = useId()
  const hintId = useId()

  // Only the kinds of groups the reader may see. The kind that the address names is
  // kept in the list, so the list always shows the chosen value.
  const groupKinds = GroupKind.options.filter(
    (kind) => kind === settings.groupBy || visible.nodes.some((node) => node.type === 'group' && node.kind === kind),
  )
  const filterCount = settings.kinds.length + settings.certainties.length

  return (
    <header className="bar">
      <h1 className="bar-title">
        {universeName['zh-TW']}
        {universeName.ja !== undefined && universeName.ja !== universeName['zh-TW'] && (
          <span className="bar-title-ja" lang="ja">{universeName.ja}</span>
        )}
      </h1>

      <Search visible={visible} update={update} />

      <div className="bar-controls" role="group" aria-label={strings.controls}>
        <Segments
          label={strings.depth}
          value={settings.depth}
          choices={DEPTHS.map((depth) => ({ value: depth, label: depth === 'all' ? strings.all : String(depth) }))}
          onChoose={(depth) => update({ depth })}
        />
        <Segments
          label={strings.lineMode}
          value={settings.lineMode}
          choices={[
            { value: 'single', label: strings.lineModeSingle },
            { value: 'multiple', label: strings.lineModeMultiple },
          ]}
          onChoose={(lineMode) => update({ lineMode })}
        />
        <div className="group-by">
          <label className="bar-label" htmlFor={groupById}>{strings.groupBy}</label>
          <select
            id={groupById}
            className="bar-select"
            value={settings.groupBy}
            aria-describedby={hintId}
            onChange={(event) => update({ groupBy: event.target.value as GroupBy })}
          >
            <option value="none">{strings.groupByNone}</option>
            {groupKinds.map((kind) => (
              <option key={kind} value={kind}>{strings.groupKinds[kind]}</option>
            ))}
          </select>
          <span id={hintId} className="bar-hint">
            {settings.groupBy === 'none' ? strings.groupByNoneHint : strings.groupByKindHint}
          </span>
        </div>
        <Popover label={filterCount > 0 ? strings.filtersActive(filterCount) : strings.filters} title={strings.filters}>
          <fieldset className="checks">
            <legend>{strings.filterKinds}</legend>
            {LINE_KINDS.map((kind) => (
              <label key={kind} className="check">
                <input
                  type="checkbox"
                  checked={settings.kinds.includes(kind)}
                  onChange={() => update({ kinds: toggled(settings.kinds, kind, KIND_ORDER) })}
                />
                <span>{strings.claimKinds[kind]}</span>
              </label>
            ))}
          </fieldset>
          <fieldset className="checks">
            <legend>{strings.filterCertainties}</legend>
            {Certainty.options.map((certainty) => (
              <label key={certainty} className="check">
                <input
                  type="checkbox"
                  checked={settings.certainties.includes(certainty)}
                  onChange={() => update({ certainties: toggled(settings.certainties, certainty, Certainty.options) })}
                />
                <span>{strings.certainties[certainty]}</span>
              </label>
            ))}
          </fieldset>
          <p className="popover-note">{strings.filterHint}</p>
          {filterCount > 0 && (
            <button type="button" className="text-button" onClick={() => update({ kinds: [], certainties: [] })}>
              {strings.filterClear}
            </button>
          )}
        </Popover>
        <Popover label={strings.legend} title={strings.legend}>
          <Legend />
        </Popover>
      </div>

      {/* The reader's limit, drawn as a bookmark that hangs from the top of the page. */}
      <div className="bookmark">
        <label className="bookmark-label" htmlFor={limitId}>{strings.readUpTo}</label>
        <select
          id={limitId}
          className="bookmark-select"
          value={limit === 'all' ? 'all' : (steps[limit]?.id ?? 'all')}
          onChange={(event) => {
            const index = steps.findIndex((step) => step.id === event.target.value)
            onLimit(index === -1 ? 'all' : index)
          }}
        >
          {steps.map((step) => (
            <option key={step.id} value={step.id}>{step.label['zh-TW']}</option>
          ))}
          <option value="all">{strings.everythingShort}</option>
        </select>
      </div>
    </header>
  )
}
