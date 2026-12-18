import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

afterEach(() => {
  cleanup()
  localStorage.clear()
})
import '@testing-library/jest-dom/vitest'

// jsdom has no layout, so scrolling is a no-op in tests.
window.scrollTo = (() => {}) as typeof window.scrollTo
