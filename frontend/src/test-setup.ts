import '@testing-library/jest-dom/vitest'
import { afterEach, beforeEach, vi } from 'vitest'
import { cleanup } from '@testing-library/react'

// restaurar no afterEach (e não no fim do teste) impede que um mock vaze
// para os testes seguintes quando um teste falha no meio
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

// o history.back() do jsdom dispara o popstate numa tarefa depois, que pode
// cair no teste seguinte; aqui ele dispara na hora (a Folha usa o voltar)
beforeEach(() => {
  vi.spyOn(history, 'back').mockImplementation(() => {
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
})
