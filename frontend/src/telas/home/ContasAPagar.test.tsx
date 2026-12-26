import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Conta, DespesaConta } from '../../api/despesas'
import { json, mockApi } from '../../test-api'
import ContasAPagar from './ContasAPagar'

const userA = { id: 'userA', name: 'UserA', color: '#8E7CFF' }
const userB = { id: 'userB', name: 'UserB', color: '#F28DB2' }

const CATEGORIAS = [
  { id: 'contas', name: 'Contas da casa', color: '#4FC3D9', icon: 'lightbulb', count: 3 },
  { id: 'moveis', name: 'Móveis', color: '#C79BFF', icon: 'sofa', count: 1 },
  { id: 'lazer', name: 'Lazer', color: '#E58FD6', icon: 'tv', count: 1 },
]

function despesa(d: Partial<DespesaConta> & Pick<DespesaConta, 'id' | 'name' | 'date'>): Conta {
  return {
    kind: 'expense',
    expense: {
      description: '',
      frequency: 'single',
      category_id: 'contas',
      amount: 0,
      responsible_user_id: 'userA',
      status: 'pending',
      overdue: false,
      effective_user_id: 'userA',
      effective_amount: 0,
      ...d,
    },
  }
}

const FARMACIA_CONTA = {
  kind: 'withdrawal' as const,
  withdrawal: {
    id: 'farmacia',
    date: '2026-12-02',
    name: 'Farmácia',
    description: 'Remédios do mês',
    category_id: 'contas',
    amount: 20000,
    responsible_user_id: 'userA',
    repaid: 15000,
    remaining: 5000,
    repayments: [{ amount: 15000, date: '2026-12-09' }],
  },
}

// GET /api/bills?month=2026-12 de UserA sobre o seed (internal/expense)
const DEZEMBRO: Conta[] = [
  despesa({ id: 'luz', name: 'Luz', date: '2026-12-10', overdue: true, amount: 21000, effective_amount: 21000 }),
  despesa({
    id: 'gas',
    name: 'Gás',
    date: '2026-12-14',
    overdue: true,
    status: 'reserved',
    responsible_user_id: 'userB',
    amount: 13000,
    effective_amount: 13000,
    reservation: { user_id: 'userA', amount: 13000, date: '2026-12-13' },
  }),
  despesa({
    id: 'sofa',
    name: 'Sofá',
    date: '2026-12-15',
    overdue: true,
    frequency: 'installment',
    category_id: 'moveis',
    installment: { n: 3, of: 10 },
    amount: 45000,
    effective_amount: 45000,
  }),
  despesa({
    id: 'streaming@2026-12-18',
    name: 'Streaming',
    date: '2026-12-18',
    frequency: 'fixed',
    category_id: 'lazer',
    amount: 5590,
    effective_amount: 5590,
  }),
  despesa({
    id: 'internet',
    name: 'Internet',
    date: '2026-12-20',
    status: 'reserved',
    amount: 12000,
    effective_amount: 12000,
    reservation: { user_id: 'userA', amount: 12000, date: '2026-12-02' },
  }),
  FARMACIA_CONTA,
]

function montar(rotas: Parameters<typeof mockApi>[0], props: Partial<Parameters<typeof ContasAPagar>[0]> = {}) {
  const fetchMock = mockApi({ 'GET /api/categories': () => json(200, CATEGORIAS), ...rotas })
  const onNovo = vi.fn<() => void>()
  const onMudou = vi.fn<() => void>()
  const r = render(<ContasAPagar mes="2026-12" eu={userA} users={[userA, userB]} versao={0} onNovo={onNovo} onMudou={onMudou} {...props} />)
  return { ...r, fetchMock, onNovo, onMudou, user: userEvent.setup() }
}

const linhas = () => within(screen.getByRole('list', { name: 'Contas a pagar' })).getAllByRole('listitem')

