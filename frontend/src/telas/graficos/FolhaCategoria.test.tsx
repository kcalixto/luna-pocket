import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CATEGORIAS, DESPESAS, FARMACIA, PRESENTE, RECEITAS, saque, userA, userB } from '../gestao/fixtures-teste'
import FolhaCategoria from './FolhaCategoria'
import { type Lancamento, lancamentosDaCategoria } from './agrupar'

const DADOS = { despesas: DESPESAS, saques: [FARMACIA, PRESENTE], receitas: RECEITAS }
const usuario = (id: string) => [userA, userB].find((u) => u.id === id)
const categoria = (id: string) => CATEGORIAS.find((c) => c.id === id)

function montar(lancamentos: Lancamento[], categoriaId = 'contas') {
  const onAbrir = vi.fn<(l: Lancamento) => void>()
  const onAcao = vi.fn<(l: Lancamento) => void>()
  const onFechar = vi.fn<() => void>()
  render(
    <FolhaCategoria
      categoria={categoria(categoriaId)}
      subtitulo="Despesas · dezembro"
      lancamentos={lancamentos}
      eu={userA}
      usuario={usuario}
      onAbrir={onAbrir}
      onAcao={onAcao}
      onFechar={onFechar}
    />,
  )
  return { onAbrir, onAcao, onFechar, user: userEvent.setup() }
}

afterEach(() => vi.restoreAllMocks())

describe('FolhaCategoria (feature 21)', () => {
  it('título, subtítulo, "N lançamentos · R$ X" e as linhas por data', () => {
    montar(lancamentosDaCategoria(DADOS, { aba: 'despesas', filtro: {} }, 'contas'))
    const folha = screen.getByRole('dialog', { name: 'Contas da casa' })
    expect(within(folha).getByText('Despesas · dezembro')).toBeInTheDocument()
    expect(within(folha).getByTestId('total-categoria')).toHaveTextContent(/^4 lançamentos · R\$\s555,00$/)
    const nomes = within(folha)
      .getAllByRole('listitem')
      .map((li) => li.querySelector('.linha-despesa-nome')?.textContent)
    expect(nomes).toEqual(['Luz', 'Gás', 'Internet', 'Água'])
  })

  it('no singular: "1 lançamento"', () => {
    montar(lancamentosDaCategoria(DADOS, { aba: 'despesas', filtro: { pessoa: 'userB' } }, 'contas'))
    expect(screen.getByTestId('total-categoria')).toHaveTextContent(/^1 lançamento · R\$\s95,00$/)
  })

  it('tocar na linha abre o lançamento; a pílula faz a ação', async () => {
    const lancamentos = lancamentosDaCategoria(DADOS, { aba: 'despesas', filtro: {} }, 'contas')
    const { onAbrir, onAcao, user } = montar(lancamentos)
    await user.click(screen.getByRole('button', { name: /^Luz:/ }))
    expect(onAbrir).toHaveBeenCalledWith(lancamentos[0])
    await user.click(screen.getByRole('button', { name: 'Pagar Gás' }))
    expect(onAcao).toHaveBeenCalledWith(lancamentos[1])
  })

  it('saques: o da outra pessoa é só leitura; o meu tem Restituir', async () => {
    const meus = lancamentosDaCategoria(DADOS, { aba: 'saques', filtro: {} }, 'saude')
    const { onAcao, user } = montar(meus, 'saude')
    await user.click(screen.getByRole('button', { name: 'Restituir Farmácia' }))
    expect(onAcao).toHaveBeenCalledWith(meus[0])
  })

  it('saque da outra pessoa: a linha é só leitura, mas abre (o saque só leitura)', async () => {
    const dela = lancamentosDaCategoria(DADOS, { aba: 'saques', filtro: {} }, 'presentes')
    const { onAbrir, user } = montar(dela, 'presentes')
    expect(screen.getByText('Só leitura')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Presente da mãe:/ }))
    expect(onAbrir).toHaveBeenCalledWith(dela[0])
  })

  it('saque restituído: "Valor" com o valor inteiro, no lugar do "Falta" (feature 23)', () => {
    const cinema = saque('cinema', 'Cinema', '2026-12-04', 'lazer', 4000, 'userB', 4000)
    const lancamentos = lancamentosDaCategoria({ ...DADOS, saques: [cinema] }, { aba: 'saques', filtro: {} }, 'lazer')
    montar(lancamentos, 'lazer')
    expect(screen.getByRole('button', { name: 'Cinema: saque de UserB, só leitura, restituído, R$\u00a040,00' })).toBeInTheDocument()
    expect(screen.getByText('Valor')).toBeInTheDocument()
    expect(screen.queryByText('Falta')).not.toBeInTheDocument()
  })

  it('receitas: a linha de receita, que abre', async () => {
    const receitas = lancamentosDaCategoria(DADOS, { aba: 'receitas', filtro: {} }, 'salario')
    const { onAbrir, user } = montar(receitas, 'salario')
    expect(screen.getByTestId('total-categoria')).toHaveTextContent(/^3 lançamentos · R\$\s12\.500,00$/)
    await user.click(screen.getAllByRole('button', { name: /^Salário:/ })[2]!)
    expect(onAbrir).toHaveBeenCalledWith(receitas[2])
  })

  it('vazia: "Nada mais com esses filtros." sem o total; categoria que sumiu: "Sem categoria"', () => {
    montar([], 'nao-existe')
    const folha = screen.getByRole('dialog', { name: 'Sem categoria' })
    expect(within(folha).getByText('Nada mais com esses filtros.')).toBeInTheDocument()
    expect(within(folha).queryByTestId('total-categoria')).not.toBeInTheDocument()
  })

  it('Esc fecha', async () => {
    const { onFechar, user } = montar([])
    await user.keyboard('{Escape}')
    expect(onFechar).toHaveBeenCalled()
  })
})
