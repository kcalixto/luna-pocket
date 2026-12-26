import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import type { User } from '../../api/auth'
import { json, mockApi } from '../../test-api'
import { CATEGORIAS, FARMACIA, MES_API, PRESENTE, saque, userA, userB } from '../gestao/fixtures-teste'
import Despesas from './Despesas'

// dezembro do seed (hoje 16/12/2026), com a UserA logada (feature 23)
const CINEMA = saque('cinema', 'Cinema', '2026-12-04', 'lazer', 4000, 'userB', 4000) // restituído por inteiro
const PIZZA = { ...saque('pizza', 'Pizza', '2026-12-03', 'lazer', 6000, 'userA', 0), from_leftovers: true, remaining: 0 } // sem devolução
const COM_EXTRAS = { ...MES_API, withdrawals: [FARMACIA, PRESENTE, CINEMA, PIZZA] }

type Rotas = Parameters<typeof mockApi>[0]
type Opcoes = { rota?: string; pessoa?: User; rotas?: Rotas }

function montar({ rota = '/gestao/despesas', pessoa, rotas = {} }: Opcoes = {}) {
  const fetchMock = mockApi({ 'GET /api/categories': () => json(200, CATEGORIAS), 'GET /api/month?month=2026-12': () => json(200, MES_API), ...rotas })
  const onMudou = vi.fn<() => void>()
  const onSelecionando = vi.fn<(ativo: boolean) => void>()
  const onMudarMes = vi.fn<(mes: string) => void>()
  const props = {
    origem: pessoa ? ('home' as const) : ('gestao' as const),
    pessoa,
    mesAtual: '2026-12',
    onMudarMes,
    eu: userA,
    users: [userA, userB],
    today: '2026-12-16',
    onMudou,
    onSelecionando,
  }
  const r = render(<Despesas {...props} mes="2026-12" versao={0} />, {
    wrapper: ({ children }) => <MemoryRouter initialEntries={[rota]}>{children}</MemoryRouter>,
  })
  return {
    fetchMock,
    onMudou,
    onSelecionando,
    onMudarMes,
    user: userEvent.setup(),
    rerender: (versao: number, mes = '2026-12') => r.rerender(<Despesas {...props} mes={mes} versao={versao} />),
  }
}

const total = () => screen.getAllByRole('status').find((e) => e.classList.contains('despesas-total'))!
const lista = () => screen.getByRole('list', { name: 'Lançamentos' })
const chaves = () =>
  within(lista())
    .getAllByRole('listitem')
    .map((li) => li.dataset.chave)
const barra = () => screen.queryAllByRole('status').find((e) => e.parentElement?.classList.contains('barra-selecao')) ?? null
const corpo = (nome: string) => within(lista()).getByRole('button', { name: new RegExp(`^${nome}:`) })

async function filtrar(user: ReturnType<typeof userEvent.setup>, chip: RegExp, opcao: string) {
  await user.click(screen.getByRole('button', { name: chip }))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: opcao }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
}

