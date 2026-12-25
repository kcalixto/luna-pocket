import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { DespesaConta } from '../../api/despesas'
import { json, mockApi } from '../../test-api'
import FormDespesa from './FormDespesa'

const userA = { id: 'userA', name: 'UserA', color: '#8E7CFF' }
const userB = { id: 'userB', name: 'UserB', color: '#F28DB2' }

const CATEGORIAS = [
  { id: 'moradia', name: 'Moradia', color: '#7C9CFF', icon: 'house', count: 2 },
  { id: 'moveis', name: 'Móveis', color: '#C79BFF', icon: 'sofa', count: 1 },
]

type Rotas = Parameters<typeof mockApi>[0]

function montar(rotas: Rotas = {}) {
  const fetchMock = mockApi({ 'GET /api/categories': () => json(200, CATEGORIAS), ...rotas })
  const onSalvo = vi.fn<() => void>()
  const onFechar = vi.fn<() => void>()
  render(<FormDespesa eu={userA} users={[userA, userB]} today="2026-12-16" onSalvo={onSalvo} onFechar={onFechar} />)
  return { user: userEvent.setup(), fetchMock, onSalvo, onFechar }
}

const form = () => screen.getByRole('dialog', { name: 'Nova despesa' })
const enviado = (fetchMock: ReturnType<typeof mockApi>) => {
  const chamada = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')
  return chamada ? JSON.parse(String(chamada[1]!.body)) : undefined
}

async function digitarValor(user: ReturnType<typeof userEvent.setup>, teclas: string[]) {
  await user.click(within(form()).getByRole('button', { name: /Toque para calcular/ }))
  const calc = screen.getByRole('dialog', { name: 'Calculadora' })
  for (const t of teclas) await user.click(within(calc).getByRole('button', { name: t }))
  await user.click(within(calc).getByRole('button', { name: /^Usar R\$/ }))
}

async function escolherCategoria(user: ReturnType<typeof userEvent.setup>, nome: string) {
  await user.click(within(form()).getByRole('button', { name: /Categoria/ }))
  const folha = await screen.findByRole('dialog', { name: 'Escolher categoria' })
  await user.click(await within(folha).findByRole('button', { name: nome }))
}

async function preencher(user: ReturnType<typeof userEvent.setup>) {
  await digitarValor(user, ['4', '5', '00'])
  await user.type(within(form()).getByLabelText('Nome'), '  Sofá ')
  await user.type(within(form()).getByLabelText('Descrição'), 'da sala')
  await escolherCategoria(user, 'Móveis')
}

