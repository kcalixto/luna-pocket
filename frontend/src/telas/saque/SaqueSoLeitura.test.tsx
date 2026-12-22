import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { CATEGORIAS, FARMACIA, PRESENTE, userA, userB } from '../historico/fixtures-teste'
import SaqueSoLeitura from './SaqueSoLeitura'

describe('SaqueSoLeitura (feature 18, resposta 22)', () => {
  it('o saque da outra pessoa: os dados, as restituições, a nota e nenhuma ação', async () => {
    const onFechar = vi.fn<() => void>()
    render(
      <SaqueSoLeitura
        saque={{ ...FARMACIA, description: 'Remédio da gripe' }}
        categoria={CATEGORIAS.find((c) => c.id === 'saude')}
        responsavel={userA}
        onFechar={onFechar}
      />,
    )
    const folha = screen.getByRole('dialog', { name: 'Farmácia' })
    expect(within(folha).getByTestId('saque-valor')).toHaveTextContent('R$ 200,00')
    const dados = within(folha).getByRole('list', { name: 'Dados do saque' })
    expect(dados).toHaveTextContent(/Restituído\s*R\$\s150,00/)
    expect(dados).toHaveTextContent(/Falta\s*R\$\s50,00/)
    expect(dados).toHaveTextContent(/Data\s*02\/12/)
    expect(dados).toHaveTextContent(/Categoria\s*Saúde/)
    expect(dados).toHaveTextContent(/Responsável\s*UserA/)
    expect(dados).toHaveTextContent(/Descrição\s*Remédio da gripe/)
    expect(within(folha).getByRole('list', { name: 'Restituições' })).toHaveTextContent(/R\$\s150,00\s*·\s*09\/12/)
    expect(folha).toHaveTextContent('Só quem fez o saque edita ou restitui.')
    // só o fechar: nada de editar, restituir ou excluir
    expect(
      within(folha)
        .getAllByRole('button')
        .map((b) => b.getAttribute('aria-label') ?? b.textContent),
    ).toEqual(['Fechar'])
    await userEvent.setup().click(within(folha).getByRole('button', { name: 'Fechar' }))
    expect(onFechar).toHaveBeenCalled()
  })

  it('sem descrição nem restituição: as linhas somem', () => {
    render(<SaqueSoLeitura saque={PRESENTE} categoria={undefined} responsavel={userB} onFechar={() => {}} />)
    expect(screen.queryByText('Descrição')).not.toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Restituições' })).not.toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Dados do saque' })).toHaveTextContent(/Falta\s*R\$\s300,00/)
  })
})

describe('SaqueSoLeitura: sem devolução (feature 20)', () => {
  it('"Sem devolução" no lugar de Restituído e Falta, sem restituições', () => {
    render(
      <SaqueSoLeitura
        saque={{ ...PRESENTE, repaid: 0, remaining: 0, repayments: [], from_leftovers: true }}
        categoria={CATEGORIAS.find((c) => c.id === 'presentes')}
        responsavel={userB}
        onFechar={() => {}}
      />,
    )
    const dados = screen.getByRole('list', { name: 'Dados do saque' })
    expect(dados).toHaveTextContent(/Devolução\s*Sem devolução/)
    expect(dados).not.toHaveTextContent('Restituído')
    expect(dados).not.toHaveTextContent('Falta')
    expect(screen.queryByRole('list', { name: 'Restituições' })).not.toBeInTheDocument()
  })
})
