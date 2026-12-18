import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import Ladrilho from './Ladrilho'

describe('Ladrilho', () => {
  it('pinta o ícone na cor, com fundo e borda translúcidos dela', () => {
    const { container } = render(<Ladrilho cor="#C79BFF" icone="sofa" />)
    const el = container.firstElementChild as HTMLElement
    expect(el).toHaveAttribute('aria-hidden', 'true')
    expect(el.style.color).toBe('rgb(199, 155, 255)')
    expect(el.style.background).toContain('rgba(199, 155, 255, 0.12)')
    expect(el.style.borderColor).toBe('rgba(199, 155, 255, 0.2)')
    expect(el.querySelector('svg')).toHaveClass('lucide-sofa')
  })

  it('a borda pode vir de fora (o tracejado verde-água do saque)', () => {
    const { container } = render(<Ladrilho cor="#C79BFF" icone="sofa" borda="#5FD4C4" />)
    const el = container.firstElementChild as HTMLElement
    expect(el.style.borderColor).toBe('rgb(95, 212, 196)')
  })
})
