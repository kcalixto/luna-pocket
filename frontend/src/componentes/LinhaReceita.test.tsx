import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { CATEGORIAS, RECEITAS, userB } from '../telas/gestao/fixtures-teste'
import LinhaReceita from './LinhaReceita'

describe('LinhaReceita', () => {
  it('nome, meta, o valor com + e o selo de quem recebe; tocar abre', async () => {
    const onAbrir = vi.fn<() => void>()
    render(<LinhaReceita receita={RECEITAS[2]!} categoria={CATEGORIAS.find((c) => c.id === 'salario')} pessoa={userB} onAbrir={onAbrir} />)
    expect(screen.getByText('Receita · Única')).toBeInTheDocument()
    expect(screen.getByText(/^\+R\$\s800,00$/)).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Receita de UserB' })).toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Salário: Receita · Única, +R$\u00a0800,00' }))
    expect(onAbrir).toHaveBeenCalledTimes(1)
  })

  it('parcela: "Receita · Parcela 2/5"', () => {
    const parcela = { ...RECEITAS[0]!, frequency: 'installment' as const, installment: { n: 2, of: 5 } }
    render(<LinhaReceita receita={parcela} onAbrir={() => {}} />)
    expect(screen.getByText('Receita · Parcela 2/5')).toBeInTheDocument()
  })
})