describe('ContasAPagar', () => {
  it('a lista de UserA em dezembro, na ordem da API, com o saque Farmácia por último e "3 atrasadas"', async () => {
    montar({ 'GET /api/bills?month=2026-12': () => json(200, DEZEMBRO) })
    await waitFor(() => expect(linhas()).toHaveLength(6))
    expect(linhas().map((l) => l.querySelector('.linha-despesa-nome, .linha-saque-nome')?.textContent)).toEqual([
      'Luz',
      'Gás',
      'Sofá · 3/10',
      'Streaming',
      'Internet',
      'Farmácia',
    ])
    expect(screen.getByRole('heading', { name: 'Contas a pagar · 6' })).toBeInTheDocument()
    expect(screen.getByText('3 atrasadas')).toBeInTheDocument()
  })

  it('a linha do saque (Main.png): SAQUE, a barra, o devolvido, o que falta e Restituir', async () => {
    montar({ 'GET /api/bills?month=2026-12': () => json(200, DEZEMBRO) })
    await waitFor(() => expect(linhas()).toHaveLength(6))
    const farmacia = linhas()[5]!
    expect(farmacia).toHaveTextContent('SAQUE')
    expect(farmacia).toHaveTextContent('R$ 150,00 de R$ 200,00 devolvidos')
    expect(farmacia).toHaveTextContent('Falta')
    expect(farmacia).toHaveTextContent('R$ 50,00')
    expect(within(farmacia).getByRole('progressbar', { name: 'Devolvido' })).toHaveAttribute('value', '15000')
    expect(within(farmacia).getByRole('img', { name: 'Saque de UserA' })).toBeInTheDocument()
    expect(within(farmacia).getByRole('button', { name: 'Restituir Farmácia' })).toBeInTheDocument()
    // saque não atrasa: não entra na contagem
    expect(screen.getByText('3 atrasadas')).toBeInTheDocument()
  })

  it('restituir pela pílula: a folha abre, fecha ao confirmar, e a lista e o card recarregam', async () => {
    const semSaque = DEZEMBRO.slice(0, 5)
    const quitado = { ...FARMACIA_CONTA.withdrawal, repaid: 20000, remaining: 0 }
    const { user, onMudou } = montar({
      'GET /api/bills?month=2026-12': [() => json(200, DEZEMBRO), () => json(200, semSaque)],
      'GET /api/balance': () => json(200, { balance: 83740 }),
      'POST /api/withdrawals/repay': () => json(200, { withdrawal: quitado }),
    })
    await waitFor(() => expect(linhas()).toHaveLength(6))
    await user.click(screen.getByRole('button', { name: 'Restituir Farmácia' }))
    const folha = screen.getByRole('dialog', { name: 'Restituir saque' })
    await user.click(within(folha).getByRole('button', { name: 'Restituir R$\u00a050,00' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(linhas()).toHaveLength(5))
    expect(onMudou).toHaveBeenCalled()
  })

  it('o voltar fecha a folha Restituir e volta para a lista', async () => {
    const { user } = montar({
      'GET /api/bills?month=2026-12': () => json(200, DEZEMBRO),
      'GET /api/balance': () => json(200, { balance: 83740 }),
    })
    await waitFor(() => expect(linhas()).toHaveLength(6))
    await user.click(screen.getByRole('button', { name: 'Restituir Farmácia' }))
    expect(screen.getByRole('dialog', { name: 'Restituir saque' })).toBeInTheDocument()
    act(() => {
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(linhas()).toHaveLength(6)
  })

  it('o toque no saque abre o "Editar saque"; salvar fecha e recarrega', async () => {
    const { user, onMudou } = montar({
      'GET /api/bills?month=2026-12': () => json(200, DEZEMBRO),
      'GET /api/balance': () => json(200, { balance: 83740 }),
      'PUT /api/withdrawals': () => json(200, { withdrawal: FARMACIA_CONTA.withdrawal }),
    })
    await waitFor(() => expect(linhas()).toHaveLength(6))
    await user.click(screen.getByRole('button', { name: /^Farmácia: saque/ }))
    const form = screen.getByRole('dialog', { name: 'Editar saque' })
    expect(within(form).getByLabelText('Nome')).toHaveValue('Farmácia')
    await user.click(within(form).getByRole('button', { name: 'Salvar alterações' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(onMudou).toHaveBeenCalled()
  })

  it('a meta: pendente ou separada, "vence" ou "venceu", e a atrasada em laranja', async () => {
    montar({ 'GET /api/bills?month=2026-12': () => json(200, DEZEMBRO) })
    await waitFor(() => expect(linhas()).toHaveLength(6))
    const [luz, gas, , streaming, internet] = linhas()
    expect(luz).toHaveTextContent('Pendente · venceu 10/12')
    // o texto já diz o estado: o marcador é só a forma, sem leitura dobrada
    expect(within(luz!).queryByRole('img', { name: /Pendente/ })).not.toBeInTheDocument()
    expect(luz!.querySelector('.marcador-estado circle')).toHaveAttribute('stroke', '#FF9F5A')
    expect(gas).toHaveTextContent('Separada · venceu 14/12')
    expect(gas!.querySelector('.marcador-estado path')).toHaveAttribute('fill', '#FF9F5A') // meia-lua laranja
    expect(gas!.querySelector('.linha-despesa-meta')).toHaveClass('atrasada')
    expect(streaming).toHaveTextContent('Pendente · vence 18/12')
    expect(streaming!.querySelector('.linha-despesa-meta')).not.toHaveClass('atrasada')
    expect(internet).toHaveTextContent('Separada · vence 20/12')
  })

  it('o valor efetivo à direita e o avatar da pessoa efetiva no selo (Gás: UserA, que separou)', async () => {
    montar({ 'GET /api/bills?month=2026-12': () => json(200, DEZEMBRO) })
    await waitFor(() => expect(linhas()).toHaveLength(6))
    const gas = linhas()[1]!
    expect(gas).toHaveTextContent('R$ 130,00')
    expect(within(gas).getByRole('img', { name: 'Conta para UserA' })).toBeInTheDocument()
  })

  it('a pílula do próximo passo: Separar na pendente, Pagar na separada', async () => {
    montar({ 'GET /api/bills?month=2026-12': () => json(200, DEZEMBRO) })
    await waitFor(() => expect(linhas()).toHaveLength(6))
    const [luz, gas, , , internet] = linhas()
    expect(within(luz!).getByRole('button', { name: 'Separar Luz' })).toHaveTextContent('Separar')
    expect(within(gas!).getByRole('button', { name: 'Pagar Gás' })).toHaveTextContent('Pagar')
    expect(within(internet!).getByRole('button', { name: 'Pagar Internet' })).toHaveClass('pilula-pagar')
    // o resto da linha é outro botão (nunca um dentro do outro), que abre o Detalhe
    expect(within(luz!).getByRole('button', { name: /^Luz/ })).not.toContainElement(within(luz!).getByRole('button', { name: 'Separar Luz' }))
  })

  it('separar pela pílula: a folha abre direto, fecha ao confirmar e a lista recarrega', async () => {
    const luzSeparada = { ...(DEZEMBRO[0] as { expense: DespesaConta }).expense, status: 'reserved' as const }
    const depois = [{ kind: 'expense', expense: luzSeparada }, ...DEZEMBRO.slice(1)]
    const { user, fetchMock, onMudou } = montar({
      'GET /api/bills?month=2026-12': [() => json(200, DEZEMBRO), () => json(200, depois)],
      'GET /api/balance': () => json(200, { balance: 83740 }),
      'POST /api/expenses/reserve': () => json(200, { expense: luzSeparada }),
    })
    await waitFor(() => expect(linhas()).toHaveLength(6))
    await user.click(within(linhas()[0]!).getByRole('button', { name: 'Separar Luz' }))
    const folha = screen.getByRole('dialog', { name: 'Separar dinheiro' })
    expect(await within(folha).findByTestId('previa-saldo')).toHaveTextContent(/R\$ 1\.047,40/)
    await user.click(within(folha).getByRole('button', { name: 'Separar R$\u00a0210,00' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Separar dinheiro' })).not.toBeInTheDocument())
    expect(await within(linhas()[0]!).findByRole('button', { name: 'Pagar Luz' })).toBeInTheDocument()
    expect(fetchMock.mock.calls.filter(([u]) => String(u) === '/api/bills?month=2026-12')).toHaveLength(2)
    expect(onMudou).toHaveBeenCalledTimes(1) // o card do topo recarrega
  })

  it('409 na folha recarrega a lista (o "feche e abra de novo" funciona)', async () => {
    const luzSeparada = { ...(DEZEMBRO[0] as { expense: DespesaConta }).expense, status: 'reserved' as const }
    const depois = [{ kind: 'expense', expense: luzSeparada }, ...DEZEMBRO.slice(1)]
    const { user, fetchMock } = montar({
      'GET /api/bills?month=2026-12': [() => json(200, DEZEMBRO), () => json(200, depois)],
      'GET /api/balance': () => json(200, { balance: 83740 }),
      'POST /api/expenses/reserve': () => json(409, { error: 'not_pending' }),
    })
    await waitFor(() => expect(linhas()).toHaveLength(6))
    await user.click(within(linhas()[0]!).getByRole('button', { name: 'Separar Luz' }))
    await user.click(within(screen.getByRole('dialog', { name: 'Separar dinheiro' })).getByRole('button', { name: /^Separar R\$/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Essa despesa mudou')
    await waitFor(() => expect(fetchMock.mock.calls.filter(([u]) => String(u) === '/api/bills?month=2026-12')).toHaveLength(2))
    await user.click(within(screen.getByRole('dialog', { name: 'Separar dinheiro' })).getByRole('button', { name: 'Cancelar' }))
    expect(await within(linhas()[0]!).findByRole('button', { name: 'Pagar Luz' })).toBeInTheDocument()
  })

  it('o Detalhe guarda a categoria de quando abriu, mesmo se a recarga falhar', async () => {
    const gas = (DEZEMBRO[1] as { expense: DespesaConta }).expense
    const { user } = montar({
      'GET /api/bills?month=2026-12': [() => json(200, DEZEMBRO), () => json(500, {})],
      'POST /api/expenses/undo': () => json(200, { expense: { ...gas, status: 'pending', effective_user_id: 'userB', reservation: undefined } }),
    })
    await waitFor(() => expect(linhas()).toHaveLength(6))
    await user.click(within(linhas()[1]!).getByRole('button', { name: /^Gás/ }))
    await user.click(within(screen.getByRole('dialog', { name: 'Gás' })).getByRole('button', { name: 'Desfazer separação' }))
    expect(await screen.findByText('Não deu para carregar as contas.')).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'Gás' })).toHaveTextContent('Contas da casa · única')
  })

  it('o toque na linha abre o Detalhe; desfazer nele recarrega a lista e o Detalhe continua aberto', async () => {
    const gas = (DEZEMBRO[1] as { expense: DespesaConta }).expense
    const gasPendente = { ...gas, status: 'pending' as const, effective_user_id: 'userB' }
    const depois = DEZEMBRO.filter((_, i) => i !== 1)
    const { user, fetchMock, onMudou } = montar({
      'GET /api/bills?month=2026-12': [() => json(200, DEZEMBRO), () => json(200, depois)],
      'POST /api/expenses/undo': () => json(200, { expense: gasPendente }),
    })
    await waitFor(() => expect(linhas()).toHaveLength(6))
    await user.click(within(linhas()[1]!).getByRole('button', { name: /^Gás/ }))
    const detalhe = screen.getByRole('dialog', { name: 'Gás' })
    await user.click(within(detalhe).getByRole('button', { name: 'Desfazer separação' }))
    // o Gás passou a contar para UserB: sai da lista de UserA, e o Detalhe fica
    await waitFor(() => expect(linhas()).toHaveLength(5))
    expect(screen.getByRole('dialog', { name: 'Gás' })).toBeInTheDocument()
    expect(within(screen.getByRole('dialog', { name: 'Gás' })).getByRole('button', { name: 'Separar R$\u00a0130,00' })).toBeInTheDocument()
    expect(fetchMock.mock.calls.filter(([u]) => String(u) === '/api/bills?month=2026-12')).toHaveLength(2)
    expect(onMudou).toHaveBeenCalledTimes(1)
  })

  it('excluir pelo Detalhe fecha o Detalhe e recarrega a lista', async () => {
    const depois = DEZEMBRO.filter((_, i) => i !== 0)
    const { user, fetchMock } = montar({
      'GET /api/bills?month=2026-12': [() => json(200, DEZEMBRO), () => json(200, depois)],
      'POST /api/expenses/delete': () => new Response(null, { status: 204 }),
    })
    await waitFor(() => expect(linhas()).toHaveLength(6))
    await user.click(within(linhas()[0]!).getByRole('button', { name: /^Luz/ }))
    await user.click(within(screen.getByRole('dialog', { name: 'Luz' })).getByRole('button', { name: 'Excluir' }))
    await user.click(within(screen.getByRole('dialog', { name: 'Excluir “Luz”?' })).getByRole('button', { name: 'Excluir' }))
    await waitFor(() => expect(linhas()).toHaveLength(5))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(fetchMock.mock.calls.filter(([u]) => String(u) === '/api/bills?month=2026-12')).toHaveLength(2)
  })

  it('mês vazio: o EstadoVazio com o "+"', async () => {
    const { user, onNovo } = montar({ 'GET /api/bills?month=2026-12': () => json(200, []) })
    expect(await screen.findByText('Nada lançado em dezembro.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Novo lançamento' }))
    expect(onNovo).toHaveBeenCalled()
  })

  it('carregando mostra o esqueleto', () => {
    montar({ 'GET /api/bills?month=2026-12': () => new Promise<Response>(() => {}) })
    expect(screen.getByLabelText('Carregando')).toBeInTheDocument()
  })

  it('erro: avisa e tenta de novo', async () => {
    const { user } = montar({ 'GET /api/bills?month=2026-12': [() => json(500, {}), () => json(200, DEZEMBRO)] })
    expect(await screen.findByText('Não deu para carregar as contas.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    await waitFor(() => expect(linhas()).toHaveLength(6))
  })

  it('troca de mês ou versão nova recarrega', async () => {
    const { rerender, fetchMock } = montar({
      'GET /api/bills?month=2026-12': () => json(200, DEZEMBRO),
      'GET /api/bills?month=2027-01': () => json(200, []),
    })
    await waitFor(() => expect(linhas()).toHaveLength(6))
    rerender(<ContasAPagar mes="2027-01" eu={userA} users={[userA, userB]} versao={0} onNovo={vi.fn<() => void>()} />)
    expect(await screen.findByText('Nada lançado em janeiro.')).toBeInTheDocument()
    rerender(<ContasAPagar mes="2027-01" eu={userA} users={[userA, userB]} versao={1} onNovo={vi.fn<() => void>()} />)
    await waitFor(() => expect(fetchMock.mock.calls.filter(([u]) => String(u) === '/api/bills?month=2027-01')).toHaveLength(2))
  })
})

describe('rodapé de Contas a pagar', () => {
  const RODAPE = { aPagar: 336590, aReceber: 650000, sobra: 313410, pct: 0.518, separado: 25000, esperando: 71590, pago: 240000 }

  it('Main.png: Separado R$ 250,00 · Esperando separação R$ 715,90 · Pago até agora R$ 2.400,00, com o marcador de cada estado', async () => {
    mockApi({ 'GET /api/categories': () => json(200, []), 'GET /api/bills?month=2026-12': () => json(200, DEZEMBRO) })
    render(<ContasAPagar mes="2026-12" eu={userA} users={[userA, userB]} versao={0} onNovo={() => {}} rodape={RODAPE} />)
    const rodape = await screen.findByRole('list', { name: 'Totais do mês' })
    const itens = within(rodape).getAllByRole('listitem')
    expect(itens).toHaveLength(3)
    expect(itens[0]).toHaveTextContent(/^Separado\s*R\$\s250,00$/)
    expect(itens[1]).toHaveTextContent(/^Esperando separação\s*R\$\s715,90$/)
    expect(itens[2]).toHaveTextContent(/^Pago até agora\s*R\$\s2\.400,00$/)
    expect(within(itens[0]!).getByRole('img', { name: 'Separada' })).toBeInTheDocument()
    expect(within(itens[1]!).getByRole('img', { name: 'Pendente' })).toBeInTheDocument()
    expect(within(itens[2]!).getByRole('img', { name: 'Paga' })).toBeInTheDocument()
  })

  it('lista vazia com o mês todo pago: o rodapé aparece sob o estado vazio; A pagar zerado, não', async () => {
    mockApi({ 'GET /api/categories': () => json(200, []), 'GET /api/bills?month=2026-12': () => json(200, []) })
    const tudoPago = { ...RODAPE, aPagar: 240000, separado: 0, esperando: 0 }
    const { rerender } = render(<ContasAPagar mes="2026-12" eu={userA} users={[userA, userB]} versao={0} onNovo={() => {}} rodape={tudoPago} />)
    expect(await screen.findByRole('list', { name: 'Totais do mês' })).toHaveTextContent(/Pago até agora\s*R\$\s2\.400,00/)
    rerender(
      <ContasAPagar
        mes="2026-12"
        eu={userA}
        users={[userA, userB]}
        versao={0}
        onNovo={() => {}}
        rodape={{ ...RODAPE, aPagar: 0, separado: 0, esperando: 0, pago: 0 }}
      />,
    )
    expect(screen.queryByRole('list', { name: 'Totais do mês' })).not.toBeInTheDocument()
  })
})

describe('ContasAPagar na home de UserB (vista por UserA)', () => {
  // GET /api/bills?month=2026-12&user=userB sobre o seed
  const DE_B: Conta[] = [
    despesa({ id: 'agua', name: 'Água', date: '2026-12-22', amount: 9500, effective_amount: 9500, responsible_user_id: 'userB', effective_user_id: 'userB' }),
    {
      kind: 'withdrawal',
      withdrawal: {
        id: 'presente',
        date: '2026-12-06',
        name: 'Presente da mãe',
        description: '',
        category_id: 'contas',
        amount: 30000,
        responsible_user_id: 'userB',
        repaid: 0,
        remaining: 30000,
        repayments: [],
      },
    },
  ]

  it('lê a lista dela; o saque é só leitura (sem Restituir, sem abrir); a despesa mantém o Separar', async () => {
    const { fetchMock, user } = montar({ 'GET /api/bills?month=2026-12&user=userB': () => json(200, DE_B) }, { pessoa: userB })
    await waitFor(() => expect(linhas()).toHaveLength(2))
    expect(fetchMock.mock.calls.some(([u]) => String(u) === '/api/bills?month=2026-12&user=userB')).toBe(true)
    const presente = linhas()[1]!
    expect(presente).toHaveTextContent('Presente da mãe')
    expect(presente).toHaveTextContent('Só leitura')
    expect(within(presente).queryByRole('button')).not.toBeInTheDocument()
    expect(within(presente).getByRole('img', { name: 'Saque de UserB' })).toBeInTheDocument()
    expect(within(linhas()[0]!).getByRole('button', { name: 'Separar Água' })).toBeInTheDocument()
    await user.click(presente)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

describe('selecionar e somar (feature 22)', () => {
  const corpo = (nome: string) => screen.getByRole('button', { name: new RegExp(`^${nome}:`) })
  // o carregando também é um <output>: a barra é o da seleção
  // a barra aberta (o <output> dela fica montado, vazio, com a barra fechada)
  const barra = () => screen.queryAllByRole('status').find((e) => e.parentElement?.classList.contains('barra-selecao')) ?? null
  const segurar = (nome: string) => fireEvent.contextMenu(corpo(nome))
  async function pronto(rotas: Parameters<typeof mockApi>[0] = {}, props: Partial<Parameters<typeof ContasAPagar>[0]> = {}) {
    const m = montar({ 'GET /api/bills?month=2026-12': () => json(200, DEZEMBRO), ...rotas }, props)
    await waitFor(() => expect(linhas()).toHaveLength(6))
    return m
  }

  it('segurar a Luz por 500 ms entra no modo com ela marcada; o toque ao soltar não abre o Detalhe', async () => {
    const onSelecionando = vi.fn<(ativo: boolean) => void>()
    await pronto({}, { onSelecionando })
    const luz = corpo('Luz')
    fireEvent.pointerDown(luz, { button: 0, clientX: 5, clientY: 5, pointerId: 1 })
    await act(() => new Promise((r) => setTimeout(r, 550)))
    fireEvent.pointerUp(luz, { pointerId: 1 })
    fireEvent.click(luz)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(barra()).toHaveTextContent(/^1 selecionada\s*R\$\s210,00$/)
    expect(luz).toHaveAttribute('aria-pressed', 'true')
    expect(corpo('Gás')).toHaveAttribute('aria-pressed', 'false')
    expect(corpo('Farmácia')).toHaveAttribute('aria-pressed', 'false')
    // as pílulas dão lugar ao marcador
    expect(screen.queryByRole('button', { name: /^(Separar|Pagar|Restituir) / })).not.toBeInTheDocument()
    expect(onSelecionando).toHaveBeenLastCalledWith(true)
  })

  it('soltar antes dos 500 ms é um toque normal: abre o Detalhe', async () => {
    await pronto()
    const luz = corpo('Luz')
    fireEvent.pointerDown(luz, { button: 0, clientX: 5, clientY: 5, pointerId: 1 })
    fireEvent.pointerUp(luz, { pointerId: 1 })
    fireEvent.click(luz)
    expect(screen.getByRole('dialog', { name: 'Luz' })).toBeInTheDocument()
    expect(barra()).not.toBeInTheDocument()
  })

  it('tocar marca e desmarca, com a soma; desmarcar a última sai do modo', async () => {
    const onSelecionando = vi.fn<(ativo: boolean) => void>()
    const { user } = await pronto({}, { onSelecionando })
    segurar('Luz')
    await user.click(corpo('Gás'))
    expect(barra()).toHaveTextContent(/^2 selecionadas\s*R\$\s340,00$/)
    await user.click(corpo('Farmácia'))
    expect(barra()).toHaveTextContent(/^3 selecionadas\s*R\$\s390,00$/)
    await user.click(corpo('Gás'))
    expect(barra()).toHaveTextContent(/^2 selecionadas\s*R\$\s260,00$/)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await user.click(corpo('Luz'))
    await user.click(corpo('Farmácia'))
    expect(barra()).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Separar Luz' })).toBeInTheDocument()
    expect(corpo('Luz')).not.toHaveAttribute('aria-pressed')
    expect(onSelecionando).toHaveBeenLastCalledWith(false)
  })

  it('sai pelo x, pelo Esc e pelo voltar', async () => {
    const { user } = await pronto()
    segurar('Luz')
    await user.click(screen.getByRole('button', { name: 'Sair da seleção' }))
    expect(barra()).not.toBeInTheDocument()
    segurar('Gás')
    expect(barra()).toHaveTextContent(/^1 selecionada/)
    await user.keyboard('{Escape}')
    expect(barra()).not.toBeInTheDocument()
    segurar('Luz')
    act(() => {
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    expect(barra()).not.toBeInTheDocument()
  })

  it('trocar de mês sai do modo, e voltar ao mês não traz a seleção de volta', async () => {
    const { rerender } = await pronto({ 'GET /api/bills?month=2027-01': () => json(200, []) })
    segurar('Luz')
    rerender(<ContasAPagar mes="2027-01" eu={userA} users={[userA, userB]} versao={0} onNovo={() => {}} />)
    expect(barra()).not.toBeInTheDocument()
    rerender(<ContasAPagar mes="2026-12" eu={userA} users={[userA, userB]} versao={0} onNovo={() => {}} />)
    await waitFor(() => expect(linhas()).toHaveLength(6))
    expect(barra()).not.toBeInTheDocument()
  })

  it('uma recarga que tira a Luz deixa só as outras marcadas', async () => {
    const semLuz = DEZEMBRO.slice(1)
    const { user, rerender } = await pronto({ 'GET /api/bills?month=2026-12': [() => json(200, DEZEMBRO), () => json(200, semLuz)] })
    segurar('Luz')
    await user.click(corpo('Gás'))
    rerender(<ContasAPagar mes="2026-12" eu={userA} users={[userA, userB]} versao={1} onNovo={() => {}} />)
    await waitFor(() => expect(linhas()).toHaveLength(5))
    expect(barra()).toHaveTextContent(/^1 selecionada\s*R\$\s130,00$/)
  })

  it('na home da outra pessoa, o saque só leitura também entra e soma o que falta', async () => {
    const presente = {
      kind: 'withdrawal' as const,
      withdrawal: {
        ...FARMACIA_CONTA.withdrawal,
        id: 'presente',
        name: 'Presente da mãe',
        responsible_user_id: 'userB',
        repaid: 0,
        remaining: 30000,
        amount: 30000,
      },
    }
    const { user } = montar({ 'GET /api/bills?month=2026-12&user=userB': () => json(200, [presente]) }, { pessoa: userB })
    await waitFor(() => expect(linhas()).toHaveLength(1))
    fireEvent.contextMenu(within(linhas()[0]!).getByText('Presente da mãe'))
    expect(barra()).toHaveTextContent(/^1 selecionada\s*R\$\s300,00$/)
    expect(screen.queryByText('Só leitura')).not.toBeInTheDocument()
    await user.click(corpo('Presente da mãe'))
    expect(barra()).not.toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('a seleção é podada: uma conta que some e volta não volta marcada', async () => {
    const semLuz = DEZEMBRO.slice(1)
    const { user, rerender } = await pronto({
      'GET /api/bills?month=2026-12': [() => json(200, DEZEMBRO), () => json(200, semLuz), () => json(200, DEZEMBRO)],
    })
    segurar('Luz')
    await user.click(corpo('Gás'))
    rerender(<ContasAPagar mes="2026-12" eu={userA} users={[userA, userB]} versao={1} onNovo={() => {}} />)
    await waitFor(() => expect(linhas()).toHaveLength(5))
    rerender(<ContasAPagar mes="2026-12" eu={userA} users={[userA, userB]} versao={2} onNovo={() => {}} />)
    await waitFor(() => expect(linhas()).toHaveLength(6))
    expect(barra()).toHaveTextContent(/^1 selecionada R\$\s130,00$/)
    expect(corpo('Luz')).toHaveAttribute('aria-pressed', 'false')
  })

  it('uma recarga que falha zera a seleção; o "Tentar de novo" não a traz de volta', async () => {
    const { user, rerender } = await pronto({
      'GET /api/bills?month=2026-12': [() => json(200, DEZEMBRO), () => json(500, {}), () => json(200, DEZEMBRO)],
    })
    segurar('Luz')
    rerender(<ContasAPagar mes="2026-12" eu={userA} users={[userA, userB]} versao={1} onNovo={() => {}} />)
    await user.click(await screen.findByRole('button', { name: 'Tentar de novo' }))
    await waitFor(() => expect(linhas()).toHaveLength(6))
    expect(barra()).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Separar Luz' })).toBeInTheDocument()
  })

  it('trocar de home sai do modo', async () => {
    const { rerender } = await pronto({ 'GET /api/bills?month=2026-12&user=userB': () => json(200, []) })
    segurar('Luz')
    rerender(<ContasAPagar mes="2026-12" eu={userA} pessoa={userB} users={[userA, userB]} versao={0} onNovo={() => {}} />)
    expect(barra()).not.toBeInTheDocument()
  })

  it('pelo teclado: entrar pela pílula (menu de contexto) leva o foco ao corpo da linha; sair pelo x também', async () => {
    const { user } = await pronto()
    const pilula = screen.getByRole('button', { name: 'Separar Luz' })
    pilula.focus()
    fireEvent.contextMenu(pilula)
    await waitFor(() => expect(corpo('Luz')).toHaveFocus())
    await user.click(corpo('Gás'))
    screen.getByRole('button', { name: 'Sair da seleção' }).focus()
    await user.keyboard('{Enter}')
    expect(barra()).not.toBeInTheDocument()
    await waitFor(() => expect(corpo('Luz')).toHaveFocus())
  })
})

describe('ações em lote na Home (feature 25)', () => {
  const SALDO = { 'GET /api/balance': () => json(200, { balance: 83740 }) }
  const corpo = (nome: string) => screen.getByRole('button', { name: new RegExp(`^${nome}:`) })
  const barra = () => screen.queryAllByRole('status').find((e) => e.parentElement?.classList.contains('barra-selecao')) ?? null
  const linhasDe = (folha: HTMLElement) => [...folha.querySelectorAll('.acao-lote')].map((l) => l.textContent?.replace(/\s/g, ' '))
  const voltar = () =>
    act(() => {
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
  const enviados = (fetchMock: ReturnType<typeof mockApi>) =>
    fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST').map(([rota, init]) => [String(rota), JSON.parse(String(init!.body))])

  async function selecionar(nomes: string[], rotas: Parameters<typeof mockApi>[0] = {}, props: Partial<Parameters<typeof ContasAPagar>[0]> = {}) {
    const m = montar({ 'GET /api/bills?month=2026-12': () => json(200, DEZEMBRO), ...SALDO, ...rotas }, props)
    await waitFor(() => expect(linhas()).toHaveLength(6))
    fireEvent.contextMenu(corpo(nomes[0]!))
    for (const n of nomes.slice(1)) await m.user.click(corpo(n))
    return m
  }
  const abrirAcoes = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(screen.getByRole('button', { name: 'Ações da seleção' }))
    return screen.getByRole('dialog', { name: 'Ações da seleção' })
  }

  it('tudo marcado: as três ações, cada uma com as suas; separar grava o lote, sai da seleção e recarrega', async () => {
    const onSelecionando = vi.fn<(ativo: boolean) => void>()
    const { user, fetchMock, onMudou } = await selecionar(
      ['Luz', 'Gás', 'Sofá · 3/10', 'Streaming', 'Internet', 'Farmácia'],
      { 'POST /api/expenses/reserve/batch': () => json(200, { count: 3 }) },
      { onSelecionando },
    )
    const folha = await abrirAcoes(user)
    expect(linhasDe(folha)).toEqual(['3 selecionadas Separar R$ 715,90', '2 selecionadas Pagar R$ 250,00', '1 selecionada Restituir R$ 50,00'])
    await user.click(within(folha).getByRole('button', { name: /Separar/ }))
    // a confirmação fica no lugar da folha
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    const dialogo = screen.getByRole('dialog', { name: 'Separar 3 contas?' })
    await user.click(within(dialogo).getByRole('button', { name: /^Separar R\$/ }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(barra()).not.toBeInTheDocument()
    expect(onSelecionando).toHaveBeenLastCalledWith(false)
    expect(onMudou).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls.filter(([r]) => String(r).startsWith('/api/bills'))).toHaveLength(2)
    expect(enviados(fetchMock)).toEqual([
      [
        '/api/expenses/reserve/batch',
        {
          user_id: 'userA',
          items: [
            { id: 'luz', amount: 21000 },
            { id: 'sofa', amount: 45000 },
            { id: 'streaming@2026-12-18', amount: 5590 },
          ],
        },
      ],
    ])
  })

  it('só pendentes: só Separar; cancelar volta à seleção, ainda marcada', async () => {
    const { user, fetchMock } = await selecionar(['Luz', 'Sofá · 3/10'])
    expect(linhasDe(await abrirAcoes(user))).toEqual(['2 selecionadas Separar R$ 660,00'])
    await user.click(screen.getByRole('button', { name: /Separar R\$/ }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(barra()).toHaveTextContent(/^2 selecionadas R\$\s660,00$/)
    expect(enviados(fetchMock)).toEqual([])
  })

  it('o voltar fecha uma camada por vez: a confirmação, depois a seleção', async () => {
    const { user } = await selecionar(['Gás'])
    await user.click(within(await abrirAcoes(user)).getByRole('button', { name: /Pagar/ }))
    expect(screen.getByRole('dialog', { name: 'Pagar 1 conta?' })).toBeInTheDocument()
    voltar()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(barra()).toHaveTextContent(/^1 selecionada/)
    voltar()
    expect(barra()).not.toBeInTheDocument()
  })

  it('409: o aviso fica no diálogo enquanto a lista recarrega por trás, mesmo que a seleção zere', async () => {
    const semGas = DEZEMBRO.filter((c) => c.kind !== 'expense' || c.expense.id !== 'gas')
    const { user, onMudou } = await selecionar(['Gás'], {
      'GET /api/bills?month=2026-12': [() => json(200, DEZEMBRO), () => json(200, semGas)],
      'POST /api/expenses/pay/batch': () => json(409, { error: 'not_reserved' }),
    })
    await user.click(within(await abrirAcoes(user)).getByRole('button', { name: /Pagar/ }))
    const dialogo = screen.getByRole('dialog')
    await user.click(within(dialogo).getByRole('button', { name: /^Pagar R\$/ }))
    expect(await within(dialogo).findByRole('alert')).toHaveTextContent('Alguma dessas contas mudou, e nada foi feito. Feche e marque de novo.')
    expect(onMudou).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(document.querySelectorAll('.lista-contas > li')).toHaveLength(5))
    expect(barra()).not.toBeInTheDocument()
    expect(dialogo).toBeInTheDocument()
    expect(dialogo).toHaveAccessibleName('Pagar 1 conta?')
    await user.click(within(dialogo).getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(linhas()).toHaveLength(5)
  })

  it('a seleção que zera com a folha de ações aberta a fecha, e ela não reabre sozinha', async () => {
    const semLuz = DEZEMBRO.slice(1)
    const { user, rerender } = await selecionar(['Luz'], { 'GET /api/bills?month=2026-12': [() => json(200, DEZEMBRO), () => json(200, semLuz)] })
    await abrirAcoes(user)
    rerender(<ContasAPagar mes="2026-12" eu={userA} users={[userA, userB]} versao={1} onNovo={() => {}} />)
    await waitFor(() => expect(linhas()).toHaveLength(5))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    fireEvent.contextMenu(corpo('Gás'))
    expect(barra()).toHaveTextContent(/^1 selecionada/)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('na home da outra pessoa: o saque dela não tem ação (sem botão); com uma despesa, a folha explica', async () => {
    const presente: Conta = {
      kind: 'withdrawal',
      withdrawal: { ...FARMACIA_CONTA.withdrawal, id: 'presente', name: 'Presente da mãe', responsible_user_id: 'userB', repaid: 0, remaining: 30000, amount: 30000 },
    }
    const agua = despesa({ id: 'agua', name: 'Água', date: '2026-12-22', amount: 9500, effective_amount: 9500, responsible_user_id: 'userB', effective_user_id: 'userB' })
    const { user } = montar({ 'GET /api/bills?month=2026-12&user=userB': () => json(200, [agua, presente]), ...SALDO }, { pessoa: userB })
    await waitFor(() => expect(linhas()).toHaveLength(2))
    fireEvent.contextMenu(within(linhas()[1]!).getByText('Presente da mãe'))
    expect(barra()).toHaveTextContent(/^1 selecionada R\$\s300,00$/)
    expect(screen.queryByRole('button', { name: 'Ações da seleção' })).not.toBeInTheDocument()
    await user.click(corpo('Água'))
    const folha = await abrirAcoes(user)
    expect(linhasDe(folha)).toEqual(['1 selecionada Separar R$ 95,00'])
    expect(folha).toHaveTextContent('1 fica de fora: conta paga ou saque da outra pessoa.')
  })

  it('o foco volta para o botão das ações ao cancelar, e para a linha ao concluir', async () => {
    const { user } = await selecionar(['Luz'], { 'POST /api/expenses/reserve/batch': () => json(200, { count: 1 }) })
    await user.click(within(await abrirAcoes(user)).getByRole('button', { name: /Separar/ }))
    await user.keyboard('{Escape}')
    expect(screen.getByRole('button', { name: 'Ações da seleção' })).toHaveFocus()
    await user.click(within(await abrirAcoes(user)).getByRole('button', { name: /Separar/ }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /^Separar R\$/ }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(corpo('Luz')).toHaveFocus()
  })
})
