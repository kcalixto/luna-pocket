import { MemoryRouter } from 'react-router'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { DespesaConta } from '../../api/despesas'
import type { Receita } from '../../api/receitas'
import { json, mockApi } from '../../test-api'
import ResumoMes from './ResumoMes'

const userA = { id: 'userA', name: 'UserA', color: '#8E7CFF' }
const userB = { id: 'userB', name: 'UserB', color: '#F28DB2' }

const CATEGORIAS = [
  { id: 'salario', name: 'Salário', color: '#5BD6A0', icon: 'briefcase', count: 2 },
  { id: 'freela', name: 'Freela', color: '#7C9CFF', icon: 'laptop', count: 1 },
]

function despesa(id: string, efetiva: string, valor: number, status: DespesaConta['status'] = 'pending'): DespesaConta {
  return {
    id,
    name: id,
    description: '',
    date: '2026-12-10',
    frequency: 'single',
    category_id: 'contas',
    amount: valor,
    responsible_user_id: efetiva,
    status,
    overdue: false,
    effective_user_id: efetiva,
    effective_amount: valor,
  }
}

// GET /api/month?month=2026-12 sobre o seed: as despesas pela pessoa efetiva
// (UserA: 965,90 abertas + 2.400,00 pagas = 3.365,90) e as três receitas
const DESPESAS: DespesaConta[] = [
  despesa('Luz', 'userA', 21000),
  despesa('Gás', 'userA', 13000, 'reserved'),
  despesa('Sofá', 'userA', 45000),
  despesa('Streaming', 'userA', 5590),
  despesa('Internet', 'userA', 12000, 'reserved'),
  despesa('Aluguel', 'userA', 200000, 'paid'),
  despesa('Condomínio', 'userA', 40000, 'paid'),
  despesa('Água', 'userB', 9000),
  despesa('Mercado', 'userB', 90000),
]

const SALARIO_A: Receita = {
  id: 'sal-A@2026-12-05',
  name: 'Salário',
  description: '',
  date: '2026-12-05',
  frequency: 'fixed',
  category_id: 'salario',
  amount: 650000,
  responsible_user_id: 'userA',
}
const RECEITAS: Receita[] = [
  SALARIO_A,
  { ...SALARIO_A, id: 'sal-B@2026-12-05', amount: 520000, responsible_user_id: 'userB' },
  { ...SALARIO_A, id: 'rec-2', name: 'Freela', frequency: 'single', category_id: 'freela', amount: 80000, responsible_user_id: 'userB', date: '2026-12-12' },
]

const mes =
  (despesas = DESPESAS, receitas = RECEITAS) =>
  () =>
    json(200, { month: '2026-12', expenses: despesas, incomes: receitas })
const leituras = (fetchMock: ReturnType<typeof mockApi>) => fetchMock.mock.calls.filter(([u]) => String(u) === '/api/month?month=2026-12').length

type Rotas = Parameters<typeof mockApi>[0]

function montar(rotas: Rotas = {}, props: Partial<Parameters<typeof ResumoMes>[0]> = {}) {
  const fetchMock = mockApi({ 'GET /api/month?month=2026-12': mes(), 'GET /api/categories': () => json(200, CATEGORIAS), ...rotas })
  const r = render(<ResumoMes mes="2026-12" eu={userA} users={[userA, userB]} today="2026-12-16" versao={0} {...props} />, { wrapper: MemoryRouter })
  return { ...r, fetchMock, user: userEvent.setup() }
}

const card = () => screen.getByRole('region', { name: 'Resumo do mês' })
const folha = () => screen.getByRole('dialog', { name: 'A receber' })

async function abrirFolha(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await within(await screen.findByRole('region', { name: 'Resumo do mês' })).findByRole('button', { name: /A receber/ }))
  return folha()
}

