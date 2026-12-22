import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useSegurar } from './segurar'

function Linha({ onSegurar, onClick }: { onSegurar: () => void; onClick: () => void }) {
  const gestos = useSegurar(onSegurar)
  return (
    <div data-testid="linha" {...gestos}>
      <button type="button" onClick={onClick}>
        Luz
      </button>
    </div>
  )
}

function montar() {
  const onSegurar = vi.fn<() => void>()
  const onClick = vi.fn<() => void>()
  render(<Linha onSegurar={onSegurar} onClick={onClick} />)
  return { onSegurar, onClick, botao: screen.getByRole('button', { name: 'Luz' }) }
}

const apertar = (el: HTMLElement, x = 10, y = 10) => fireEvent.pointerDown(el, { button: 0, clientX: x, clientY: y, pointerId: 1 })
const passar = (ms: number) => act(() => vi.advanceTimersByTime(ms))

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('useSegurar (feature 22)', () => {
  it('500 ms parado dispara, e o clique ao soltar é engolido', () => {
    const { onSegurar, onClick, botao } = montar()
    apertar(botao)
    passar(499)
    expect(onSegurar).not.toHaveBeenCalled()
    passar(1)
    expect(onSegurar).toHaveBeenCalledTimes(1)
    fireEvent.pointerUp(botao, { pointerId: 1 })
    fireEvent.click(botao)
    expect(onClick).not.toHaveBeenCalled()
    // o toque seguinte é normal
    apertar(botao)
    fireEvent.pointerUp(botao, { pointerId: 1 })
    fireEvent.click(botao)
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('soltar antes não dispara: é um toque normal', () => {
    const { onSegurar, onClick, botao } = montar()
    apertar(botao)
    passar(300)
    fireEvent.pointerUp(botao, { pointerId: 1 })
    passar(500)
    fireEvent.click(botao)
    expect(onSegurar).not.toHaveBeenCalled()
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('mexer mais de 10 px (rolar a lista) cancela; menos não', () => {
    const { onSegurar, botao } = montar()
    apertar(botao, 10, 10)
    fireEvent.pointerMove(botao, { clientX: 15, clientY: 17, pointerId: 1 })
    passar(500)
    expect(onSegurar).toHaveBeenCalledTimes(1)
    fireEvent.pointerUp(botao, { pointerId: 1 })
    apertar(botao, 10, 10)
    fireEvent.pointerMove(botao, { clientX: 10, clientY: 22, pointerId: 1 })
    passar(500)
    expect(onSegurar).toHaveBeenCalledTimes(1)
  })

  it('o pointercancel (o navegador assumiu a rolagem) cancela', () => {
    const { onSegurar, botao } = montar()
    apertar(botao)
    fireEvent.pointerCancel(botao, { pointerId: 1 })
    passar(600)
    expect(onSegurar).not.toHaveBeenCalled()
  })

  it('botão que não é o principal não arma', () => {
    const { onSegurar, botao } = montar()
    fireEvent.pointerDown(botao, { button: 2, clientX: 0, clientY: 0, pointerId: 1 })
    passar(600)
    expect(onSegurar).not.toHaveBeenCalled()
  })

  it('o menu de contexto dispara, sem o menu do navegador', () => {
    const { onSegurar, onClick, botao } = montar()
    const evento = fireEvent.contextMenu(botao)
    expect(evento).toBe(false) // preventDefault
    expect(onSegurar).toHaveBeenCalledTimes(1)
    // pelo teclado (sem dedo apertado), o clique seguinte não é engolido
    fireEvent.click(botao)
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('toque longo no Android: o menu de contexto chega antes dos 500 ms e dispara uma vez só, e o clique ao soltar é engolido', () => {
    const { onSegurar, onClick, botao } = montar()
    apertar(botao)
    passar(400)
    fireEvent.contextMenu(botao)
    passar(200)
    expect(onSegurar).toHaveBeenCalledTimes(1)
    fireEvent.pointerUp(botao, { pointerId: 1 })
    fireEvent.click(botao)
    expect(onClick).not.toHaveBeenCalled()
  })

  it('o menu de contexto depois de disparar pelo tempo não dispara de novo', () => {
    const { onSegurar, botao } = montar()
    apertar(botao)
    passar(500)
    fireEvent.contextMenu(botao)
    expect(onSegurar).toHaveBeenCalledTimes(1)
  })

  it('depois de um toque longo e de soltar, a tecla de menu dispara de novo', () => {
    const { onSegurar, botao } = montar()
    apertar(botao)
    passar(500)
    fireEvent.pointerUp(botao, { pointerId: 1 })
    fireEvent.contextMenu(botao)
    expect(onSegurar).toHaveBeenCalledTimes(2)
  })

  it('pelo teclado, a tecla de menu dispara toda vez na mesma linha (sem ponteiro no meio)', () => {
    const { onSegurar, botao } = montar()
    fireEvent.contextMenu(botao)
    fireEvent.contextMenu(botao)
    expect(onSegurar).toHaveBeenCalledTimes(2)
  })

  it('botão direito: dispara, mas o próximo clique (pelo teclado) não é engolido', () => {
    const { onSegurar, onClick, botao } = montar()
    fireEvent.pointerDown(botao, { button: 2, clientX: 0, clientY: 0, pointerId: 1 })
    fireEvent.contextMenu(botao)
    fireEvent.pointerUp(botao, { pointerId: 1 })
    expect(onSegurar).toHaveBeenCalledTimes(1)
    fireEvent.click(botao)
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('o clique engolido que nunca chega não engole um clique de muito depois', () => {
    const { onClick, botao } = montar()
    apertar(botao)
    passar(500)
    fireEvent.pointerUp(botao, { pointerId: 1 })
    passar(1000)
    fireEvent.click(botao)
    expect(onClick).toHaveBeenCalledTimes(1)
  })
})
