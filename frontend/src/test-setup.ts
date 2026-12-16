import '@testing-library/jest-dom/vitest'
import { afterEach, vi } from 'vitest'
import { cleanup } from '@testing-library/react'

// restaurar no afterEach (e não no fim do teste) impede que um mock vaze
// para os testes seguintes quando um teste falha no meio
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})
