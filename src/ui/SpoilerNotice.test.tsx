import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { SpoilerNotice } from './SpoilerNotice'
import { strings } from './strings'
import { novel, snapshot } from './testUniverse'

it('[SP-11] the notice lists the 4 steps of the version in order, and then "everything"', () => {
  render(<SpoilerNotice universeName={snapshot.name} steps={novel.steps} onChoose={() => {}} />)
  expect(screen.getByRole('heading', { name: strings.spoilerTitle })).toBeInTheDocument()
  expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual([
    '第一部 1', '第一部 2', '第二部 1', '第二部 2', strings.everything,
  ])
})

it('[SP-11] choosing a step gives its index, and choosing "everything" gives `all`', () => {
  const choose = vi.fn()
  render(<SpoilerNotice universeName={snapshot.name} steps={novel.steps} onChoose={choose} />)
  fireEvent.click(screen.getByRole('button', { name: '第一部 2' }))
  expect(choose).toHaveBeenLastCalledWith(1)
  fireEvent.click(screen.getByRole('button', { name: strings.everything }))
  expect(choose).toHaveBeenLastCalledWith('all')
})
