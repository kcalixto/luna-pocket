import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import BarraSelecao from './BarraSelecao'

afterEach(() => vi.restoreAllMocks())

describe('BarraSelecao (feature 22)', () => {
  it('no singular e no plural, com o total, num <output> que anuncia', () => {
    const { rerender } = render(<BarraSelecao quantidade={1} total={21000} onSair={() => {}} />)
    const saida = screen.getByRole('status')
    expect(saida.tagName).toBe('OUTPUT')
    expect(saida).toHaveTextContent(/^1 selecionada\s*R\$\s210,00$/)
    rerender(<BarraSelecao quantidade={3} total={39000} onSair={() => {}} />)
    expect(screen.getByRole('status')).toHaveTextContent(/^3 selecionadas\s*R\$\s390,00$/)
  })

  it('o x sai da seleção', async () => {
    const onSair = vi.fn<() => void>()
    render(<BarraSelecao quantidade={2} total={34000} onSair={onSair} />)
    await userEvent.setup().click(screen.getByRole('button', { name: 'Sair da seleção' }))
    expect(onSair).toHaveBeenCalledTimes(1)
  })
})
