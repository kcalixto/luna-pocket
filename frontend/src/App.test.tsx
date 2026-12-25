import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useEffect } from 'react'
import { MemoryRouter, useLocation } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import App from './App'
import { json, mockApi } from './test-api'

const userA = { id: 'userA', name: 'UserA', color: '#8E7CFF' }
const userB = { id: 'userB', name: 'UserB', color: '#F28DB2' }
const meA = { user: userA, users: [userA, userB], today: '2026-12-16' }

// o que a Home busca (o mês do card, contas a pagar e categorias); cada teste pode trocar
const HOME = {
  'GET /api/month?month=2026-12': () => json(200, { month: '2026-12', expenses: [], incomes: [] }),
  'GET /api/month?month=2027-01': () => json(200, { month: '2027-01', expenses: [], incomes: [] }),
  'GET /api/bills?month=2026-12': () => json(200, []),
  'GET /api/bills?month=2027-01': () => json(200, []),
  // a Gestão (13): as contas dos dois
  'GET /api/bills?month=2026-12&user=all': () => json(200, []),
  'GET /api/bills?month=2027-01&user=all': () => json(200, []),
  'GET /api/categories': () => json(200, []),
  'GET /api/balance': () => json(200, { balance: 83740 }),
}

let caminho = ''
function Localizacao() {
  const { pathname } = useLocation()
  useEffect(() => {
    caminho = pathname
  }, [pathname])
  return null
}

function abrir(rota = '/') {
  return render(
    <MemoryRouter initialEntries={[rota]}>
      <App />
      <Localizacao />
    </MemoryRouter>,
  )
}

const abas = () => screen.getByRole('navigation', { name: 'Abas' })

const leiturasDoMe = () => vi.mocked(fetch).mock.calls.filter(([url, init]) => url === '/api/me' && !init?.method).length

// Volta ao app. O ouvinte de visibilitychange nasce num efeito depois da
// primeira tela: o evento se repete até o /api/me sair de novo, senão o
// teste corre contra o efeito.
async function voltarAoApp() {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
  const antes = leiturasDoMe()
  await waitFor(() => {
    if (leiturasDoMe() === antes) document.dispatchEvent(new Event('visibilitychange'))
    expect(leiturasDoMe()).toBeGreaterThan(antes)
  })
}

describe('App: entrada', () => {
  it('enquanto pergunta quem está dentro, mostra o carregando', () => {
    mockApi({ ...HOME, 'GET /api/me': () => new Promise<Response>(() => {}) })
    abrir()
    expect(screen.getByRole('status', { name: 'Carregando' })).toBeInTheDocument()
  })

  it('sem sessão mostra o Login, sem aviso, e apaga o último estado salvo no aparelho', async () => {
    const apagar = vi.fn<(nome: string) => Promise<boolean>>(() => Promise.resolve(true))
    vi.stubGlobal('caches', { delete: apagar })
    mockApi({ ...HOME, 'GET /api/me': () => json(401, { error: 'unauthorized' }) })
    abrir()
    expect(await screen.findByLabelText('Sua senha')).toBeInTheDocument()
    expect(screen.queryByText(/Sem conexão/)).not.toBeInTheDocument()
    expect(apagar).toHaveBeenCalledWith('luna-api')
  })

  it('sem conexão ao abrir mostra o Login', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(() => Promise.reject(new TypeError('Failed to fetch'))),
    )
    abrir()
    expect(await screen.findByLabelText('Sua senha')).toBeInTheDocument()
    expect(screen.getByText('Sem conexão. Tente de novo quando a internet voltar.')).toBeInTheDocument()
  })

  it('com sessão, abrir / mostra a Home de quem está logado', async () => {
    mockApi({ ...HOME, 'GET /api/me': () => json(200, meA) })
    abrir()
    expect(await screen.findByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page')
    expect(caminho).toBe('/')
    const seletor = await screen.findByRole('group', { name: 'Home de' })
    expect(within(seletor).getByRole('button', { name: /· você$/ })).toHaveAttribute('aria-pressed', 'true')
  })

  it('entra pelo Login e cai na Home do mês atual', async () => {
    mockApi({ ...HOME, 'GET /api/me': [() => json(401, { error: 'unauthorized' }), () => json(200, meA)], 'POST /api/login': () => json(200, { user: userA }) })
    abrir()
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText('Sua senha'), 'lua-cheia-1')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('button', { name: 'Dezembro 2026' })).toBeInTheDocument()
  })
})

