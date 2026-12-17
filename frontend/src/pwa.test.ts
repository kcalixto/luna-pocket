import { afterEach, describe, expect, it, vi } from 'vitest'
import { registrarAtualizacoes, type RegisterSW } from './pwa'

afterEach(() => {
  vi.restoreAllMocks()
})

function visibilidade(estado: DocumentVisibilityState) {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(estado)
  document.dispatchEvent(new Event('visibilitychange'))
}

describe('registrarAtualizacoes', () => {
  it('registra o service worker na hora (sem esperar o load)', () => {
    const register = vi.fn<RegisterSW>()
    registrarAtualizacoes(register)
    expect(register).toHaveBeenCalledWith(expect.objectContaining({ immediate: true }))
  })

  it('procura versão nova quando o app volta para a tela', () => {
    const register = vi.fn<RegisterSW>()
    registrarAtualizacoes(register)
    const update = vi.fn<() => Promise<void>>().mockResolvedValue(undefined)
    register.mock.calls[0]![0].onRegisteredSW!('/sw.js', { update } as unknown as ServiceWorkerRegistration)

    visibilidade('hidden')
    expect(update).not.toHaveBeenCalled()
    visibilidade('visible')
    expect(update).toHaveBeenCalledTimes(1)
  })

  it('sem registro (navegador sem service worker), não faz nada', () => {
    const register = vi.fn<RegisterSW>()
    registrarAtualizacoes(register)
    expect(() => register.mock.calls[0]![0].onRegisteredSW!('/sw.js', undefined)).not.toThrow()
    visibilidade('visible')
  })
})
