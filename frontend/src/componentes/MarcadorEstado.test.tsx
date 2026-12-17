import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import MarcadorEstado, { type EstadoMarcador } from './MarcadorEstado'

const casos: Array<[EstadoMarcador, string]> = [
  ['pending', 'Pendente'],
  ['reserved', 'Separada'],
  ['paid', 'Paga'],
  ['withdrawal', 'Saque a restituir'],
]

describe('MarcadorEstado', () => {
  it.each(casos)('%s tem texto acessível "%s"', (estado, texto) => {
    render(<MarcadorEstado estado={estado} />)
    expect(screen.getByRole('img', { name: texto })).toBeInTheDocument()
  })

  it('cada estado tem uma forma própria (não só a cor)', () => {
    const formas = casos.map(([estado]) => {
      const { container, unmount } = render(<MarcadorEstado estado={estado} />)
      const svg = container.querySelector('svg')!.cloneNode(true) as SVGElement
      svg.querySelectorAll('*').forEach((el) => {
        el.removeAttribute('stroke')
        el.removeAttribute('fill')
      })
      unmount()
      return svg.innerHTML
    })
    expect(new Set(formas).size).toBe(casos.length)
  })

  it('atrasada: mesma forma, em laranja, e o texto diz', () => {
    const { container } = render(<MarcadorEstado estado="reserved" atrasada />)
    expect(screen.getByRole('img', { name: 'Separada, atrasada' })).toBeInTheDocument()
    const cores = [...container.querySelectorAll('svg *')].flatMap((el) => [el.getAttribute('stroke'), el.getAttribute('fill')])
    expect(cores).toContain('#FF9F5A')
    expect(cores).not.toContain('#7FB2FF')
  })
})