describe('App: casca', () => {
  it('Histórico (18): o botão da Gestão abre /gestao/historico com a aba Gestão acesa; o voltar volta', async () => {
    mockApi({ ...HOME, 'GET /api/me': () => json(200, meA), 'GET /api/history': () => json(200, { items: [], expenses: {}, withdrawals: {}, next_cursor: '' }) })
    abrir('/gestao')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('link', { name: 'Histórico' }))
    expect(caminho).toBe('/gestao/historico')
    expect(screen.getByRole('heading', { level: 1, name: /Histórico/ })).toBeInTheDocument()
    expect(within(abas()).getByRole('link', { name: 'Gestão' })).toHaveAttribute('aria-current', 'page')
    expect(await screen.findByText('Nenhuma transação ainda.')).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Voltar para a Gestão' }))
    expect(caminho).toBe('/gestao')
  })

  it('as abas mudam a URL e marcam a ativa', async () => {
    mockApi({ ...HOME, 'GET /api/me': () => json(200, meA) })
    abrir()
    const user = userEvent.setup()
    await user.click(await within(await screen.findByRole('navigation', { name: 'Abas' })).findByRole('link', { name: 'Gestão' }))
    expect(caminho).toBe('/gestao')
    expect(within(abas()).getByRole('link', { name: 'Gestão' })).toHaveAttribute('aria-current', 'page')
    expect(within(abas()).getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current')
    expect(screen.getByRole('heading', { level: 1, name: /Gestão/ })).toBeInTheDocument()

    await user.click(within(abas()).getByRole('link', { name: 'Gráficos' }))
    expect(caminho).toBe('/graficos')
    await user.click(within(abas()).getByRole('link', { name: 'Ajustes' }))
    expect(caminho).toBe('/ajustes')
    await user.click(within(abas()).getByRole('link', { name: 'Home' }))
    expect(caminho).toBe('/')
  })

  it('a pílula de saldo da Home mostra R$ 837,40 e abre a Gestão', async () => {
    mockApi({ ...HOME, 'GET /api/me': () => json(200, meA) })
    abrir()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('link', { name: 'Saldo R$\u00a0837,40' }))
    expect(caminho).toBe('/gestao')
    expect(await screen.findByRole('region', { name: 'Saldo reservado · conta conjunta' })).toBeInTheDocument()
  })

  it('restituir pela Gestão: a pílula da Home relê o saldo ao voltar', async () => {
    let atual = 83740
    const farmacia = {
      id: 'farmacia',
      date: '2026-12-02',
      name: 'Farmácia',
      description: '',
      category_id: 'saude',
      amount: 20000,
      responsible_user_id: 'userA',
      repaid: 15000,
      remaining: 5000,
      repayments: [{ amount: 15000, date: '2026-12-09' }],
    }
    mockApi({
      ...HOME,
      'GET /api/me': () => json(200, meA),
      'GET /api/balance': () => json(200, { balance: atual }),
      'GET /api/month?month=2026-12': () => json(200, { month: '2026-12', expenses: [], incomes: [], withdrawals: [farmacia], balance: atual }),
      'GET /api/bills?month=2026-12&user=all': () => json(200, atual === 83740 ? [{ kind: 'withdrawal', withdrawal: farmacia }] : []),
      'POST /api/withdrawals/repay': () => {
        atual = 88740
        return json(200, { withdrawal: { ...farmacia, repaid: 20000, remaining: 0 } })
      },
    })
    abrir('/gestao')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Restituir Farmácia' }))
    await user.click(within(screen.getByRole('dialog', { name: 'Restituir saque' })).getByRole('button', { name: /^Restituir R\$/ }))
    await waitFor(() => expect(screen.getByTestId('saldo')).toHaveTextContent('R$ 887,40'))
    await user.click(within(abas()).getByRole('link', { name: 'Home' }))
    expect(await screen.findByRole('link', { name: 'Saldo R$\u00a0887,40' })).toBeInTheDocument()
  })

  it('a home de UserB não fica: trocar de aba e voltar abre a minha', async () => {
    mockApi({ ...HOME, 'GET /api/bills?month=2026-12&user=userB': () => json(200, []), 'GET /api/me': () => json(200, meA) })
    abrir()
    const user = userEvent.setup()
    await user.click(within(await screen.findByRole('group', { name: 'Home de' })).getByRole('button', { name: 'UserB' }))
    expect(screen.getByRole('region', { name: 'Você está vendo a home de UserB' })).toBeInTheDocument()
    await user.click(within(abas()).getByRole('link', { name: 'Gestão' }))
    await user.click(within(abas()).getByRole('link', { name: 'Home' }))
    expect(within(await screen.findByRole('group', { name: 'Home de' })).getByRole('button', { name: 'UserA · você' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByRole('region', { name: /Você está vendo/ })).not.toBeInTheDocument()
  })

  it('restituir pela lista da Home: a pílula relê o saldo (R$ 837,40 → R$ 887,40)', async () => {
    let atual = 83740
    const farmacia = {
      id: 'farmacia',
      date: '2026-12-02',
      name: 'Farmácia',
      description: '',
      category_id: 'saude',
      amount: 20000,
      responsible_user_id: 'userA',
      repaid: 15000,
      remaining: 5000,
      repayments: [{ amount: 15000, date: '2026-12-09' }],
    }
    mockApi({
      ...HOME,
      'GET /api/me': () => json(200, meA),
      'GET /api/balance': () => json(200, { balance: atual }),
      'GET /api/bills?month=2026-12': () => json(200, [{ kind: 'withdrawal', withdrawal: farmacia }]),
      'POST /api/withdrawals/repay': () => {
        atual = 88740
        return json(200, { withdrawal: { ...farmacia, repaid: 20000, remaining: 0 } })
      },
    })
    abrir()
    const user = userEvent.setup()
    await screen.findByRole('link', { name: 'Saldo R$\u00a0837,40' })
    await user.click(await screen.findByRole('button', { name: 'Restituir Farmácia' }))
    await user.click(within(screen.getByRole('dialog', { name: 'Restituir saque' })).getByRole('button', { name: /^Restituir R\$/ }))
    expect(await screen.findByRole('link', { name: 'Saldo R$\u00a0887,40' })).toBeInTheDocument()
  })

  it('o modo seleção da Home (feature 22) esconde o "+"; sair, ou ir para outra aba, o traz de volta', async () => {
    const farmacia = {
      id: 'farmacia',
      date: '2026-12-02',
      name: 'Farmácia',
      description: '',
      category_id: 'saude',
      amount: 20000,
      responsible_user_id: 'userA',
      repaid: 15000,
      remaining: 5000,
      repayments: [{ amount: 15000, date: '2026-12-09' }],
    }
    mockApi({ ...HOME, 'GET /api/me': () => json(200, meA), 'GET /api/bills?month=2026-12': () => json(200, [{ kind: 'withdrawal', withdrawal: farmacia }]) })
    abrir()
    const user = userEvent.setup()
    fireEvent.contextMenu(await screen.findByRole('button', { name: /^Farmácia:/ }))
    expect(within(abas()).queryByRole('button', { name: 'Novo lançamento' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Sair da seleção' }))
    expect(within(abas()).getByRole('button', { name: 'Novo lançamento' })).toBeInTheDocument()
    fireEvent.contextMenu(screen.getByRole('button', { name: /^Farmácia:/ }))
    await user.click(within(abas()).getByRole('link', { name: 'Gestão' }))
    await waitFor(() => expect(caminho).toBe('/gestao'))
    expect(within(abas()).getByRole('button', { name: 'Novo lançamento' })).toBeInTheDocument()
  })

  it('Despesas (23) pela Home: "A pagar" abre /despesas com a aba Home acesa; o voltar volta', async () => {
    mockApi({ ...HOME, 'GET /api/me': () => json(200, meA) })
    abrir()
    const user = userEvent.setup()
    await user.click(await within(await screen.findByRole('region', { name: 'Resumo do mês' })).findByRole('link', { name: /^A pagar/ }))
    await waitFor(() => expect(caminho).toBe('/despesas'))
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Luna · Despesas')
    expect(within(abas()).getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page')
    expect(await screen.findByText('Nada lançado em dezembro.')).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Voltar para a Home' }))
    await waitFor(() => expect(caminho).toBe('/'))
  })

  it('Despesas (23) da home da UserB: mostra a UserB, e voltar cai na home dela; trocar de aba ainda abre a minha', async () => {
    const agua = {
      id: 'agua',
      name: 'Água',
      description: '',
      date: '2026-12-22',
      frequency: 'single',
      category_id: 'contas',
      amount: 9500,
      responsible_user_id: 'userB',
      status: 'pending',
      overdue: false,
      effective_user_id: 'userB',
      effective_amount: 9500,
    }
    mockApi({
      ...HOME,
      'GET /api/me': () => json(200, meA),
      'GET /api/month?month=2026-12': () => json(200, { month: '2026-12', expenses: [agua], incomes: [] }),
      'GET /api/bills?month=2026-12&user=userB': () => json(200, [{ kind: 'expense', expense: agua }]),
    })
    abrir()
    const user = userEvent.setup()
    await user.click(within(await screen.findByRole('group', { name: 'Home de' })).getByRole('button', { name: 'UserB' }))
    await user.click(await within(screen.getByRole('region', { name: 'Resumo do mês' })).findByRole('link', { name: /^A pagar/ }))
    await waitFor(() => expect(caminho).toBe('/despesas'))
    expect(await screen.findByText(/^1 lançamento · R\$\s95,00$/)).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Voltar para a Home' }))
    expect(await screen.findByRole('region', { name: 'Você está vendo a home de UserB' })).toBeInTheDocument()
    await user.click(within(abas()).getByRole('link', { name: 'Gestão' }))
    await user.click(within(abas()).getByRole('link', { name: 'Home' }))
    expect(within(await screen.findByRole('group', { name: 'Home de' })).getByRole('button', { name: 'UserA · você' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('Despesas (23) pela Gestão: a linha Despesas abre /gestao/despesas com a aba Gestão acesa; a linha Saques, já em Saques', async () => {
    mockApi({ ...HOME, 'GET /api/me': () => json(200, meA) })
    abrir('/gestao')
    const user = userEvent.setup()
    const totais = await screen.findByRole('list', { name: 'Totais do mês' })
    await user.click(within(totais).getByRole('link', { name: /^Despesas/ }))
    await waitFor(() => expect(caminho).toBe('/gestao/despesas'))
    expect(within(abas()).getByRole('link', { name: 'Gestão' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('button', { name: /^Tipo Tudo/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Pessoa Todos/ })).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Voltar para a Gestão' }))
    await user.click(within(await screen.findByRole('list', { name: 'Totais do mês' })).getByRole('link', { name: /^Saques/ }))
    expect(await screen.findByRole('button', { name: /^Tipo Saques/ })).toBeInTheDocument()
  })

  it('o modo seleção da tela de Despesas (23) também esconde o "+"', async () => {
    const farmacia = {
      id: 'farmacia',
      date: '2026-12-02',
      name: 'Farmácia',
      description: '',
      category_id: 'saude',
      amount: 20000,
      responsible_user_id: 'userA',
      repaid: 15000,
      remaining: 5000,
      repayments: [{ amount: 15000, date: '2026-12-09' }],
    }
    mockApi({ ...HOME, 'GET /api/me': () => json(200, meA), 'GET /api/month?month=2026-12': () => json(200, { month: '2026-12', expenses: [], incomes: [], withdrawals: [farmacia] }) })
    abrir('/gestao/despesas')
    const user = userEvent.setup()
    fireEvent.contextMenu(await screen.findByRole('button', { name: /^Farmácia:/ }))
    expect(within(abas()).queryByRole('button', { name: 'Novo lançamento' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Sair da seleção' }))
    expect(within(abas()).getByRole('button', { name: 'Novo lançamento' })).toBeInTheDocument()
  })

  it('sem conexão: a faixa avisa que é o último estado salvo; quando a conexão volta, a tela relê e a faixa some', async () => {
    const fetchMock = mockApi({ ...HOME, 'GET /api/me': () => json(200, meA) })
    abrir()
    const leiturasDoMes = () => fetchMock.mock.calls.filter(([u]) => String(u) === '/api/month?month=2026-12').length
    await waitFor(() => expect(leiturasDoMes()).toBeGreaterThan(0))
    const antes = leiturasDoMes()
    const onLine = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    act(() => {
      window.dispatchEvent(new Event('offline'))
    })
    expect(screen.getByText('Sem conexão · mostrando o último estado salvo.')).toBeInTheDocument()
    onLine.mockReturnValue(true)
    act(() => {
      window.dispatchEvent(new Event('online'))
    })
    await waitFor(() => expect(leiturasDoMes()).toBeGreaterThan(antes))
    expect(screen.queryByText('Sem conexão · mostrando o último estado salvo.')).not.toBeInTheDocument()
  })

  it('uma leitura servida do cache (x-luna-cache: hit) mostra a faixa de sem conexão', async () => {
    // offline, todas as leituras vêm do cache do service worker
    const doCache = (resposta: () => Response | Promise<Response>) => async () => {
      const r = await resposta()
      r.headers.set('x-luna-cache', 'hit')
      return r
    }
    const rotas: Record<string, () => Response | Promise<Response>> = { ...HOME, 'GET /api/me': () => json(200, meA) }
    mockApi(Object.fromEntries(Object.entries(rotas).map(([k, f]) => [k, doCache(f)])))
    abrir()
    expect(await screen.findByText('Sem conexão · mostrando o último estado salvo.')).toBeInTheDocument()
  })

  it('sair em Ajustes apaga o último estado salvo (no logout e de novo ao voltar ao Login)', async () => {
    const apagar = vi.fn<(nome: string) => Promise<boolean>>(() => Promise.resolve(true))
    vi.stubGlobal('caches', { delete: apagar })
    mockApi({ ...HOME, 'GET /api/me': () => json(200, meA), 'POST /api/logout': () => new Response(null, { status: 204 }) })
    abrir('/ajustes')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Sair' }))
    expect(await screen.findByLabelText('Sua senha')).toBeInTheDocument()
    await waitFor(() => expect(apagar.mock.calls.filter(([n]) => n === 'luna-api').length).toBeGreaterThanOrEqual(2))
  })

  it('a aba Gráficos abre com as despesas do mês', async () => {
    mockApi({ ...HOME, 'GET /api/me': () => json(200, meA) })
    abrir()
    const user = userEvent.setup()
    await user.click(await within(await screen.findByRole('navigation', { name: 'Abas' })).findByRole('link', { name: 'Gráficos' }))
    expect(caminho).toBe('/graficos')
    expect(await screen.findByRole('button', { name: 'Despesas' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Nada lançado em dezembro.')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: '% da renda' })).toBeInTheDocument()

    // sair da aba zera os filtros
    await user.click(screen.getByRole('button', { name: /^Status Todos/ }))
    await user.click(within(screen.getByRole('dialog', { name: 'Status' })).getByRole('button', { name: 'Paga' }))
    expect(await screen.findByRole('button', { name: /^Status Paga/ })).toBeInTheDocument()
    await user.click(within(abas()).getByRole('link', { name: 'Home' }))
    await user.click(within(abas()).getByRole('link', { name: 'Gráficos' }))
    expect(await screen.findByRole('button', { name: /^Status Todos/ })).toBeInTheDocument()
  })

  it('abrir /gestao direto mostra a Gestão, com os dois avatares', async () => {
    mockApi({ ...HOME, 'GET /api/me': () => json(200, meA) })
    abrir('/gestao')
    expect(await screen.findByRole('heading', { level: 1, name: /Gestão/ })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'UserA' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'UserB' })).toBeInTheDocument()
  })

  it('rota desconhecida vai para a Home', async () => {
    mockApi({ ...HOME, 'GET /api/me': () => json(200, meA) })
    abrir('/nao-existe')
    await waitFor(() => expect(caminho).toBe('/'))
    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page')
  })

  it('o mês escolhido é o mesmo em todas as abas, e o nome volta ao mês atual', async () => {
    mockApi({ ...HOME, 'GET /api/me': () => json(200, meA) })
    abrir()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Próximo mês' }))
    expect(screen.getByRole('button', { name: 'Janeiro 2027' })).toBeInTheDocument()

    await user.click(within(abas()).getByRole('link', { name: 'Gráficos' }))
    expect(screen.getByRole('button', { name: 'Janeiro 2027' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Janeiro 2027' }))
    expect(screen.getByRole('button', { name: 'Dezembro 2026' })).toBeInTheDocument()
  })

  it('o "+" abre Novo lançamento com as três opções; fecha e devolve o foco', async () => {
    mockApi({ ...HOME, 'GET /api/me': () => json(200, meA) })
    abrir('/graficos')
    const user = userEvent.setup()
    const mais = await screen.findByRole('button', { name: 'Novo lançamento' })
    await user.click(mais)
    const folha = screen.getByRole('dialog', { name: 'Novo lançamento' })
    for (const opcao of ['Despesa', 'Receita', 'Saque']) {
      expect(within(folha).getByRole('button', { name: new RegExp(opcao) })).toBeInTheDocument()
    }
    expect(within(folha).getByText('Uma conta da casa: única, fixa ou parcelada.')).toBeInTheDocument()
    expect(within(folha).getByText('Renda de referência. Não mexe no saldo.')).toBeInTheDocument()
    expect(within(folha).getByText('Tirar do saldo por um tempo, para devolver depois.')).toBeInTheDocument()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(mais).toHaveFocus()
  })

  it('"+" → Saque abre "Novo saque"; salvar fecha e recarrega a Home', async () => {
    const saude = { id: 'saude', name: 'Saúde', color: '#5FD4C4', icon: 'heart-pulse', count: 0 }
    const novo = {
      id: 'novo',
      date: '2026-12-16',
      name: 'Mercado',
      description: '',
      category_id: 'saude',
      amount: 20000,
      responsible_user_id: 'userA',
      repaid: 0,
      remaining: 20000,
      repayments: [],
    }
    const fetchMock = mockApi({
      ...HOME,
      'GET /api/me': () => json(200, meA),
      'GET /api/categories': () => json(200, [saude]),
      'GET /api/balance': () => json(200, { balance: 83740 }),
      'POST /api/withdrawals': () => json(201, { withdrawal: novo }),
      'GET /api/bills?month=2026-12': [() => json(200, []), () => json(200, [{ kind: 'withdrawal', withdrawal: novo }])],
    })
    abrir()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Novo lançamento' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Saque/ }))
    const form = await screen.findByRole('dialog', { name: 'Novo saque' })
    await user.click(within(form).getByRole('button', { name: /Toque para calcular/ }))
    await user.keyboard('200')
    await user.click(screen.getByRole('button', { name: /^Usar R\$/ }))
    await user.type(within(form).getByLabelText('Nome'), 'Mercado')
    await user.click(within(form).getByRole('button', { name: /Categoria/ }))
    await user.click(await within(screen.getByRole('dialog', { name: 'Escolher categoria' })).findByRole('button', { name: 'Saúde' }))
    await user.click(within(form).getByRole('button', { name: 'Salvar saque' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')!
    expect(post[0]).toBe('/api/withdrawals')
    expect(await screen.findByRole('button', { name: 'Restituir Mercado' })).toBeInTheDocument()
  })

  it('"+" → Receita abre "Nova receita" e salva em /incomes', async () => {
    const salario = { id: 'salario', name: 'Salário', color: '#5BD6A0', icon: 'briefcase', count: 0 }
    const fetchMock = mockApi({
      ...HOME,
      'GET /api/me': () => json(200, meA),
      'GET /api/categories': () => json(200, [salario]),
      'POST /api/incomes': () => json(201, { count: 1 }),
      'GET /api/month?month=2026-12': [
        () => json(200, { month: '2026-12', expenses: [], incomes: [] }),
        () =>
          json(200, {
            month: '2026-12',
            expenses: [],
            incomes: [
              {
                id: 'b',
                name: 'Bico',
                description: '',
                date: '2026-12-16',
                frequency: 'single',
                category_id: 'salario',
                amount: 30000,
                responsible_user_id: 'userA',
              },
            ],
          }),
      ],
    })
    abrir()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Novo lançamento' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Receita/ }))
    const form = await screen.findByRole('dialog', { name: 'Nova receita' })
    await user.click(within(form).getByRole('button', { name: /Toque para calcular/ }))
    await user.keyboard('300')
    await user.click(screen.getByRole('button', { name: /^Usar R\$/ }))
    await user.type(within(form).getByLabelText('Nome'), 'Bico')
    await user.click(within(form).getByRole('button', { name: /Categoria/ }))
    await user.click(await within(screen.getByRole('dialog', { name: 'Escolher categoria' })).findByRole('button', { name: 'Salário' }))
    await user.click(within(form).getByRole('button', { name: 'Salvar receita' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')!
    expect(post[0]).toBe('/api/incomes')
    expect(JSON.parse(String(post[1]!.body))).toMatchObject({ amount: 30000, name: 'Bico', category_id: 'salario', frequency: 'single' })
    // o card da Home recarrega com a receita nova
    await waitFor(() => expect(within(screen.getByRole('region', { name: 'Resumo do mês' })).getByTestId('a-receber')).toHaveTextContent('R$ 300,00'))
    expect(fetchMock.mock.calls.filter(([u]) => String(u) === '/api/month?month=2026-12')).toHaveLength(2)
  })

  it('"+" → Despesa abre o formulário; salvar fecha e recarrega as contas da Home', async () => {
    const luz = {
      kind: 'expense',
      expense: {
        id: 'e1',
        name: 'Luz',
        description: '',
        date: '2026-12-18',
        frequency: 'single',
        category_id: 'contas',
        amount: 21000,
        responsible_user_id: 'userA',
        status: 'pending',
        overdue: false,
        effective_user_id: 'userA',
        effective_amount: 21000,
      },
    }
    const contas = { id: 'contas', name: 'Contas da casa', color: '#4FC3D9', icon: 'lightbulb', count: 0 }
    const fetchMock = mockApi({
      ...HOME,
      'GET /api/me': () => json(200, meA),
      'GET /api/categories': () => json(200, [contas]),
      'GET /api/bills?month=2026-12': [() => json(200, []), () => json(200, [luz])],
      'POST /api/expenses': () => json(201, { count: 1 }),
    })
    abrir()
    const user = userEvent.setup()
    expect(await screen.findByText('Nada lançado em dezembro.')).toBeInTheDocument()
    await user.click(within(abas()).getByRole('button', { name: 'Novo lançamento' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Despesa/ }))
    const form = await screen.findByRole('dialog', { name: 'Nova despesa' })
    expect(screen.queryByRole('dialog', { name: 'Novo lançamento' })).not.toBeInTheDocument()

    await user.click(within(form).getByRole('button', { name: /Toque para calcular/ }))
    await user.keyboard('210')
    await user.click(screen.getByRole('button', { name: /^Usar R\$/ }))
    await user.type(within(form).getByLabelText('Nome'), 'Luz')
    await user.click(within(form).getByRole('button', { name: /Categoria/ }))
    await user.click(await within(screen.getByRole('dialog', { name: 'Escolher categoria' })).findByRole('button', { name: 'Contas da casa' }))
    await user.click(within(form).getByRole('button', { name: 'Salvar despesa' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(await screen.findByRole('heading', { name: 'Contas a pagar · 1' })).toBeInTheDocument()
    expect(screen.getByText('Pendente · vence 18/12', { exact: false })).toBeInTheDocument()
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')!
    expect(JSON.parse(String(post[1]!.body))).toMatchObject({ amount: 21000, name: 'Luz', category_id: 'contas', responsible_user_id: 'userA' })
  })

  it('em Ajustes, a categoria criada pelo "+" aparece na lista mesmo cancelando o lançamento; salvar atualiza a contagem (24)', async () => {
    const contas = { id: 'contas', name: 'Contas da casa', color: '#4FC3D9', icon: 'lightbulb', count: 2 }
    const carro = { id: 'cat_x', name: 'Carro', color: '#7C9CFF', icon: 'house' }
    let lista = [contas]
    mockApi({
      ...HOME,
      'GET /api/me': () => json(200, meA),
      'GET /api/categories': () => json(200, lista),
      'POST /api/categories': () => {
        lista = [...lista, { ...carro, count: 0 }]
        return json(201, { category: carro })
      },
      'POST /api/expenses': () => {
        lista = lista.map((c) => (c.id === 'cat_x' ? { ...c, count: 1 } : c))
        return json(201, { count: 1 })
      },
    })
    abrir('/ajustes')
    const user = userEvent.setup()
    expect(await screen.findByRole('heading', { name: 'Categorias · 1' })).toBeInTheDocument()

    async function novaDespesa() {
      await user.click(within(abas()).getByRole('button', { name: 'Novo lançamento' }))
      await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Despesa/ }))
      const form = await screen.findByRole('dialog', { name: 'Nova despesa' })
      await user.click(within(form).getByRole('button', { name: /Categoria/ }))
      return form
    }

    let form = await novaDespesa()
    await user.click(await within(screen.getByRole('dialog', { name: 'Escolher categoria' })).findByRole('button', { name: 'Nova categoria' }))
    const nova = screen.getByRole('dialog', { name: 'Nova categoria' })
    await user.type(within(nova).getByLabelText('Nome'), 'Carro')
    await user.click(within(nova).getByRole('button', { name: 'Salvar' }))
    await within(form).findByRole('button', { name: /Categoria.*Carro/ })
    await user.click(within(form).getByRole('button', { name: 'Fechar' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Carro, Nenhum lançamento' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Categorias · 2' })).toBeInTheDocument()

    form = await novaDespesa()
    await user.click(await within(screen.getByRole('dialog', { name: 'Escolher categoria' })).findByRole('button', { name: 'Carro' }))
    await user.click(within(form).getByRole('button', { name: /Toque para calcular/ }))
    await user.keyboard('90')
    await user.click(screen.getByRole('button', { name: /^Usar R\$/ }))
    await user.type(within(form).getByLabelText('Nome'), 'Lavagem')
    await user.click(within(form).getByRole('button', { name: 'Salvar despesa' }))
    expect(await screen.findByRole('button', { name: 'Carro, 1 lançamento' })).toBeInTheDocument()
  })

  it('Sair em Ajustes volta ao Login', async () => {
    const fetchMock = mockApi({
      ...HOME,
      'GET /api/categories': () => json(200, []),
      'GET /api/me': () => json(200, meA),
      'POST /api/logout': () => new Response(null, { status: 204 }),
    })
    abrir('/ajustes')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Sair' }))
    expect(await screen.findByLabelText('Sua senha')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith('/api/logout', expect.objectContaining({ method: 'POST' }))
  })

  it('salvar o perfil em Ajustes muda o avatar na Gestão sem recarregar', async () => {
    const lua = { id: 'userA', name: 'Lua', color: '#5FD4C4' }
    mockApi({ ...HOME, 'GET /api/categories': () => json(200, []), 'GET /api/me': () => json(200, meA), 'PUT /api/me': () => json(200, { user: lua }) })
    abrir('/ajustes')
    const user = userEvent.setup()
    const nome = await screen.findByLabelText('Nome')
    await user.clear(nome)
    await user.type(nome, 'Lua')
    await user.click(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Salvar' })).not.toBeInTheDocument())

    await user.click(within(abas()).getByRole('link', { name: 'Gestão' }))
    expect(screen.getByRole('img', { name: 'Lua' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'UserB' })).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: 'UserA' })).not.toBeInTheDocument()
    expect(leiturasDoMe()).toBe(1) // sem recarregar
  })

  it('avisa quando não deu para sair e continua dentro', async () => {
    mockApi({
      ...HOME,
      'GET /api/categories': () => json(200, []),
      'GET /api/me': () => json(200, meA),
      'POST /api/logout': () => json(500, { error: 'internal' }),
    })
    abrir('/ajustes')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Sair' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Não deu para sair. Tente de novo.')
    expect(screen.getByRole('heading', { level: 1, name: /Ajustes/ })).toBeInTheDocument()
  })
})

describe('App: retomada e erros', () => {
  it('voltar ao app depois da virada do mês reposiciona no mês atual', async () => {
    mockApi({ ...HOME, 'GET /api/me': [() => json(200, meA), () => json(200, { ...meA, today: '2027-01-02' })] })
    abrir()
    expect(await screen.findByRole('button', { name: 'Dezembro 2026' })).toBeInTheDocument()

    await voltarAoApp()
    expect(await screen.findByRole('button', { name: 'Janeiro 2027' })).toBeInTheDocument()
  })

  it('um /api/me da retomada que chega depois do salvar não desfaz o perfil', async () => {
    const lua = { id: 'userA', name: 'Lua', color: '#8E7CFF' }
    let responderVelho: (r: Response) => void = () => {}
    mockApi({
      ...HOME,
      'GET /api/categories': () => json(200, []),
      'GET /api/me': [() => json(200, meA), () => new Promise<Response>((r) => (responderVelho = r))],
      'PUT /api/me': () => json(200, { user: lua }),
    })
    abrir('/ajustes')
    const user = userEvent.setup()
    const nome = await screen.findByLabelText('Nome')

    // volta ao app: o GET sai e fica pendurado (lido antes do salvar)
    await voltarAoApp()
    await user.clear(nome)
    await user.type(nome, 'Lua')
    await user.click(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Salvar' })).not.toBeInTheDocument())

    await act(async () => {
      responderVelho(json(200, meA))
    })
    expect(nome).toHaveValue('Lua')
    await user.click(within(abas()).getByRole('link', { name: 'Gestão' }))
    expect(screen.getByRole('img', { name: 'Lua' })).toBeInTheDocument()
  })

  it('voltar ao app sem conexão não derruba a sessão', async () => {
    let n = 0
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(() => (n++ === 0 ? Promise.resolve(json(200, meA)) : Promise.reject(new TypeError('Failed to fetch')))),
    )
    abrir()
    expect(await screen.findByRole('button', { name: 'Dezembro 2026' })).toBeInTheDocument()
    await voltarAoApp()
    expect(screen.getByRole('button', { name: 'Dezembro 2026' })).toBeInTheDocument()
    expect(screen.queryByLabelText('Sua senha')).not.toBeInTheDocument()
  })

  it('login certo mas /api/me falhou: volta ao Login avisando', async () => {
    mockApi({
      ...HOME,
      'GET /api/me': [() => json(401, { error: 'unauthorized' }), () => json(500, { error: 'internal' })],
      'POST /api/login': () => json(200, { user: userA }),
    })
    abrir()
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText('Sua senha'), 'lua-cheia-1')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByText('Não deu para entrar agora. Tente de novo.')).toBeInTheDocument()
  })

  it('depois de sair em Ajustes, o próximo login cai na Home', async () => {
    mockApi({
      ...HOME,
      'GET /api/categories': () => json(200, []),
      'GET /api/me': () => json(200, meA),
      'POST /api/logout': () => new Response(null, { status: 204 }),
    })
    abrir('/ajustes')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Sair' }))
    await screen.findByLabelText('Sua senha')
    // o roteador anota a URL num efeito: sem esperar, falhava de vez em quando
    await waitFor(() => expect(caminho).toBe('/'))
  })
})