describe('FormDespesa', () => {
  it('abre como "Nova despesa", com a data de hoje, Única e quem está logado como responsável', async () => {
    montar()
    expect(form()).toBeInTheDocument()
    expect(within(form()).getByLabelText('Data')).toHaveValue('2026-12-16')
    expect(within(form()).getByRole('radio', { name: 'Única' })).toBeChecked()
    expect(within(form()).getByRole('group', { name: 'Responsável · quem pretende pagar' })).toBeInTheDocument()
    expect(within(form()).getByRole('radio', { name: 'UserA' })).toBeChecked()
    expect(within(form()).getByRole('radio', { name: 'UserB' })).not.toBeChecked()
    expect(within(form()).getByText('VALOR')).toBeInTheDocument()
    expect(within(form()).queryByText(/todo mês/)).not.toBeInTheDocument()
    await waitFor(() => expect(within(form()).getByRole('button', { name: /Categoria/ })).toBeEnabled())
  })

  it('única: manda o corpo certo, fecha e avisa quem abriu', async () => {
    const { user, fetchMock, onSalvo } = montar({ 'POST /api/expenses': () => json(201, { count: 1 }) })
    await preencher(user)
    await user.click(within(form()).getByRole('radio', { name: 'UserB' }))
    await user.click(screen.getByRole('button', { name: 'Salvar despesa' }))
    await waitFor(() => expect(onSalvo).toHaveBeenCalled())
    expect(enviado(fetchMock)).toEqual({
      frequency: 'single',
      amount: 450000,
      date: '2026-12-16',
      name: 'Sofá',
      description: 'da sala',
      category_id: 'moveis',
      responsible_user_id: 'userB',
    })
  })

  it('fixa: mostra o chip do dia e manda frequency fixed', async () => {
    const { user, fetchMock, onSalvo } = montar({ 'POST /api/expenses': () => json(201, { count: 1 }) })
    await preencher(user)
    await user.click(within(form()).getByRole('radio', { name: 'Fixa' }))
    expect(within(form()).getByText('dia 16, todo mês')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Salvar despesa' }))
    await waitFor(() => expect(onSalvo).toHaveBeenCalled())
    expect(enviado(fetchMock)).toMatchObject({ frequency: 'fixed' })
    expect(enviado(fetchMock)).not.toHaveProperty('installments')
  })

  it('parcelada: "VALOR TOTAL", contador de 2 a 48, "10× de R$ 450,00" e o corpo com installments', async () => {
    const { user, fetchMock, onSalvo } = montar({ 'POST /api/expenses': () => json(201, { count: 10 }) })
    await preencher(user)
    await user.click(within(form()).getByRole('radio', { name: 'Parcelada' }))
    expect(within(form()).getByText('VALOR TOTAL')).toBeInTheDocument()
    expect(within(form()).getByText('O total é dividido entre elas')).toBeInTheDocument()
    expect(within(form()).getByLabelText('Data da 1ª parcela')).toHaveValue('2026-12-16')

    const menos = within(form()).getByRole('button', { name: 'Menos uma parcela' })
    const mais = within(form()).getByRole('button', { name: 'Mais uma parcela' })
    const parcelas = within(form()).getByTestId('parcelas')
    expect(parcelas).toHaveTextContent('2')
    expect(menos).toBeDisabled()
    for (let i = 0; i < 8; i++) await user.click(mais)
    expect(parcelas).toHaveTextContent('10')
    expect(within(form()).getByText(/10× de/)).toHaveTextContent('10× de R$ 450,00')

    await user.clear(within(form()).getByLabelText('Data da 1ª parcela'))
    await user.type(within(form()).getByLabelText('Data da 1ª parcela'), '2026-12-15')
    expect(within(form()).getByText('dia 15, todo mês')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Salvar despesa' }))
    await waitFor(() => expect(onSalvo).toHaveBeenCalled())
    expect(enviado(fetchMock)).toMatchObject({ frequency: 'installment', amount: 450000, installments: 10, date: '2026-12-15' })
  })

  it('o contador para em 48', async () => {
    const { user } = montar()
    await user.click(within(form()).getByRole('radio', { name: 'Parcelada' }))
    const mais = within(form()).getByRole('button', { name: 'Mais uma parcela' })
    for (let i = 0; i < 50; i++) if (!(mais as HTMLButtonElement).disabled) await user.click(mais)
    expect(within(form()).getByTestId('parcelas')).toHaveTextContent('48')
    expect(mais).toBeDisabled()
  })

  it('a categoria vem da folha empilhada, com a atual marcada', async () => {
    const { user } = montar()
    await escolherCategoria(user, 'Móveis')
    expect(screen.queryByRole('dialog', { name: 'Escolher categoria' })).not.toBeInTheDocument()
    expect(within(form()).getByRole('button', { name: /Categoria/ })).toHaveTextContent('Móveis')
    await user.click(within(form()).getByRole('button', { name: /Categoria/ }))
    const folha = screen.getByRole('dialog', { name: 'Escolher categoria' })
    expect(within(folha).getByRole('button', { name: 'Móveis' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(folha).getByRole('button', { name: 'Moradia' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('sem valor, nome e categoria: os erros aparecem no lugar e nada é enviado', async () => {
    const { user, fetchMock } = montar()
    await user.type(within(form()).getByLabelText('Nome'), '   ')
    await user.click(screen.getByRole('button', { name: 'Salvar despesa' }))
    expect(within(form()).getByText('Digite o valor.')).toBeInTheDocument()
    expect(within(form()).getByText('Dê um nome para a despesa.')).toBeInTheDocument()
    expect(within(form()).getByText('Escolha a categoria.')).toBeInTheDocument()
    expect(within(form()).getByLabelText('Nome')).toHaveAttribute('aria-invalid', 'true')
    expect(enviado(fetchMock)).toBeUndefined()
  })

  it('categoria excluída no meio do caminho: avisa, limpa a escolha e recarrega a lista', async () => {
    const { user, fetchMock } = montar({ 'POST /api/expenses': () => json(400, { error: 'invalid_category' }) })
    await preencher(user)
    await user.click(screen.getByRole('button', { name: 'Salvar despesa' }))
    expect(await within(form()).findByText('Essa categoria foi excluída. Escolha outra.')).toBeInTheDocument()
    expect(within(form()).getByRole('button', { name: /Categoria/ })).not.toHaveTextContent('Móveis')
    expect(fetchMock.mock.calls.filter(([url, init]) => String(url) === '/api/categories' && !init?.method)).toHaveLength(2)
  })

  it('falha do servidor: "Não deu para salvar. Tente de novo." e a folha continua aberta', async () => {
    const { user, onSalvo } = montar({ 'POST /api/expenses': () => json(500, {}) })
    await preencher(user)
    await user.click(screen.getByRole('button', { name: 'Salvar despesa' }))
    expect(await within(form()).findByText('Não deu para salvar. Tente de novo.')).toBeInTheDocument()
    expect(onSalvo).not.toHaveBeenCalled()
  })

  it('o Esc com a calculadora aberta fecha só a calculadora', async () => {
    const { user, onFechar } = montar()
    await user.click(within(form()).getByRole('button', { name: /Toque para calcular/ }))
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Calculadora' })).not.toBeInTheDocument()
    expect(onFechar).not.toHaveBeenCalled()
    expect(form()).toBeInTheDocument()
  })

  it('o valor da calculadora aparece no bloco', async () => {
    const { user } = montar()
    await digitarValor(user, ['1', '2', '00', 'Mais', '3', '3', '00'])
    expect(within(form()).getByRole('button', { name: /Toque para calcular/ })).toHaveTextContent('R$ 4.500,00')
  })
})

describe('EscolherCategoria sem categorias', () => {
  it('avisa e deixa criar ali mesmo', async () => {
    mockApi({ 'GET /api/categories': () => json(200, []) })
    render(<FormDespesa eu={userA} users={[userA, userB]} today="2026-12-16" onSalvo={vi.fn<() => void>()} onFechar={vi.fn<() => void>()} />)
    const user = userEvent.setup()
    await waitFor(() => expect(within(form()).getByRole('button', { name: /Categoria/ })).toBeEnabled())
    await user.click(within(form()).getByRole('button', { name: /Categoria/ }))
    const folha = await screen.findByRole('dialog', { name: 'Escolher categoria' })
    expect(within(folha).getByText('Nenhuma categoria ainda.')).toBeInTheDocument()
    expect(within(folha).getByRole('button', { name: 'Nova categoria' })).toBeInTheDocument()
  })

  it('erro ao carregar: avisa e tenta de novo', async () => {
    mockApi({ 'GET /api/categories': [() => json(500, {}), () => json(200, CATEGORIAS)] })
    render(<FormDespesa eu={userA} users={[userA, userB]} today="2026-12-16" onSalvo={vi.fn<() => void>()} onFechar={vi.fn<() => void>()} />)
    const user = userEvent.setup()
    await waitFor(() => expect(within(form()).getByRole('button', { name: /Categoria/ })).toBeEnabled())
    await user.click(within(form()).getByRole('button', { name: /Categoria/ }))
    const folha = screen.getByRole('dialog', { name: 'Escolher categoria' })
    expect(within(folha).getByText('Não deu para carregar as categorias.')).toBeInTheDocument()
    await user.click(within(folha).getByRole('button', { name: 'Tentar de novo' }))
    expect(await within(folha).findByRole('button', { name: 'Móveis' })).toBeInTheDocument()
  })
})

// feature 24: criar a categoria sem sair do lançamento
describe('FormDespesa: nova categoria', () => {
  const CARRO = { id: 'cat_x', name: 'Carro', color: '#7C9CFF', icon: 'house' }
  const criar = { 'POST /api/categories': () => json(201, { category: CARRO }) }
  const corpo = (fetchMock: ReturnType<typeof mockApi>, metodo: string, url: string) => {
    const chamada = fetchMock.mock.calls.find(([u, init]) => init?.method === metodo && String(u) === url)
    return chamada ? JSON.parse(String(chamada[1]!.body)) : undefined
  }

  async function criarCarro(user: ReturnType<typeof userEvent.setup>, dialogo: HTMLElement) {
    await user.click(within(dialogo).getByRole('button', { name: /Categoria/ }))
    await user.click(await within(await screen.findByRole('dialog', { name: 'Escolher categoria' })).findByRole('button', { name: 'Nova categoria' }))
    const nova = screen.getByRole('dialog', { name: 'Nova categoria' })
    await user.type(within(nova).getByLabelText('Nome'), 'Carro')
    await user.click(within(nova).getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(screen.getAllByRole('dialog')).toHaveLength(1))
  }

  it.each([
    ['despesa', '/api/expenses'],
    ['receita', '/api/incomes'],
  ] as const)('%s: a nova já vem escolhida, o que foi digitado fica e o lançamento vai com ela', async (tipo, url) => {
    const fetchMock = mockApi({ 'GET /api/categories': () => json(200, CATEGORIAS), ...criar, [`POST ${url}`]: () => json(201, { count: 1 }) })
    const onSalvo = vi.fn<() => void>()
    const onCategoriaNova = vi.fn<() => void>()
    render(<FormDespesa tipo={tipo} eu={userA} users={[userA, userB]} today="2026-12-16" onSalvo={onSalvo} onFechar={() => {}} onCategoriaNova={onCategoriaNova} />)
    const user = userEvent.setup()
    const f = screen.getByRole('dialog', { name: `Nova ${tipo}` })
    await user.click(within(f).getByRole('button', { name: /Toque para calcular/ }))
    const calc = screen.getByRole('dialog', { name: 'Calculadora' })
    for (const t of ['4', '5', '0']) await user.click(within(calc).getByRole('button', { name: t }))
    await user.click(within(calc).getByRole('button', { name: /^Usar R\$/ }))
    await user.type(within(f).getByLabelText('Nome'), 'Revisão')
    // com o erro na tela, escolher a nova também limpa
    await user.click(within(f).getByRole('button', { name: `Salvar ${tipo}` }))
    expect(within(f).getByText('Escolha a categoria.')).toBeInTheDocument()

    await criarCarro(user, f)
    expect(onCategoriaNova).toHaveBeenCalledOnce()
    expect(within(f).queryByText('Escolha a categoria.')).not.toBeInTheDocument()
    const campo = within(f).getByRole('button', { name: /Categoria.*Carro/ })
    expect(campo).toHaveFocus()
    expect(within(f).getByLabelText('Nome')).toHaveValue('Revisão')
    expect(within(f).getByRole('button', { name: /Toque para calcular/ })).toHaveTextContent('R$ 450,00')

    // reabrir: a nova está na lista, marcada, sem ler de novo
    await user.click(campo)
    const folha = screen.getByRole('dialog', { name: 'Escolher categoria' })
    expect(within(folha).getByRole('button', { name: 'Carro' })).toHaveAttribute('aria-pressed', 'true')
    expect(fetchMock.mock.calls.filter(([u, init]) => u === '/api/categories' && !init?.method)).toHaveLength(1)
    await user.keyboard('{Escape}')

    await user.click(within(f).getByRole('button', { name: `Salvar ${tipo}` }))
    await waitFor(() => expect(onSalvo).toHaveBeenCalled())
    expect(corpo(fetchMock, 'POST', url)).toMatchObject({ name: 'Revisão', amount: 45000, category_id: 'cat_x' })
  })

  it('ao editar também dá para criar', async () => {
    const luz: DespesaConta = {
      id: 'luz',
      name: 'Luz',
      description: '',
      date: '2026-12-10',
      frequency: 'single',
      category_id: 'moradia',
      amount: 21000,
      responsible_user_id: 'userB',
      status: 'pending',
      overdue: false,
      effective_user_id: 'userB',
      effective_amount: 21000,
    }
    const fetchMock = mockApi({ 'GET /api/categories': () => json(200, CATEGORIAS), ...criar, 'PUT /api/expenses': () => json(200, { expense: { ...luz, category_id: 'cat_x' } }) })
    const onSalvo = vi.fn<(despesa?: DespesaConta, categoria?: { id: string }) => void>()
    render(<FormDespesa eu={userA} users={[userA, userB]} today="2026-12-16" despesa={luz} onSalvo={onSalvo} onFechar={() => {}} />)
    const user = userEvent.setup()
    const f = screen.getByRole('dialog', { name: 'Editar despesa' })
    await within(f).findByRole('button', { name: /Categoria.*Moradia/ })
    await criarCarro(user, f)
    await user.click(within(f).getByRole('button', { name: 'Salvar alterações' }))
    await waitFor(() => expect(onSalvo).toHaveBeenCalled())
    expect(corpo(fetchMock, 'PUT', '/api/expenses')).toMatchObject({ id: 'luz', category_id: 'cat_x' })
    expect(onSalvo.mock.calls[0]![1]).toMatchObject({ id: 'cat_x', name: 'Carro' })
  })

  it('ao editar a receita também', async () => {
    const bico = { id: 'bico', name: 'Bico', description: '', date: '2026-12-10', frequency: 'single' as const, category_id: 'moradia', amount: 30000, responsible_user_id: 'userA' }
    const fetchMock = mockApi({ 'GET /api/categories': () => json(200, CATEGORIAS), ...criar, 'PUT /api/incomes': () => json(200, { income: { ...bico, category_id: 'cat_x' } }) })
    const onSalvo = vi.fn<() => void>()
    render(<FormDespesa tipo="receita" eu={userA} users={[userA, userB]} today="2026-12-16" despesa={bico} onSalvo={onSalvo} onFechar={() => {}} />)
    const user = userEvent.setup()
    const f = screen.getByRole('dialog', { name: 'Editar receita' })
    await within(f).findByRole('button', { name: /Categoria.*Moradia/ })
    await criarCarro(user, f)
    await user.click(within(f).getByRole('button', { name: 'Salvar alterações' }))
    await waitFor(() => expect(onSalvo).toHaveBeenCalled())
    expect(corpo(fetchMock, 'PUT', '/api/incomes')).toMatchObject({ id: 'bico', category_id: 'cat_x' })
  })
})

describe('FormDespesa em modo edição', () => {
  const LAZER = { id: 'lazer', name: 'Lazer', color: '#FFB86B', icon: 'clapperboard', count: 1 }
  const STREAMING: DespesaConta = {
    id: 'streaming@2026-12-18',
    name: 'Streaming',
    description: '',
    date: '2026-12-18',
    frequency: 'fixed' as const,
    category_id: 'lazer',
    amount: 5590,
    responsible_user_id: 'userA',
    status: 'pending' as const,
    overdue: false,
    effective_user_id: 'userA',
    effective_amount: 5590,
  }
  const SOFA = {
    ...STREAMING,
    id: 'sofa',
    name: 'Sofá',
    frequency: 'installment' as const,
    category_id: 'moveis',
    amount: 45000,
    date: '2026-12-15',
    installment: { n: 3, of: 10 },
  }
  const LUZ = {
    ...STREAMING,
    id: 'luz',
    name: 'Luz',
    frequency: 'single' as const,
    category_id: 'moradia',
    amount: 21000,
    date: '2026-12-10',
    responsible_user_id: 'userB',
  }

  function editar(d: DespesaConta, rotas: Rotas = {}) {
    const fetchMock = mockApi({
      'GET /api/categories': () => json(200, [...CATEGORIAS, LAZER]),
      'PUT /api/expenses': () => json(200, { expense: { ...d, name: 'Editada' } }),
      ...rotas,
    })
    const onSalvo = vi.fn<(despesa?: DespesaConta, categoria?: { id: string }) => void>()
    const onFechar = vi.fn<() => void>()
    const onDesatualizada = vi.fn<() => void>()
    render(
      <FormDespesa eu={userA} users={[userA, userB]} today="2026-12-16" despesa={d} onSalvo={onSalvo} onFechar={onFechar} onDesatualizada={onDesatualizada} />,
    )
    return { user: userEvent.setup(), fetchMock, onSalvo, onDesatualizada }
  }

  const edicao = () => screen.getByRole('dialog', { name: 'Editar despesa' })
  const enviadoPut = (fetchMock: ReturnType<typeof mockApi>) => {
    const chamada = fetchMock.mock.calls.find(([, init]) => init?.method === 'PUT')
    return chamada ? JSON.parse(String(chamada[1]!.body)) : undefined
  }

  it('vem preenchido, com a frequência só para leitura e "Salvar alterações"', async () => {
    editar(LUZ)
    const f = edicao()
    expect(within(f).getByRole('button', { name: /VALOR/ })).toHaveTextContent('R$ 210,00')
    expect(within(f).getByLabelText('Nome')).toHaveValue('Luz')
    expect(within(f).getByLabelText('Data')).toHaveValue('2026-12-10')
    expect(within(f).queryByRole('radio', { name: 'Fixa' })).not.toBeInTheDocument()
    expect(within(f).getByTestId('frequencia-travada')).toHaveTextContent('Única')
    expect(within(f).getByRole('radio', { name: /UserB/ })).toBeChecked()
    expect(await within(f).findByRole('button', { name: /Categoria.*Moradia/ })).toBeInTheDocument()
    expect(within(f).getByRole('button', { name: 'Salvar alterações' })).toBeInTheDocument()
  })

  it('única: salva direto, sem alcance', async () => {
    const { user, fetchMock, onSalvo } = editar(LUZ)
    await within(edicao()).findByRole('button', { name: /Categoria.*Moradia/ })
    await user.clear(within(edicao()).getByLabelText('Nome'))
    await user.type(within(edicao()).getByLabelText('Nome'), 'Energia')
    await user.click(within(edicao()).getByRole('button', { name: 'Salvar alterações' }))
    await waitFor(() => expect(onSalvo).toHaveBeenCalledTimes(1))
    expect(screen.queryByRole('dialog', { name: 'Salvar alterações?' })).not.toBeInTheDocument()
    expect(enviadoPut(fetchMock)).toEqual({
      id: 'luz',
      amount: 21000,
      date: '2026-12-10',
      name: 'Energia',
      description: '',
      category_id: 'moradia',
      responsible_user_id: 'userB',
    })
    expect(onSalvo.mock.calls[0]![0]).toMatchObject({ name: 'Editada' })
    expect(onSalvo.mock.calls[0]![1]).toMatchObject({ id: 'moradia' })
  })

  it('fixa (Alcance.png): pergunta onde aplicar, com "Só esta" marcada', async () => {
    const { user, fetchMock, onSalvo } = editar(STREAMING)
    await within(edicao()).findByRole('button', { name: /Categoria.*Lazer/ })
    await user.click(within(edicao()).getByRole('button', { name: 'Salvar alterações' }))
    const dialogo = screen.getByRole('dialog', { name: 'Salvar alterações?' })
    expect(dialogo).toHaveTextContent('“Streaming” é uma despesa fixa. Onde aplicar a mudança?')
    expect(within(dialogo).getByRole('radio', { name: /Só esta/ })).toBeChecked()
    expect(dialogo).toHaveTextContent('Muda apenas dezembro/2026.')
    expect(dialogo).toHaveTextContent('Dezembro em diante. As anteriores ficam como estão.')
    expect(enviadoPut(fetchMock)).toBeUndefined()

    await user.click(within(dialogo).getByRole('radio', { name: /Esta e as próximas/ }))
    await user.click(within(dialogo).getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(onSalvo).toHaveBeenCalledTimes(1))
    expect(enviadoPut(fetchMock)).toMatchObject({ id: 'streaming@2026-12-18', scope: 'this_and_following' })
  })

  it('parcelada: "VALOR DA PARCELA", sem o contador, e o alcance fala da parcela', async () => {
    const { user } = editar(SOFA)
    const f = edicao()
    expect(within(f).getByRole('button', { name: /VALOR DA PARCELA/ })).toHaveTextContent('R$ 450,00')
    expect(within(f).queryByTestId('parcelas')).not.toBeInTheDocument()
    expect(within(f).getByTestId('frequencia-travada')).toHaveTextContent('Parcelada · 3/10')
    await within(f).findByRole('button', { name: /Categoria.*Móveis/ })
    await user.click(within(f).getByRole('button', { name: 'Salvar alterações' }))
    const dialogo = screen.getByRole('dialog', { name: 'Salvar alterações?' })
    expect(dialogo).toHaveTextContent('“Sofá” é uma despesa parcelada. Onde aplicar a mudança?')
    expect(dialogo).toHaveTextContent('Muda apenas a parcela 3/10.')
    expect(dialogo).toHaveTextContent('Da parcela 3/10 em diante. As anteriores ficam como estão.')
  })

  it('categoria excluída no meio: o diálogo fecha e o formulário pede outra', async () => {
    const { user, onSalvo } = editar(STREAMING, { 'PUT /api/expenses': () => json(400, { error: 'invalid_category' }) })
    await within(edicao()).findByRole('button', { name: /Categoria.*Lazer/ })
    await user.click(within(edicao()).getByRole('button', { name: 'Salvar alterações' }))
    await user.click(within(screen.getByRole('dialog', { name: 'Salvar alterações?' })).getByRole('button', { name: 'Salvar' }))
    expect(await within(edicao()).findByText('Essa categoria foi excluída. Escolha outra.')).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: 'Salvar alterações?' })).not.toBeInTheDocument()
    expect(onSalvo).not.toHaveBeenCalled()
  })

  it('esta e as próximas com a data em outro mês: o formulário pede um dia do mesmo mês', async () => {
    const { user, onSalvo } = editar(STREAMING, { 'PUT /api/expenses': () => json(400, { error: 'date_outside_month' }) })
    await within(edicao()).findByRole('button', { name: /Categoria.*Lazer/ })
    await user.click(within(edicao()).getByRole('button', { name: 'Salvar alterações' }))
    await user.click(within(screen.getByRole('dialog', { name: 'Salvar alterações?' })).getByRole('button', { name: 'Salvar' }))
    expect(await within(edicao()).findByText('Para mudar esta e as próximas, escolha um dia do mesmo mês.')).toBeInTheDocument()
    expect(within(edicao()).getByLabelText('Data')).toHaveAttribute('aria-invalid', 'true')
    expect(onSalvo).not.toHaveBeenCalled()
  })

  it('409: avisa no formulário e pede a recarga de trás', async () => {
    const { user, onDesatualizada } = editar(LUZ, { 'PUT /api/expenses': () => json(409, { error: 'conflict' }) })
    await within(edicao()).findByRole('button', { name: /Categoria.*Moradia/ })
    await user.click(within(edicao()).getByRole('button', { name: 'Salvar alterações' }))
    expect(await within(edicao()).findByRole('alert')).toHaveTextContent('Essa despesa mudou enquanto você olhava. Feche e abra de novo.')
    expect(onDesatualizada).toHaveBeenCalledTimes(1)
  })
})

describe('FormDespesa de receita', () => {
  const SALARIO = {
    id: 'sal-A@2027-01-05',
    name: 'Salário',
    description: '',
    date: '2027-01-05',
    frequency: 'fixed' as const,
    category_id: 'salario',
    amount: 650000,
    responsible_user_id: 'userA',
  }
  const SALARIO_CAT = { id: 'salario', name: 'Salário', color: '#5BD6A0', icon: 'briefcase', count: 2 }
  const receita = (nome: string) => screen.getByRole('dialog', { name: nome })

  it('nova: "Nova receita", "quem recebe", manda para /incomes e avisa quem abriu', async () => {
    const fetchMock = mockApi({ 'GET /api/categories': () => json(200, [...CATEGORIAS, SALARIO_CAT]), 'POST /api/incomes': () => json(201, { count: 1 }) })
    const onSalvo = vi.fn<() => void>()
    render(<FormDespesa tipo="receita" eu={userA} users={[userA, userB]} today="2026-12-16" onSalvo={onSalvo} onFechar={() => {}} />)
    const user = userEvent.setup()
    const f = receita('Nova receita')
    expect(within(f).getByRole('group', { name: 'Responsável · quem recebe' })).toBeInTheDocument()
    await user.click(within(f).getByRole('button', { name: /Toque para calcular/ }))
    const calc = screen.getByRole('dialog', { name: 'Calculadora' })
    expect(calc).toHaveTextContent('Valor da receita')
    for (const t of ['3', '00']) await user.click(within(calc).getByRole('button', { name: t }))
    await user.click(within(calc).getByRole('button', { name: /^Usar R\$/ }))
    await user.type(within(f).getByLabelText('Nome'), 'Bico')
    await user.click(within(f).getByRole('button', { name: /Categoria/ }))
    await user.click(await within(await screen.findByRole('dialog', { name: 'Escolher categoria' })).findByRole('button', { name: 'Salário' }))
    await user.click(within(f).getByRole('button', { name: 'Salvar receita' }))
    await waitFor(() => expect(onSalvo).toHaveBeenCalled())
    expect(enviado(fetchMock)).toEqual({
      frequency: 'single',
      amount: 30000,
      date: '2026-12-16',
      name: 'Bico',
      description: '',
      category_id: 'salario',
      responsible_user_id: 'userA',
    })
  })

  it('sem nome: "Dê um nome para a receita."', async () => {
    mockApi({ 'GET /api/categories': () => json(200, CATEGORIAS) })
    render(<FormDespesa tipo="receita" eu={userA} users={[userA, userB]} today="2026-12-16" onSalvo={() => {}} onFechar={() => {}} />)
    await userEvent.setup().click(screen.getByRole('button', { name: 'Salvar receita' }))
    expect(within(receita('Nova receita')).getByText('Dê um nome para a receita.')).toBeInTheDocument()
  })

  function editarReceita(rotas: Rotas = {}) {
    const fetchMock = mockApi({
      'GET /api/categories': () => json(200, [...CATEGORIAS, SALARIO_CAT]),
      'PUT /api/incomes': () => json(200, { income: { ...SALARIO, id: 'novo@2027-01-05', amount: 700000 } }),
      ...rotas,
    })
    const onSalvo = vi.fn<(despesa?: DespesaConta, categoria?: { id: string }) => void>()
    const onExcluir = vi.fn<() => void>()
    const onFechar = vi.fn<() => void>()
    const onDesatualizada = vi.fn<() => void>()
    render(
      <FormDespesa
        tipo="receita"
        eu={userA}
        users={[userA, userB]}
        today="2026-12-16"
        despesa={SALARIO}
        onSalvo={onSalvo}
        onExcluir={onExcluir}
        onFechar={onFechar}
        onDesatualizada={onDesatualizada}
      />,
    )
    return { user: userEvent.setup(), fetchMock, onSalvo, onExcluir, onFechar, onDesatualizada }
  }

  it('editar: "Editar receita", lixeira e fechar no cabeçalho, alcance fala da receita, PUT em /incomes', async () => {
    const { user, fetchMock, onSalvo, onExcluir, onFechar } = editarReceita()
    const f = receita('Editar receita')
    await within(f).findByRole('button', { name: /Categoria.*Salário/ })
    await user.click(within(f).getByRole('button', { name: 'Excluir' }))
    expect(onExcluir).toHaveBeenCalled()
    await user.click(within(f).getByRole('button', { name: 'Fechar' }))
    expect(onFechar).toHaveBeenCalled()

    await user.click(within(f).getByRole('button', { name: 'Salvar alterações' }))
    const dialogo = screen.getByRole('dialog', { name: 'Salvar alterações?' })
    expect(dialogo).toHaveTextContent('“Salário” é uma receita fixa. Onde aplicar a mudança?')
    await user.click(within(dialogo).getByRole('radio', { name: /Esta e as próximas/ }))
    await user.click(within(dialogo).getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(onSalvo).toHaveBeenCalled())
    const put = fetchMock.mock.calls.find(([, init]) => init?.method === 'PUT')!
    expect(JSON.parse(String(put[1]!.body))).toMatchObject({ id: 'sal-A@2027-01-05', scope: 'this_and_following', amount: 650000 })
    expect(onSalvo.mock.calls[0]![0]).toBeUndefined()
  })

  it('editar com 404: "Essa receita não existe mais." e a recarga de trás', async () => {
    const { user, onDesatualizada } = editarReceita({ 'PUT /api/incomes': () => json(404, { error: 'not_found' }) })
    const f = receita('Editar receita')
    await within(f).findByRole('button', { name: /Categoria.*Salário/ })
    await user.click(within(f).getByRole('button', { name: 'Salvar alterações' }))
    await user.click(within(screen.getByRole('dialog', { name: 'Salvar alterações?' })).getByRole('button', { name: 'Salvar' }))
    expect(await within(f).findByText('Essa receita não existe mais.')).toBeInTheDocument()
    expect(onDesatualizada).toHaveBeenCalled()
  })
})