describe('ResumoMes', () => {
  it('Main.png: A pagar R$ 3.365,90 · A receber R$ 6.500,00 · Sobra R$ 3.134,10 (07-aceite, UserA)', async () => {
    montar()
    expect(await within(await screen.findByRole('region', { name: 'Resumo do mês' })).findByTestId('a-pagar')).toHaveTextContent('R$ 3.365,90')
    expect(within(card()).getByTestId('a-receber')).toHaveTextContent('R$ 6.500,00')
    const sobra = within(card()).getByTestId('sobra')
    expect(sobra).toHaveTextContent('R$ 3.134,10')
    expect(sobra).toHaveClass('positiva')
    expect(within(card()).getByText('a receber − a pagar')).toBeInTheDocument()
  })

  it('Main.png: "As contas usam 51,8% da renda", com a barra na cor de UserA', async () => {
    montar()
    const renda = await within(await screen.findByRole('region', { name: 'Resumo do mês' })).findByTestId('renda')
    expect(renda).toHaveTextContent('As contas usam')
    expect(renda).toHaveTextContent('51,8% da renda')
    const barra = within(renda).getByRole('progressbar', { name: 'As contas usam 51,8% da renda' })
    expect(barra).toHaveAttribute('value', '336590')
    expect(barra).toHaveAttribute('max', '650000')
    expect(barra.style.getPropertyValue('--cor-pessoa')).toBe('#8E7CFF')
  })

  it('sem receita, o % é "—" e a barra fica vazia', async () => {
    montar({ 'GET /api/month?month=2026-12': mes(DESPESAS, []) })
    const renda = await within(await screen.findByRole('region', { name: 'Resumo do mês' })).findByTestId('renda')
    expect(renda).toHaveTextContent('— da renda')
    expect(within(renda).getByRole('progressbar')).toHaveAttribute('value', '0')
  })

  it('entrega o resumo para o rodapé da lista', async () => {
    const recebido: unknown[] = []
    montar({}, { onResumo: (r) => recebido.push(r) })
    await waitFor(() => expect(recebido.at(-1)).toMatchObject({ aPagar: 336590, separado: 25000, esperando: 71590, pago: 240000 }))
  })

  it('na home de UserB: os números dela, a barra na cor dela e a folha A receber dela', async () => {
    const { user } = montar({}, { pessoa: userB })
    const c = await screen.findByRole('region', { name: 'Resumo do mês' })
    expect(await within(c).findByTestId('a-pagar')).toHaveTextContent('R$ 990,00')
    expect(within(c).getByTestId('a-receber')).toHaveTextContent('R$ 6.000,00')
    expect(within(c).getByRole('progressbar').style.getPropertyValue('--cor-pessoa')).toBe('#F28DB2')
    const f = await abrirFolha(user)
    expect(f).toHaveTextContent('Dezembro 2026 · UserB')
    await user.click(within(f).getByRole('button', { name: 'Nova receita' }))
    const form = screen.getByRole('dialog', { name: 'Nova receita' })
    // a receita nova começa com a pessoa da home
    expect(within(form).getByRole('radio', { name: 'UserB' })).toBeChecked()
    expect(within(form).getByRole('radio', { name: 'UserA' })).not.toBeChecked()
  })

  it('sobra negativa: vermelha, com "−"', async () => {
    montar({ 'GET /api/month?month=2026-12': mes(DESPESAS, []) })
    const sobra = await within(await screen.findByRole('region', { name: 'Resumo do mês' })).findByTestId('sobra')
    expect(sobra).toHaveTextContent('−R$ 3.365,90')
    expect(sobra).toHaveClass('negativa')
  })

  it('erro: avisa e tenta de novo', async () => {
    const { user, fetchMock } = montar({ 'GET /api/month?month=2026-12': [() => json(500, {}), mes()] })
    await user.click(await screen.findByRole('button', { name: 'Tentar de novo' }))
    expect(screen.queryByText('Não deu para carregar o resumo.')).not.toBeInTheDocument()
    expect(await within(card()).findByTestId('a-pagar')).toHaveTextContent('R$ 3.365,90')
    expect(leituras(fetchMock)).toBe(2)
  })

  it('versão nova recarrega', async () => {
    const { fetchMock, rerender } = montar()
    await waitFor(() => expect(leituras(fetchMock)).toBe(1))
    rerender(<ResumoMes mes="2026-12" eu={userA} users={[userA, userB]} today="2026-12-16" versao={1} />)
    await waitFor(() => expect(leituras(fetchMock)).toBe(2))
  })

  it('Receitas.png: "A receber" abre a folha com o total, a nota, as receitas de UserA e a conta da sobra', async () => {
    const { user } = montar()
    const f = await abrirFolha(user)
    expect(f).toHaveTextContent('Dezembro 2026 · UserA')
    expect(within(f).getByTestId('total-receber')).toHaveTextContent('R$ 6.500,00')
    expect(within(f).getByText('Referência da renda do mês. Receitas não mexem no saldo.')).toBeInTheDocument()

    const linhas = within(within(f).getByRole('list', { name: 'Receitas' })).getAllByRole('listitem')
    expect(linhas).toHaveLength(1)
    expect(linhas[0]).toHaveTextContent('Salário')
    expect(linhas[0]).toHaveTextContent('Receita · Fixa')
    expect(linhas[0]).toHaveTextContent('+R$ 6.500,00')
    expect(within(linhas[0]!).getByRole('img', { name: 'Receita de UserA' })).toBeInTheDocument()

    const conta = within(f).getByTestId('conta-sobra')
    expect(conta).toHaveTextContent('A receberR$ 6.500,00')
    expect(conta).toHaveTextContent('A pagar−R$ 3.365,90')
    expect(conta).toHaveTextContent('Sobra do mêsR$ 3.134,10')
    expect(within(f).getByRole('button', { name: 'Nova receita' })).toBeInTheDocument()
  })

  it('única e parcela: "Receita · Única" e "Receita · Parcela 3/10"', async () => {
    const venda: Receita = { ...SALARIO_A, id: 'v3', name: 'Venda', frequency: 'installment', installment: { n: 3, of: 10 }, amount: 10000 }
    const bico: Receita = { ...SALARIO_A, id: 'b', name: 'Bico', frequency: 'single', amount: 30000 }
    const { user } = montar({ 'GET /api/month?month=2026-12': mes(DESPESAS, [venda, bico]) })
    const f = await abrirFolha(user)
    const linhas = within(within(f).getByRole('list', { name: 'Receitas' })).getAllByRole('listitem')
    expect(linhas[0]).toHaveTextContent('Receita · Parcela 3/10')
    expect(linhas[1]).toHaveTextContent('Receita · Única')
  })

  it('sem receita: "Nenhuma receita em dezembro."', async () => {
    const { user } = montar({ 'GET /api/month?month=2026-12': mes(DESPESAS, RECEITAS.slice(1)) })
    const f = await abrirFolha(user)
    expect(within(f).getByText('Nenhuma receita em dezembro.')).toBeInTheDocument()
    expect(within(f).queryByRole('list', { name: 'Receitas' })).not.toBeInTheDocument()
  })

  it('"Nova receita" abre o formulário; salvar fecha o formulário e recarrega a folha e o card', async () => {
    const bico: Receita = { ...SALARIO_A, id: 'b', name: 'Bico', frequency: 'single', amount: 30000, date: '2026-12-20' }
    const { user, fetchMock } = montar({
      'GET /api/month?month=2026-12': [mes(), mes(DESPESAS, [...RECEITAS, bico])],
      'POST /api/incomes': () => json(201, { count: 1 }),
    })
    const f = await abrirFolha(user)
    await user.click(within(f).getByRole('button', { name: 'Nova receita' }))
    const form = screen.getByRole('dialog', { name: 'Nova receita' })
    await user.click(within(form).getByRole('button', { name: /Toque para calcular/ }))
    await user.keyboard('300')
    await user.click(screen.getByRole('button', { name: /^Usar R\$/ }))
    await user.type(within(form).getByLabelText('Nome'), 'Bico')
    await user.click(within(form).getByRole('button', { name: /Categoria/ }))
    await user.click(await within(screen.getByRole('dialog', { name: 'Escolher categoria' })).findByRole('button', { name: 'Freela' }))
    await user.click(within(form).getByRole('button', { name: 'Salvar receita' }))

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Nova receita' })).not.toBeInTheDocument())
    expect(await within(folha()).findByText('Bico')).toBeInTheDocument()
    expect(within(folha()).getByTestId('total-receber')).toHaveTextContent('R$ 6.800,00')
    expect(within(card()).getByTestId('sobra')).toHaveTextContent('R$ 3.434,10')
    expect(leituras(fetchMock)).toBe(2)
  })

  it('o toque numa receita abre "Editar receita"; salvar recarrega e volta à folha', async () => {
    const { user, fetchMock } = montar({
      'GET /api/month?month=2026-12': [mes(), mes(DESPESAS, [{ ...SALARIO_A, amount: 700000 }, ...RECEITAS.slice(1)])],
      'PUT /api/incomes': () => json(200, { income: { ...SALARIO_A, id: 'novo@2026-12-05', amount: 700000 } }),
    })
    const f = await abrirFolha(user)
    await user.click(within(f).getByRole('button', { name: /^Salário/ }))
    const form = screen.getByRole('dialog', { name: 'Editar receita' })
    await within(form).findByRole('button', { name: /Categoria.*Salário/ })
    await user.click(within(form).getByRole('button', { name: 'Salvar alterações' }))
    await user.click(within(screen.getByRole('dialog', { name: 'Salvar alterações?' })).getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Editar receita' })).not.toBeInTheDocument())
    expect(await within(folha()).findByTestId('total-receber')).toHaveTextContent('R$ 7.000,00')
    expect(leituras(fetchMock)).toBe(2)
  })

  it('a lixeira do "Editar receita" pede a confirmação; excluir fecha o diálogo e o formulário e recarrega', async () => {
    const { user, fetchMock } = montar({
      'GET /api/month?month=2026-12': [mes(), mes(DESPESAS, RECEITAS.slice(1))],
      'POST /api/incomes/delete': () => new Response(null, { status: 204 }),
    })
    const f = await abrirFolha(user)
    await user.click(within(f).getByRole('button', { name: /^Salário/ }))
    await user.click(within(screen.getByRole('dialog', { name: 'Editar receita' })).getByRole('button', { name: 'Excluir' }))
    const dialogo = screen.getByRole('dialog', { name: 'Excluir “Salário”?' })
    expect(within(dialogo).getByRole('radio', { name: /Só esta ocorrência/ })).toBeChecked()
    await user.click(within(dialogo).getByRole('button', { name: 'Excluir' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Editar receita' })).not.toBeInTheDocument())
    expect(screen.queryByRole('dialog', { name: 'Excluir “Salário”?' })).not.toBeInTheDocument()
    expect(await within(folha()).findByText('Nenhuma receita em dezembro.')).toBeInTheDocument()
    expect(leituras(fetchMock)).toBe(2)
    const corpo = JSON.parse(String(fetchMock.mock.calls.find(([u]) => String(u) === '/api/incomes/delete')![1]!.body))
    expect(corpo).toEqual({ id: 'sal-A@2026-12-05', scope: 'only_this' })
  })

  it('recarga que falha com a folha aberta: a folha avisa e tenta de novo', async () => {
    const { user, fetchMock } = montar({
      'GET /api/month?month=2026-12': [mes(), () => json(500, {}), mes(DESPESAS, RECEITAS.slice(1))],
      'POST /api/incomes/delete': () => new Response(null, { status: 204 }),
    })
    const f = await abrirFolha(user)
    await user.click(within(f).getByRole('button', { name: /^Salário/ }))
    await user.click(within(screen.getByRole('dialog', { name: 'Editar receita' })).getByRole('button', { name: 'Excluir' }))
    await user.click(within(screen.getByRole('dialog', { name: 'Excluir “Salário”?' })).getByRole('button', { name: 'Excluir' }))
    const aviso = await within(folha()).findByRole('alert')
    expect(aviso).toHaveTextContent('Não deu para carregar as receitas.')
    await user.click(within(aviso).getByRole('button', { name: 'Tentar de novo' }))
    expect(await within(folha()).findByText('Nenhuma receita em dezembro.')).toBeInTheDocument()
    expect(within(folha()).queryByRole('alert')).not.toBeInTheDocument()
    expect(leituras(fetchMock)).toBe(3)
  })

  it('o voltar fecha só a folha de cima (o formulário sobre a folha)', async () => {
    const { user } = montar()
    const f = await abrirFolha(user)
    await user.click(within(f).getByRole('button', { name: 'Nova receita' }))
    expect(screen.getByRole('dialog', { name: 'Nova receita' })).toBeInTheDocument()
    act(() => {
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    expect(screen.queryByRole('dialog', { name: 'Nova receita' })).not.toBeInTheDocument()
    expect(folha()).toBeInTheDocument()
  })

  it('"A pagar" abre a tela de Despesas (feature 23)', async () => {
    montar()
    const pagar = await within(await screen.findByRole('region', { name: 'Resumo do mês' })).findByRole('link', { name: /^A pagar/ })
    expect(pagar).toHaveAttribute('href', '/despesas')
    expect(within(pagar).getByTestId('a-pagar')).toBeInTheDocument()
  })
})
