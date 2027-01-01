// Runs before every test file.
// It adds the DOM matchers, for example `toBeInTheDocument`.
// It also clears the rendered page after each test. Testing Library does this
// by itself only when Vitest globals are on, and here they are off.
import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

afterEach(() => {
  cleanup()
})
