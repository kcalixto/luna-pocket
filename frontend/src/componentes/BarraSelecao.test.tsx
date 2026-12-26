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
    expect(saida).toHaveTextContent(/^1 selecionada R\$\s210,00$/)
    rerender(<BarraSelecao quantidade={3} total={39000} onSair={() => {}} />)
    expect(screen.getByRole('status')).toHaveTextContent(/^3 selecionadas R\$\s390,00$/)
  })

  it('o x sai da seleção', async () => {
    const onSair = vi.fn<() => void>()
    render(<BarraSelecao quantidade={2} total={34000} onSair={onSair} />)
    await userEvent.setup().click(screen.getByRole('button', { name: 'Sair da seleção' }))
    expect(onSair).toHaveBeenCalledTimes(1)
  })

  it('fechada (0): o <output> fica, vazio e escondido, para anunciar a primeira seleção', () => {
    const { rerender, container } = render(<BarraSelecao quantidade={0} total={0} onSair={() => {}} />)
    const saida = screen.getByRole('status')
    expect(saida).toBeEmptyDOMElement()
    expect(container.querySelector('.barra-selecao')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Sair da seleção' })).not.toBeInTheDocument()
    rerender(<BarraSelecao quantidade={1} total={21000} onSair={() => {}} />)
    expect(screen.getByRole('status')).toBe(saida) // o mesmo nó: a mudança é anunciada
    expect(container.querySelector('.barra-selecao')).not.toBeNull()
  })

  it('com ação possível (feature 25), o botão "Ações da seleção" abre as ações; o x continua só saindo', async () => {
    const user = userEvent.setup()
    const onAcoes = vi.fn<() => void>()
    const onSair = vi.fn<() => void>()
    render(<BarraSelecao quantidade={2} total={34000} onSair={onSair} onAcoes={onAcoes} />)
    const botao = screen.getByRole('button', { name: 'Ações da seleção' })
    expect(botao).toHaveAttribute('aria-haspopup', 'dialog')
    await user.click(botao)
    expect(onAcoes).toHaveBeenCalledTimes(1)
    expect(onSair).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Sair da seleção' }))
    expect(onAcoes).toHaveBeenCalledTimes(1)
    expect(onSair).toHaveBeenCalledTimes(1)
  })

  it('sem ação possível não há botão, e o <output> é o mesmo nó com e sem ele', () => {
    const { rerender } = render(<BarraSelecao quantidade={1} total={240000} onSair={() => {}} />)
    const saida = screen.getByRole('status')
    expect(screen.queryByRole('button', { name: 'Ações da seleção' })).not.toBeInTheDocument()
    rerender(<BarraSelecao quantidade={2} total={261000} onSair={() => {}} onAcoes={() => {}} />)
    expect(screen.getByRole('button', { name: 'Ações da seleção' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toBe(saida)
    expect(saida).toHaveTextContent(/^2 selecionadas R\$\s2\.610,00$/)
  })
})
