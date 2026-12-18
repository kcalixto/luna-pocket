import { afterEach, describe, expect, it, vi } from 'vitest'
import { estaOffline, leituraDoCache, ouvirConexao, ouvirVolta } from './conexao'

const offlineNoNavegador = (offline: boolean) => vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(!offline)

describe('estado da conexão', () => {
  afterEach(() => leituraDoCache(false))

  it('começa online', () => {
    expect(estaOffline()).toBe(false)
  })

  it('uma leitura do cache deixa offline; uma da rede volta a online, avisando quem ouve', () => {
    const ouvinte = vi.fn<() => void>()
    const parar = ouvirConexao(ouvinte)
    leituraDoCache(true)
    expect(estaOffline()).toBe(true)
    expect(ouvinte).toHaveBeenCalledTimes(1)
    leituraDoCache(true)
    expect(ouvinte).toHaveBeenCalledTimes(1) // sem mudança, sem aviso
    leituraDoCache(false)
    expect(estaOffline()).toBe(false)
    expect(ouvinte).toHaveBeenCalledTimes(2)
    parar()
    leituraDoCache(true)
    expect(ouvinte).toHaveBeenCalledTimes(2)
  })

  it('o navegador offline também conta, e os eventos dele avisam', () => {
    const ouvinte = vi.fn<() => void>()
    const parar = ouvirConexao(ouvinte)
    offlineNoNavegador(true)
    window.dispatchEvent(new Event('offline'))
    expect(estaOffline()).toBe(true)
    expect(ouvinte).toHaveBeenCalled()
    offlineNoNavegador(false)
    window.dispatchEvent(new Event('online'))
    expect(estaOffline()).toBe(false)
    parar()
  })

  it('o evento online zera a leitura do cache: a faixa não fica presa numa tela que não relê', () => {
    leituraDoCache(true)
    window.dispatchEvent(new Event('online'))
    expect(estaOffline()).toBe(false)
  })

  it('ouvirVolta: avisa quando a conexão volta', () => {
    const voltou = vi.fn<() => void>()
    const parar = ouvirVolta(voltou)
    window.dispatchEvent(new Event('online'))
    expect(voltou).toHaveBeenCalledTimes(1)
    parar()
    window.dispatchEvent(new Event('online'))
    expect(voltou).toHaveBeenCalledTimes(1)
  })
})