describe('Despesas pela Gestão (feature 23)', () => {
  it('Tudo, sem filtros: as despesas dos dois e os saques, por data, com o total', async () => {
    montar()
    await waitFor(() => expect(total()).toHaveTextContent(/^12 lançamentos · R\$\s5\.629,90$/))
    expect(chaves()).toEqual([
      'saque:farmacia',
      'expense:aluguel',
      'saque:presente',
      'expense:condominio',
      'expense:luz',
      'expense:gas',
      'expense:sofa',
      'expense:streaming',
      'expense:internet',
      'expense:agua',
      'expense:pet',
      'expense:mercado',
    ])
    expect(screen.getByRole('link', { name: 'Voltar para a Gestão' })).toHaveAttribute('href', '/gestao')
    for (const chip of [/^Tipo Tudo/, /^Status Todos/, /^Pessoa Todos/, /^Categoria Todas/, /^Período Mês inteiro/]) {
      expect(screen.getByRole('button', { name: chip })).toBeInTheDocument()
    }
  })

  it('aberta pela linha Saques (?tipo=saques): Tipo Saques e o chip Estado no lugar do Status', async () => {
    montar({ rota: '/gestao/despesas?tipo=saques' })
    await waitFor(() => expect(total()).toHaveTextContent(/^2 lançamentos · R\$\s500,00$/))
    expect(screen.getByRole('button', { name: /^Tipo Saques/ })).toHaveClass('ativo')
    expect(screen.getByRole('button', { name: /^Estado Todos/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Status/ })).not.toBeInTheDocument()
  })

  it('Status com Tipo Tudo: Pendente traz os saques a restituir; Separada, nenhum; Paga, os restituídos. O sem devolução nunca entra', async () => {
    const { user } = montar({ rotas: { 'GET /api/month?month=2026-12': () => json(200, COM_EXTRAS) } })
    await waitFor(() => expect(total()).toHaveTextContent(/^13 lançamentos · R\$\s5\.669,90$/))
    expect(chaves()).not.toContain('saque:pizza')
    await filtrar(user, /^Status/, 'Pendente')
    expect(total()).toHaveTextContent(/^7 lançamentos · R\$\s1\.399,90$/)
    await filtrar(user, /^Status/, 'Separada')
    expect(total()).toHaveTextContent(/^3 lançamentos · R\$\s1\.150,00$/)
    expect(chaves()).toEqual(['expense:gas', 'expense:internet', 'expense:mercado'])
    await filtrar(user, /^Status/, 'Paga')
    expect(total()).toHaveTextContent(/^3 lançamentos · R\$\s3\.120,00$/)
    expect(chaves()).toEqual(['saque:cinema', 'expense:aluguel', 'expense:condominio'])
  })

  it('Estado com Tipo Saques: Pendente e Restituído, sem Sem devolução; trocar de Tipo volta o Status para Todos', async () => {
    const { user } = montar()
    await waitFor(() => expect(total()).toHaveTextContent(/^12 lançamentos/))
    await filtrar(user, /^Status/, 'Separada')
    await filtrar(user, /^Tipo/, 'Saques')
    expect(screen.getByRole('button', { name: /^Estado Todos/ })).toBeInTheDocument()
    expect(total()).toHaveTextContent(/^2 lançamentos · R\$\s500,00$/)
    await user.click(screen.getByRole('button', { name: /^Estado/ }))
    const opcoes = within(screen.getByRole('dialog', { name: 'Estado' }))
      .getAllByRole('button')
      .map((b) => b.textContent)
      .filter((t) => t !== '')
    expect(opcoes).toEqual(expect.arrayContaining(['Todos', 'Pendente', 'Restituído']))
    expect(opcoes).not.toContain('Sem devolução')
    await user.click(within(screen.getByRole('dialog', { name: 'Estado' })).getByRole('button', { name: 'Restituído' }))
    expect(await screen.findByText('Nada com esses filtros.')).toBeInTheDocument()
    await filtrar(user, /^Tipo/, 'Tudo')
    expect(screen.getByRole('button', { name: /^Status Todos/ })).toBeInTheDocument()
    expect(total()).toHaveTextContent(/^12 lançamentos/)
  })

  it('Pessoa, Categoria e Período; trocar de mês volta o Período para o mês inteiro', async () => {
    const { user, rerender } = montar({ rotas: { 'GET /api/month?month=2027-01': () => json(200, { ...MES_API, month: '2027-01' }) } })
    await waitFor(() => expect(total()).toHaveTextContent(/^12 lançamentos/))
    await filtrar(user, /^Pessoa/, 'UserB')
    expect(total()).toHaveTextContent(/^5 lançamentos · R\$\s2\.064,00$/)
    await filtrar(user, /^Pessoa/, 'Todos')
    await filtrar(user, /^Categoria/, 'Contas da casa')
    expect(total()).toHaveTextContent(/^4 lançamentos · R\$\s555,00$/)
    await filtrar(user, /^Categoria/, 'Todas')
    await user.click(screen.getByRole('button', { name: /^Período/ }))
    const folha = screen.getByRole('dialog', { name: 'Período' })
    fireEvent.change(within(folha).getByLabelText('De'), { target: { value: '2026-12-01' } })
    fireEvent.change(within(folha).getByLabelText('Até'), { target: { value: '2026-12-15' } })
    await user.click(within(folha).getByRole('button', { name: 'Aplicar' }))
    await waitFor(() => expect(total()).toHaveTextContent(/^7 lançamentos · R\$\s4\.370,00$/))
    rerender(0, '2027-01')
    expect(await screen.findByRole('button', { name: /^Período Mês inteiro/ })).toBeInTheDocument()
  })

  it('o saque da outra pessoa é só leitura e abre a vista só leitura; o meu tem Restituir e abre o Editar saque', async () => {
    const { user } = montar()
    await waitFor(() => expect(total()).toHaveTextContent(/^12 lançamentos/))
    const presente = lista().querySelector<HTMLElement>('[data-chave="saque:presente"]')!
    expect(within(presente).getByText('Só leitura')).toBeInTheDocument()
    expect(within(presente).queryByRole('button', { name: /^Restituir/ })).not.toBeInTheDocument()
    await user.click(corpo('Presente da mãe'))
    expect(screen.getByRole('dialog', { name: 'Presente da mãe' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(within(lista()).getByRole('button', { name: 'Restituir Farmácia' })).toBeInTheDocument()
    await user.click(corpo('Farmácia'))
    expect(screen.getByRole('dialog', { name: 'Editar saque' })).toBeInTheDocument()
  })

  it('a despesa abre o Detalhe; pagar pela pílula recarrega a lista e a pílula do saldo', async () => {
    const gas = MES_API.expenses.find((d) => d.id === 'gas')!
    const paga = { ...gas, status: 'paid' as const, payment: { amount: 13000, date: '2026-12-16' } }
    const comGasPago = { ...MES_API, expenses: MES_API.expenses.map((d) => (d.id === 'gas' ? paga : d)) }
    const { user, onMudou } = montar({
      rotas: {
        'GET /api/month?month=2026-12': [() => json(200, MES_API), () => json(200, comGasPago)],
        'GET /api/balance': () => json(200, { balance: 83740 }),
        'POST /api/expenses/pay': () => json(200, { expense: paga }),
      },
    })
    await waitFor(() => expect(total()).toHaveTextContent(/^12 lançamentos/))
    await user.click(corpo('Luz'))
    expect(screen.getByRole('dialog', { name: 'Luz' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await filtrar(user, /^Status/, 'Separada')
    await user.click(within(lista()).getByRole('button', { name: 'Pagar Gás' }))
    await user.click(await within(screen.getByRole('dialog', { name: 'Pagar conta' })).findByRole('button', { name: /^Pagar R\$\s130,00$/ }))
    await waitFor(() => expect(total()).toHaveTextContent(/^2 lançamentos · R\$\s1\.020,00$/))
    expect(onMudou).toHaveBeenCalledTimes(1)
  })
})

describe('Despesas pela Home (feature 23)', () => {
  it('a pessoa da home: as despesas pela pessoa efetiva e os saques dela; sem chip Pessoa', async () => {
    const { user } = montar({ rota: '/despesas', pessoa: userA })
    await waitFor(() => expect(total()).toHaveTextContent(/^7 lançamentos · R\$\s3\.565,90$/))
    expect(chaves()).toContain('expense:gas') // da UserB, separado pela UserA
    expect(chaves()).not.toContain('expense:agua')
    expect(screen.queryByRole('button', { name: /^Pessoa/ })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Voltar para a Home' })).toHaveAttribute('href', '/')
    await filtrar(user, /^Tipo/, 'Despesas')
    expect(total()).toHaveTextContent(/^6 lançamentos · R\$\s3\.365,90$/) // o "A pagar"
  })

  it('a home da outra pessoa: os lançamentos dela, com o saque dela só leitura', async () => {
    montar({ rota: '/despesas', pessoa: userB })
    await waitFor(() => expect(total()).toHaveTextContent(/^5 lançamentos · R\$\s2\.064,00$/))
    const presente = lista().querySelector<HTMLElement>('[data-chave="saque:presente"]')!
    expect(within(presente).getByText('Só leitura')).toBeInTheDocument()
  })
})

describe('Selecionar e somar na tela de Despesas (feature 23)', () => {
  it('a despesa paga entra e soma o pago; o saque soma o que falta, também o da outra pessoa; o "+" sai', async () => {
    const { user, onSelecionando } = montar()
    await waitFor(() => expect(total()).toHaveTextContent(/^12 lançamentos/))
    fireEvent.contextMenu(corpo('Aluguel'))
    expect(barra()).toHaveTextContent(/^1 selecionada R\$\s2\.400,00$/)
    await user.click(corpo('Farmácia'))
    expect(barra()).toHaveTextContent(/^2 selecionadas R\$\s2\.450,00$/)
    await user.click(corpo('Presente da mãe'))
    expect(barra()).toHaveTextContent(/^3 selecionadas R\$\s2\.750,00$/)
    expect(onSelecionando).toHaveBeenLastCalledWith(true)
    await user.click(screen.getByRole('button', { name: 'Sair da seleção' }))
    expect(barra()).not.toBeInTheDocument()
    expect(onSelecionando).toHaveBeenLastCalledWith(false)
  })

  it('o saque restituído não se marca: segurar não entra no modo; no modo, sem marcador e o toque não faz nada', async () => {
    const { user } = montar({ rotas: { 'GET /api/month?month=2026-12': () => json(200, COM_EXTRAS) } })
    await waitFor(() => expect(total()).toHaveTextContent(/^13 lançamentos/))
    fireEvent.contextMenu(corpo('Cinema'))
    expect(barra()).not.toBeInTheDocument()
    fireEvent.contextMenu(corpo('Luz'))
    expect(barra()).toHaveTextContent(/^1 selecionada R\$\s210,00$/)
    const cinema = lista().querySelector<HTMLElement>('[data-chave="saque:cinema"]')!
    expect(cinema.querySelector('.marcador-selecao')).toBeNull()
    await user.click(within(cinema).getByText('Cinema'))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(barra()).toHaveTextContent(/^1 selecionada R\$\s210,00$/)
  })

  it('mudar um filtro ou trocar de mês sai do modo; o Esc também', async () => {
    const { user, rerender } = montar({ rotas: { 'GET /api/month?month=2027-01': () => json(200, { ...MES_API, month: '2027-01' }) } })
    await waitFor(() => expect(total()).toHaveTextContent(/^12 lançamentos/))
    fireEvent.contextMenu(corpo('Luz'))
    expect(barra()).not.toBeNull()
    await user.keyboard('{Escape}')
    expect(barra()).toBeNull()
    fireEvent.contextMenu(corpo('Luz'))
    await filtrar(user, /^Status/, 'Pendente')
    expect(barra()).toBeNull()
    fireEvent.contextMenu(corpo('Luz'))
    expect(barra()).not.toBeNull()
    rerender(0, '2027-01')
    await waitFor(() => expect(barra()).toBeNull())
  })

  it('pela Home: Luz e Farmácia somam R$ 260,00', async () => {
    const { user } = montar({ rota: '/despesas', pessoa: userA })
    await waitFor(() => expect(total()).toHaveTextContent(/^7 lançamentos/))
    fireEvent.contextMenu(corpo('Luz'))
    await user.click(corpo('Farmácia'))
    expect(barra()).toHaveTextContent(/^2 selecionadas R\$\s260,00$/)
  })
})

describe('Despesas: vazio, carregando e erro (feature 23)', () => {
  it('mês sem nada: "Nada lançado em dezembro."; com filtro, "Nada com esses filtros."', async () => {
    const { user } = montar({ rotas: { 'GET /api/month?month=2026-12': () => json(200, { month: '2026-12', expenses: [], incomes: [], withdrawals: [] }) } })
    expect(await screen.findByText('Nada lançado em dezembro.')).toBeInTheDocument()
    await filtrar(user, /^Tipo/, 'Saques')
    expect(screen.getByText('Nada com esses filtros.')).toBeInTheDocument()
  })

  it('erro de carga avisa e tenta de novo; uma recarga que falha mantém a lista, com o aviso', async () => {
    const { user, rerender } = montar({
      rotas: { 'GET /api/month?month=2026-12': [() => json(500, {}), () => json(200, MES_API), () => json(500, {}), () => json(200, MES_API)] },
    })
    expect(await screen.findByText('Não deu para carregar as despesas.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    await waitFor(() => expect(total()).toHaveTextContent(/^12 lançamentos/))
    rerender(1)
    expect(await screen.findByRole('alert')).toHaveTextContent('Não deu para carregar as despesas.')
    expect(total()).toHaveTextContent(/^12 lançamentos/)
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
  })

  it('depois de uma recarga que falha, a lista fica e a seleção volta a funcionar; a falha com o modo aberto o fecha', async () => {
    const { rerender } = montar({
      rotas: { 'GET /api/month?month=2026-12': [() => json(200, MES_API), () => json(500, {}), () => json(500, {})] },
    })
    await waitFor(() => expect(total()).toHaveTextContent(/^12 lançamentos/))
    fireEvent.contextMenu(corpo('Luz'))
    expect(barra()).not.toBeNull()
    rerender(1)
    expect(await screen.findByRole('alert')).toHaveTextContent('Não deu para carregar as despesas.')
    expect(barra()).toBeNull()
    fireEvent.contextMenu(corpo('Luz'))
    expect(barra()).toHaveTextContent(/^1 selecionada R\$\s210,00$/)
  })

  it('o total é uma região viva que fica montada: o vazio dos filtros é anunciado nela, e a volta também', async () => {
    const { user } = montar()
    await waitFor(() => expect(total()).toHaveTextContent(/^12 lançamentos/))
    const saida = total()
    await filtrar(user, /^Tipo/, 'Saques')
    await filtrar(user, /^Estado/, 'Restituído')
    expect(saida).toHaveTextContent('Nada com esses filtros.')
    expect(saida.isConnected).toBe(true)
    await filtrar(user, /^Estado/, 'Todos')
    expect(saida).toHaveTextContent(/^2 lançamentos · R\$\s500,00$/)
    expect(total()).toBe(saida)
  })
})

describe('Ações em lote na tela de Despesas (feature 25)', () => {
  const abrirAcoes = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(screen.getByRole('button', { name: 'Ações da seleção' }))
    return screen.getByRole('dialog', { name: 'Ações da seleção' })
  }

  it('a paga sozinha não tem ação; com a Luz, a Farmácia e o Presente da mãe, separa e restitui, e 2 ficam de fora', async () => {
    const { user, fetchMock, onMudou } = montar({
      rotas: { 'GET /api/balance': () => json(200, { balance: 83740 }), 'POST /api/withdrawals/repay/batch': () => json(200, { count: 1 }) },
    })
    await waitFor(() => expect(total()).toHaveTextContent(/^12 lançamentos/))
    fireEvent.contextMenu(corpo('Aluguel'))
    expect(screen.queryByRole('button', { name: 'Ações da seleção' })).not.toBeInTheDocument()
    for (const n of ['Luz', 'Farmácia', 'Presente da mãe']) await user.click(corpo(n))
    const folha = await abrirAcoes(user)
    expect([...folha.querySelectorAll('.acao-lote')].map((l) => l.textContent?.replace(/\s/g, ' '))).toEqual([
      '1 selecionada Separar R$ 210,00',
      '1 selecionada Restituir R$ 50,00',
    ])
    expect(folha).toHaveTextContent('2 ficam de fora: conta paga ou saque da outra pessoa.')
    await user.click(within(folha).getByRole('button', { name: /Restituir/ }))
    await user.click(within(screen.getByRole('dialog', { name: 'Restituir 1 saque?' })).getByRole('button', { name: /^Restituir R\$/ }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(barra()).toBeNull()
    expect(onMudou).toHaveBeenCalledTimes(1)
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')!
    expect(JSON.parse(String(post[1]!.body))).toEqual({ items: [{ id: 'farmacia', amount: 5000 }] })
    expect(fetchMock.mock.calls.filter(([r]) => String(r).startsWith('/api/month'))).toHaveLength(2)
  })

  it('409 com a recarga falhando: a seleção zera, a lista fica, e o aviso continua no diálogo', async () => {
    const { user } = montar({
      rotas: {
        'GET /api/balance': () => json(200, { balance: 83740 }),
        'GET /api/month?month=2026-12': [() => json(200, MES_API), () => json(500, {})],
        'POST /api/expenses/reserve/batch': () => json(409, { error: 'conflict' }),
      },
    })
    await waitFor(() => expect(total()).toHaveTextContent(/^12 lançamentos/))
    fireEvent.contextMenu(corpo('Luz'))
    await user.click(within(await abrirAcoes(user)).getByRole('button', { name: /Separar/ }))
    const dialogo = screen.getByRole('dialog', { name: 'Separar 1 conta?' })
    await user.click(within(dialogo).getByRole('button', { name: /^Separar R\$/ }))
    expect(await within(dialogo).findByRole('alert')).toHaveTextContent('Alguma dessas contas mudou')
    await waitFor(() => expect(barra()).toBeNull())
    expect(dialogo).toBeInTheDocument()
    expect(total()).toHaveTextContent(/^12 lançamentos/)
  })
})
