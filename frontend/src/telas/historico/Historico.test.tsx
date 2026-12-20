import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { json, mockApi } from '../../test-api'
import { CATEGORIAS, ITENS, pagina, userA, userB } from './fixtures-teste'
import Historico from './Historico'

const ROTAS = {
  'GET /api/categories': () => json(200, CATEGORIAS),
  'GET /api/history': () => json(200, pagina()),
}

function montar(rotas: Record<string, unknown> = {}, onMudou = vi.fn<() => void>()) {
  const fetchMock = mockApi({ ...ROTAS, ...(rotas as typeof ROTAS) })
  render(
    <MemoryRouter>
      <Historico eu={userA} users={[userA, userB]} today="2026-12-16" versao={0} onMudou={onMudou} />
    </MemoryRouter>,
  )
  return { fetchMock, onMudou, user: userEvent.setup() }
}

afterEach(() => vi.unstubAllGlobals())

const chamadas = (f: ReturnType<typeof mockApi>, url: string) => f.mock.calls.filter(([u]) => String(u) === url).length

describe('Histórico (feature 18)', () => {
  it('a barra, o voltar e a lista agrupada por mês e dia', async () => {
    montar()
    expect(screen.getByRole('heading', { level: 1, name: /Histórico/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Voltar para a Gestão' })).toHaveAttribute('href', '/gestao')
    const dez = await screen.findByRole('region', { name: 'Dezembro de 2026' })
    expect(
      within(dez)
        .getAllByRole('heading', { level: 3 })
        .map((h) => h.textContent),
    ).toEqual([
      'Hoje',
      'dom., 13 de dez.',
      'sáb., 12 de dez.',
      'qui., 10 de dez.',
      'qua., 9 de dez.',
      'ter., 8 de dez.',
      'dom., 6 de dez.',
      'sáb., 5 de dez.',
      'qua., 2 de dez.',
      'ter., 1 de dez.',
    ])
    expect(within(dez).getByRole('button', { name: /^Condomínio: Estorno de pagamento, \+R\$\s680,00, UserB$/ })).toBeInTheDocument()
    expect(within(dez).getByRole('button', { name: /^Condomínio: Pagamento · estornada/ })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Novembro de 2026' })).toBeInTheDocument()
    // uma página só: sem "Carregar mais"
    expect(screen.queryByRole('button', { name: 'Carregar mais' })).not.toBeInTheDocument()
  })

  it('filtros Tipo e Pessoa recarregam do começo com kind e user', async () => {
    const estornos = ITENS.filter((i) => i.kind === 'reversal')
    const { fetchMock, user } = montar({
      'GET /api/history?kind=reversal': () => json(200, pagina(estornos)),
      'GET /api/history?kind=reversal&user=userA': () => json(200, pagina([])),
    })
    await user.click(await screen.findByRole('button', { name: 'Tipo Todos' }))
    await user.click(within(screen.getByRole('dialog', { name: 'Tipo' })).getByRole('button', { name: 'Estorno' }))
    expect(await screen.findByRole('button', { name: 'Tipo Estorno' })).toBeInTheDocument()
    await waitFor(() => expect(screen.getAllByRole('button', { name: /^Condomínio/ })).toHaveLength(1))
    expect(chamadas(fetchMock, '/api/history?kind=reversal')).toBe(1)

    await user.click(screen.getByRole('button', { name: 'Pessoa Todos' }))
    const folha = screen.getByRole('dialog', { name: 'Pessoa' })
    expect(
      within(folha)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['', 'Todos', 'UserA', 'UserB'])
    await user.click(within(folha).getByRole('button', { name: 'UserA' }))
    expect(await screen.findByText('Nenhuma transação com esses filtros.')).toBeInTheDocument()
  })

  it('sem nada: "Nenhuma transação ainda."', async () => {
    montar({ 'GET /api/history': () => json(200, pagina([])) })
    expect(await screen.findByText('Nenhuma transação ainda.')).toBeInTheDocument()
  })

  it('"Carregar mais" traz a página seguinte e junta o dia que continua', async () => {
    const { user } = montar({
      'GET /api/history': () => json(200, pagina(ITENS.slice(0, 9), 'tx-condominio-reservation')),
      'GET /api/history?cursor=tx-condominio-reservation': () => json(200, pagina(ITENS.slice(9))),
    })
    await user.click(await screen.findByRole('button', { name: 'Carregar mais' }))
    expect(await screen.findByRole('region', { name: 'Novembro de 2026' })).toBeInTheDocument()
    expect(screen.getAllByRole('heading', { name: 'qua., 2 de dez.' })).toHaveLength(1)
    expect(screen.getByRole('button', { name: /^Farmácia: Saque/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Carregar mais' })).not.toBeInTheDocument()
  })

  it('erro na página seguinte: a lista fica e o botão vira "Tentar de novo"', async () => {
    const { user } = montar({
      'GET /api/history': () => json(200, pagina(ITENS.slice(0, 9), 'tx-condominio-reservation')),
      'GET /api/history?cursor=tx-condominio-reservation': [() => json(500, {}), () => json(200, pagina(ITENS.slice(9)))],
    })
    await user.click(await screen.findByRole('button', { name: 'Carregar mais' }))
    const tentar = await screen.findByRole('button', { name: 'Tentar de novo' })
    expect(screen.getByRole('button', { name: /^Gás: Separação/ })).toBeInTheDocument()
    await user.click(tentar)
    expect(await screen.findByRole('region', { name: 'Novembro de 2026' })).toBeInTheDocument()
  })

  it('a página seguinte vem sozinha quando o fim da lista aparece na tela', async () => {
    let avisar: IntersectionObserverCallback = () => {}
    const observados: Element[] = []
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(cb: IntersectionObserverCallback) {
          avisar = cb
        }
        observe(el: Element) {
          observados.push(el)
        }
        disconnect() {}
      },
    )
    const { fetchMock } = montar({
      'GET /api/history': () => json(200, pagina(ITENS.slice(0, 9), 'tx-condominio-reservation')),
      'GET /api/history?cursor=tx-condominio-reservation': () => json(200, pagina(ITENS.slice(9))),
    })
    const fim = await screen.findByRole('button', { name: 'Carregar mais' })
    await waitFor(() => expect(observados).toContain(fim))
    // fora da tela: nada
    act(() => avisar([{ isIntersecting: false } as IntersectionObserverEntry], {} as IntersectionObserver))
    expect(chamadas(fetchMock, '/api/history?cursor=tx-condominio-reservation')).toBe(0)
    act(() => avisar([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver))
    expect(await screen.findByRole('region', { name: 'Novembro de 2026' })).toBeInTheDocument()
    expect(chamadas(fetchMock, '/api/history?cursor=tx-condominio-reservation')).toBe(1)
  })

  it('a página seguinte que falha depois de a lista recarregar não marca erro na lista nova', async () => {
    let falhar: (r: Response) => void = () => {}
    const { user } = montar({
      'GET /api/history': () => json(200, pagina(ITENS.slice(0, 9), 'tx-condominio-reservation')),
      'GET /api/history?cursor=tx-condominio-reservation': () => new Promise<Response>((r) => (falhar = r)),
      'GET /api/history?kind=reservation': () => json(200, pagina(ITENS.filter((i) => i.kind === 'reservation').slice(0, 3), 'tx-mercado-reservation')),
    })
    await user.click(await screen.findByRole('button', { name: 'Carregar mais' }))
    // troca o filtro enquanto a página seguinte ainda não voltou
    await user.click(screen.getByRole('button', { name: 'Tipo Todos' }))
    await user.click(within(screen.getByRole('dialog', { name: 'Tipo' })).getByRole('button', { name: 'Separação' }))
    expect(await screen.findByRole('button', { name: 'Tipo Separação' })).toBeInTheDocument()
    await screen.findByRole('button', { name: 'Carregar mais' })
    await act(async () => falhar(json(500, {})))
    expect(screen.getByRole('button', { name: 'Carregar mais' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Tentar de novo' })).not.toBeInTheDocument()
  })

  it('carregando e erro com tentar de novo', async () => {
    const { user } = montar({ 'GET /api/history': [() => json(500, {}), () => json(200, pagina())] })
    expect(screen.getByRole('status', { name: 'Carregando' })).toBeInTheDocument()
    expect(await screen.findByText('Não deu para carregar o histórico.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(await screen.findByRole('region', { name: 'Dezembro de 2026' })).toBeInTheDocument()
  })

  it('tocar: despesa abre o Detalhe, o meu saque o Editar saque, o da outra pessoa o só leitura', async () => {
    const { user } = montar()
    await user.click(await screen.findByRole('button', { name: /^Gás: Separação/ }))
    expect(screen.getByRole('dialog', { name: 'Gás' })).toHaveTextContent('Desfazer separação')
    await user.keyboard('{Escape}')

    await user.click(screen.getByRole('button', { name: /^Farmácia: Restituição/ }))
    expect(screen.getByRole('dialog', { name: 'Editar saque' })).toBeInTheDocument()
    await user.keyboard('{Escape}')

    await user.click(screen.getByRole('button', { name: /^Presente da mãe: Saque/ }))
    const so = screen.getByRole('dialog', { name: 'Presente da mãe' })
    expect(so).toHaveTextContent('Só quem fez o saque edita ou restitui.')
    await user.keyboard('{Escape}')

    // o estorno abre o lançamento da original
    await user.click(screen.getByRole('button', { name: /^Condomínio: Estorno de pagamento/ }))
    expect(screen.getByRole('dialog', { name: 'Condomínio' })).toBeInTheDocument()
  })

  it('lançamento excluído: a linha não abre nada', async () => {
    const gasExcluido = ITENS.map((i) => (i.expense_id === 'gas' ? { ...i, deleted: true } : i))
    montar({ 'GET /api/history': () => json(200, pagina(gasExcluido)) })
    expect(await screen.findByText('Separação · excluído')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Gás/ })).not.toBeInTheDocument()
  })

  it('desfazer pelo Detalhe recarrega do começo e avisa a Casca', async () => {
    const gas = pagina().expenses.gas as { id: string }
    const { fetchMock, onMudou, user } = montar({
      'POST /api/expenses/undo': () => json(200, { expense: { ...gas, status: 'pending', reservation: undefined } }),
    })
    await user.click(await screen.findByRole('button', { name: /^Gás: Separação/ }))
    await user.click(within(screen.getByRole('dialog', { name: 'Gás' })).getByRole('button', { name: /Desfazer separação/ }))
    await waitFor(() => expect(chamadas(fetchMock, '/api/history')).toBe(2))
    expect(onMudou).toHaveBeenCalledTimes(1)
  })

  it('versão nova (lançar pelo "+") recarrega', async () => {
    const fetchMock = mockApi(ROTAS)
    const props = { eu: userA, users: [userA, userB], today: '2026-12-16' }
    const { rerender } = render(
      <MemoryRouter>
        <Historico {...props} versao={0} />
      </MemoryRouter>,
    )
    await screen.findByRole('region', { name: 'Dezembro de 2026' })
    rerender(
      <MemoryRouter>
        <Historico {...props} versao={1} />
      </MemoryRouter>,
    )
    await waitFor(() => expect(chamadas(fetchMock, '/api/history')).toBe(2))
  })
})
