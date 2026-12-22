import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { json, mockApi } from '../../test-api'
import { CATEGORIAS, MES_API, saque, userA, userB } from '../gestao/fixtures-teste'
import Graficos from './Graficos'

const ROTAS = {
  'GET /api/categories': () => json(200, CATEGORIAS),
  'GET /api/month?month=2026-12': () => json(200, MES_API),
}

function montar(rotas: Record<string, unknown> = {}) {
  const fetchMock = mockApi({ ...ROTAS, ...(rotas as typeof ROTAS) })
  const onMudou = vi.fn<() => void>()
  const props = { eu: userA, users: [userA, userB], today: '2026-12-16', onMudou }
  const r = render(<Graficos {...props} mes="2026-12" versao={0} />)
  return {
    fetchMock,
    onMudou,
    user: userEvent.setup(),
    rerender: (versao: number, mes = '2026-12') => r.rerender(<Graficos {...props} mes={mes} versao={versao} />),
  }
}

const legenda = () => screen.getByRole('list', { name: 'Por categoria' })
const linhas = () =>
  within(legenda())
    .getAllByRole('listitem')
    .map((li) => li.textContent)

async function filtrar(user: ReturnType<typeof userEvent.setup>, chip: RegExp, opcao: string) {
  await user.click(screen.getByRole('button', { name: chip }))
  const folha = screen.getByRole('dialog')
  await user.click(within(folha).getByRole('button', { name: opcao }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
}

async function escolherPeriodo(user: ReturnType<typeof userEvent.setup>, de: string, ate: string) {
  await user.click(screen.getByRole('button', { name: /^Período/ }))
  const folha = screen.getByRole('dialog', { name: 'Período' })
  fireEvent.change(within(folha).getByLabelText('De'), { target: { value: de } })
  fireEvent.change(within(folha).getByLabelText('Até'), { target: { value: ate } })
  await user.click(within(folha).getByRole('button', { name: 'Aplicar' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
}

describe('Gráficos (07-aceite)', () => {
  it('despesas sem filtro: o total no centro e a legenda com valor e %', async () => {
    montar()
    expect(await screen.findByTestId('total')).toHaveTextContent('R$ 5.129,90')
    expect(screen.getByTestId('rotulo')).toHaveTextContent('despesas · dezembro')
    expect(linhas()).toEqual([
      expect.stringMatching(/^Moradia\s*R\$\s3\.080,00\s*60,0%$/),
      expect.stringMatching(/^Mercado\s*R\$\s900,00\s*17,5%$/),
      expect.stringMatching(/^Contas da casa\s*R\$\s555,00\s*10,8%$/),
      expect.stringMatching(/^Móveis\s*R\$\s450,00\s*8,8%$/),
      expect.stringMatching(/^Pets\s*R\$\s89,00\s*1,7%$/),
      expect.stringMatching(/^Lazer\s*R\$\s55,90\s*1,1%$/),
    ])
    expect(screen.getByRole('group', { name: 'Gráfico de' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Despesas' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('o filtro Status pela folha: Paga deixa só Moradia, e o chip mostra a escolha', async () => {
    const { user } = montar()
    await screen.findByTestId('total')
    await filtrar(user, /^Status Todos/, 'Paga')
    expect(screen.getByRole('button', { name: /^Status Paga/ })).toHaveClass('ativo')
    expect(linhas()).toEqual([expect.stringMatching(/^Moradia/)])
    expect(screen.getByTestId('total')).toHaveTextContent('R$ 3.080,00')
  })

  it('o filtro Categoria só oferece as categorias com lançamento no mês na aba', async () => {
    const { user } = montar()
    await screen.findByTestId('total')
    await user.click(screen.getByRole('button', { name: /^Categoria Todas/ }))
    const opcoes = () =>
      within(screen.getByRole('dialog', { name: 'Categoria' }))
        .getAllByRole('button')
        .filter((b) => b.hasAttribute('aria-pressed'))
        .map((b) => b.textContent)
    expect(opcoes()).toEqual(['Todas', 'Contas da casa', 'Lazer', 'Mercado', 'Moradia', 'Móveis', 'Pets'])
    // a marcada é a atual; tocar nela fecha a folha
    expect(within(screen.getByRole('dialog')).getByRole('button', { name: 'Todas' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Todas' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    // na aba Saques, só as categorias dos saques do mês
    await user.click(screen.getByRole('button', { name: 'Saques' }))
    await user.click(screen.getByRole('button', { name: /^Categoria Todas/ }))
    expect(opcoes()).toEqual(['Todas', 'Presentes', 'Saúde'])
  })

  it('trocar para um mês sem a categoria filtrada: o filtro volta a Todas (o chip não fica ativo à toa)', async () => {
    const janeiro = { ...MES_API, month: '2027-01', expenses: MES_API.expenses.filter((d) => d.category_id !== 'moradia') }
    const { fetchMock, user, rerender } = montar({ 'GET /api/month?month=2027-01': () => json(200, janeiro) })
    await screen.findByTestId('total')
    await filtrar(user, /^Categoria Todas/, 'Moradia')
    expect(screen.getByTestId('total')).toHaveTextContent('R$ 3.080,00')
    rerender(0, '2027-01')
    await waitFor(() => expect(fetchMock.mock.calls.some(([u]) => String(u) === '/api/month?month=2027-01')).toBe(true))
    await waitFor(() => expect(screen.getByTestId('total')).toHaveTextContent('R$ 2.049,90'))
    expect(screen.getByRole('button', { name: /^Categoria Todas/ })).not.toHaveClass('ativo')
  })

  it('o anel é decorativo, com uma fatia por categoria', async () => {
    montar()
    await screen.findByTestId('total')
    const svg = document.querySelector('.anel-svg')!
    expect(svg).toHaveAttribute('aria-hidden', 'true')
    expect(svg.querySelectorAll('.anel-fatia')).toHaveLength(6)
  })

  it('o % da renda (só em Despesas), sem mudar com os filtros', async () => {
    const { user } = montar()
    const pct = await screen.findByRole('region', { name: '% da renda' })
    expect(pct).toHaveTextContent('Quanto as despesas de cada um (pela pessoa efetiva) consomem da receita do mês.')
    const [a, b] = within(pct).getAllByRole('listitem')
    expect(a).toHaveTextContent(/UserA\s*R\$\s3\.365,90 de R\$\s6\.500,00\s*51,8%/)
    expect(b).toHaveTextContent(/UserB\s*R\$\s1\.764,00 de R\$\s6\.000,00\s*29,4%/)
    await filtrar(user, /^Pessoa Todos/, 'UserB')
    expect(within(screen.getByRole('region', { name: '% da renda' })).getAllByRole('listitem')[0]).toHaveTextContent('51,8%')
  })

  it('saques: Pendente soma o que falta, Restituído o que voltou; e cada saque, dividido', async () => {
    const { user } = montar()
    await screen.findByTestId('total')
    await user.click(screen.getByRole('button', { name: 'Saques' }))
    expect(screen.queryByRole('region', { name: '% da renda' })).not.toBeInTheDocument()
    expect(screen.getByTestId('total')).toHaveTextContent('R$ 500,00')
    expect(screen.getByTestId('rotulo')).toHaveTextContent('saques · dezembro')

    await filtrar(user, /^Estado Todos/, 'Pendente')
    expect(screen.getByTestId('total')).toHaveTextContent('R$ 350,00')
    expect(screen.getByTestId('rotulo')).toHaveTextContent('falta restituir')
    expect(linhas()).toEqual([expect.stringMatching(/^Presentes\s*R\$\s300,00\s*85,7%$/), expect.stringMatching(/^Saúde\s*R\$\s50,00\s*14,3%$/)])

    await filtrar(user, /^Estado Pendente/, 'Restituído')
    expect(screen.getByTestId('rotulo')).toHaveTextContent('restituído · dezembro')
    expect(linhas()).toEqual([expect.stringMatching(/^Saúde\s*R\$\s150,00/)])

    const cada = screen.getByRole('region', { name: 'Cada saque, dividido' })
    expect(cada).toHaveTextContent('Um saque de R$ 200 com R$ 150 devolvidos soma R$ 50 em Pendente e R$ 150 em Restituído.')
    // com Restituído, só os que têm algo devolvido
    const itens = within(cada).getAllByRole('listitem')
    expect(itens).toHaveLength(1)
    expect(itens[0]).toHaveTextContent(/Farmácia\s*R\$\s200,00.*Restituído R\$\s150,00.*Pendente R\$\s50,00/)

    await filtrar(user, /^Estado Restituído/, 'Todos')
    const todos = within(screen.getByRole('region', { name: 'Cada saque, dividido' })).getAllByRole('listitem')
    expect(todos[1]).toHaveTextContent(/Presente da mãe\s*R\$\s300,00.*Restituído R\$\s0,00.*Pendente R\$\s300,00/)

    // o filtro Pessoa também vale para cada saque; sem nenhum, o aviso curto
    await filtrar(user, /^Pessoa Todos/, 'UserB')
    expect(within(screen.getByRole('region', { name: 'Cada saque, dividido' })).getAllByRole('listitem')).toHaveLength(1)
    await filtrar(user, /^Estado Todos/, 'Restituído')
    expect(screen.getByRole('region', { name: 'Cada saque, dividido' })).toHaveTextContent('Nenhum saque com esses filtros.')
  })

  it('saque sem devolução (feature 20): entra no total; o Estado "Sem devolução" e a barra cheia em cada saque', async () => {
    const pizza = { ...saque('pizza', 'Pizza', '2026-12-16', 'lazer', 2000, 'userA', 0), remaining: 0, from_leftovers: true }
    const { user } = montar({ 'GET /api/month?month=2026-12': () => json(200, { ...MES_API, withdrawals: [...MES_API.withdrawals, pizza] }) })
    await screen.findByTestId('total')
    await user.click(screen.getByRole('button', { name: 'Saques' }))
    expect(screen.getByTestId('total')).toHaveTextContent('R$ 520,00')
    await filtrar(user, /^Estado Todos/, 'Pendente')
    expect(screen.getByTestId('total')).toHaveTextContent('R$ 350,00')
    await filtrar(user, /^Estado Pendente/, 'Sem devolução')
    expect(screen.getByTestId('total')).toHaveTextContent('R$ 20,00')
    expect(screen.getByTestId('rotulo')).toHaveTextContent('sem devolução · dezembro')
    const itens = within(screen.getByRole('region', { name: 'Cada saque, dividido' })).getAllByRole('listitem')
    expect(itens).toHaveLength(1)
    expect(itens[0]).toHaveTextContent(/Pizza\s*R\$\s20,00.*Sem devolução/)
    expect(itens[0]).not.toHaveTextContent('Pendente')
    expect(itens[0]!.querySelector('.cada-saque-barra span')).toHaveStyle({ width: '100%' })
  })

  it('receitas: o anel por categoria e o filtro Pessoa', async () => {
    const { user } = montar()
    await screen.findByTestId('total')
    await user.click(screen.getByRole('button', { name: 'Receitas' }))
    expect(screen.getByTestId('rotulo')).toHaveTextContent('receitas · dezembro')
    expect(screen.getByTestId('total')).toHaveTextContent('R$ 12.500,00')
    expect(screen.queryByRole('button', { name: /^Status|^Estado/ })).not.toBeInTheDocument()
    await filtrar(user, /^Pessoa Todos/, 'UserB')
    expect(screen.getByTestId('total')).toHaveTextContent('R$ 6.000,00')
    expect(linhas()).toEqual([expect.stringMatching(/^Salário\s*R\$\s6\.000,00\s*100,0%$/)])
  })

  it('trocar de segmentado e voltar mantém os filtros de cada aba', async () => {
    const { user } = montar()
    await screen.findByTestId('total')
    await filtrar(user, /^Status Todos/, 'Paga')
    await user.click(screen.getByRole('button', { name: 'Saques' }))
    expect(screen.getByRole('button', { name: /^Estado Todos/ })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Despesas' }))
    expect(screen.getByRole('button', { name: /^Status Paga/ })).toBeInTheDocument()
  })

  it('vazio: sem nada no mês, ou nada com os filtros', async () => {
    const { user } = montar({
      'GET /api/month?month=2026-12': () =>
        json(200, { ...MES_API, expenses: [], withdrawals: [saque('cinema', 'Cinema', '2026-12-04', 'lazer', 4000, 'userB', 4000)] }),
    })
    expect(await screen.findByText('Nada lançado em dezembro.')).toBeInTheDocument()
    expect(screen.queryByTestId('total')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Saques' }))
    await filtrar(user, /^Estado Todos/, 'Pendente')
    expect(screen.getByText('Nada para mostrar com esses filtros.')).toBeInTheDocument()
  })

  it('carregando, erro com tentar de novo e a recarga pela versão', async () => {
    const { fetchMock, user, rerender } = montar({ 'GET /api/month?month=2026-12': [() => json(500, {}), () => json(200, MES_API), () => json(200, MES_API)] })
    expect(screen.getByRole('status', { name: 'Carregando' })).toBeInTheDocument()
    expect(await screen.findByText('Não deu para carregar os gráficos.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(await screen.findByTestId('total')).toHaveTextContent('R$ 5.129,90')
    rerender(1)
    await waitFor(() => expect(fetchMock.mock.calls.filter(([u]) => String(u) === '/api/month?month=2026-12')).toHaveLength(3))
  })
})

describe('Gráficos: período (feature 19)', () => {
  it('o chip abre em Mês inteiro, apagado e primeiro, nas três abas; o período vale para as três', async () => {
    const { user } = montar()
    await screen.findByTestId('total')
    for (const aba of ['Saques', 'Receitas', 'Despesas']) {
      const chips = screen.getAllByRole('button', { name: /^(Período|Pessoa|Categoria|Status|Estado) / })
      expect(chips[0]).toHaveAccessibleName('Período Mês inteiro')
      expect(chips[0]).not.toHaveClass('ativo')
      await user.click(screen.getByRole('button', { name: aba }))
    }
    await escolherPeriodo(user, '2026-12-01', '2026-12-15')
    expect(screen.getByRole('button', { name: 'Período 1 a 15 de dez.' })).toHaveClass('ativo')
    await user.click(screen.getByRole('button', { name: 'Saques' }))
    expect(screen.getByRole('button', { name: 'Período 1 a 15 de dez.' })).toHaveClass('ativo')
    await escolherPeriodo(user, '2026-12-06', '2026-12-06')
    expect(screen.getByRole('button', { name: 'Período 6 de dez.' })).toBeInTheDocument()
  })

  it('despesas de 1 a 15 de dez.: o total, o rótulo e a legenda pela data do lançamento', async () => {
    const { user } = montar()
    await screen.findByTestId('total')
    await escolherPeriodo(user, '2026-12-01', '2026-12-15')
    expect(screen.getByTestId('total')).toHaveTextContent('R$ 3.870,00')
    expect(screen.getByTestId('rotulo')).toHaveTextContent('despesas · 1 a 15 de dez.')
    expect(linhas()).toEqual([
      expect.stringMatching(/^Moradia\s*R\$\s3\.080,00/),
      expect.stringMatching(/^Móveis\s*R\$\s450,00/),
      expect.stringMatching(/^Contas da casa\s*R\$\s340,00/),
    ])
  })

  it('o % da renda usa as despesas e receitas do período', async () => {
    const { user } = montar()
    await screen.findByTestId('total')
    await escolherPeriodo(user, '2026-12-01', '2026-12-15')
    const pct = screen.getByRole('region', { name: '% da renda' })
    expect(pct).toHaveTextContent('Quanto as despesas de cada um (pela pessoa efetiva) consomem da receita do período.')
    const [a, b] = within(pct).getAllByRole('listitem')
    expect(a).toHaveTextContent(/UserA\s*R\$\s3\.190,00 de R\$\s6\.500,00\s*49,1%/)
    expect(b).toHaveTextContent(/UserB\s*R\$\s680,00 de R\$\s6\.000,00\s*11,3%/)

    await escolherPeriodo(user, '2026-12-10', '2026-12-15')
    const [a2, b2] = within(screen.getByRole('region', { name: '% da renda' })).getAllByRole('listitem')
    expect(a2).toHaveTextContent(/UserA\s*R\$\s790,00 de R\$\s0,00\s*—/)
    expect(b2).toHaveTextContent(/UserB\s*R\$\s0,00 de R\$\s800,00\s*0,0%/)
  })

  it('de 10 a 15: a categoria só oferece as do período, e a escolhida fora dele vale como Todas', async () => {
    const { user } = montar()
    await screen.findByTestId('total')
    await filtrar(user, /^Categoria Todas/, 'Moradia')
    await escolherPeriodo(user, '2026-12-10', '2026-12-15')
    expect(screen.getByRole('button', { name: /^Categoria Todas/ })).not.toHaveClass('ativo')
    expect(screen.getByTestId('total')).toHaveTextContent('R$ 790,00')
    await user.click(screen.getByRole('button', { name: /^Categoria Todas/ }))
    const opcoes = within(screen.getByRole('dialog', { name: 'Categoria' }))
      .getAllByRole('button')
      .filter((x) => x.hasAttribute('aria-pressed'))
      .map((x) => x.textContent)
    expect(opcoes).toEqual(['Todas', 'Contas da casa', 'Móveis'])
  })

  it('saques pela data do saque, com o que voltou e o que falta de hoje', async () => {
    const { user } = montar()
    await screen.findByTestId('total')
    await user.click(screen.getByRole('button', { name: 'Saques' }))
    await escolherPeriodo(user, '2026-12-01', '2026-12-05')
    expect(screen.getByTestId('total')).toHaveTextContent('R$ 200,00')
    expect(screen.getByTestId('rotulo')).toHaveTextContent('saques · 1 a 5 de dez.')
    const itens = within(screen.getByRole('region', { name: 'Cada saque, dividido' })).getAllByRole('listitem')
    expect(itens).toHaveLength(1)
    expect(itens[0]).toHaveTextContent(/Farmácia\s*R\$\s200,00.*Restituído R\$\s150,00.*Pendente R\$\s50,00/)
    await filtrar(user, /^Estado Todos/, 'Pendente')
    expect(screen.getByTestId('total')).toHaveTextContent('R$ 50,00')
    expect(screen.getByTestId('rotulo')).toHaveTextContent('falta restituir')
    await filtrar(user, /^Estado Pendente/, 'Restituído')
    expect(screen.getByTestId('rotulo')).toHaveTextContent('restituído · 1 a 5 de dez.')

    await filtrar(user, /^Estado Restituído/, 'Todos')
    await escolherPeriodo(user, '2026-12-10', '2026-12-15')
    expect(screen.getByText('Nada lançado de 10 a 15 de dez.')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Cada saque, dividido' })).toHaveTextContent('Nenhum saque com esses filtros.')
  })

  it('receitas de 10 a 15: só a de UserB do dia 12; um dia só sem nada diz "em"', async () => {
    const { user } = montar()
    await screen.findByTestId('total')
    await user.click(screen.getByRole('button', { name: 'Receitas' }))
    await escolherPeriodo(user, '2026-12-10', '2026-12-15')
    expect(screen.getByTestId('total')).toHaveTextContent('R$ 800,00')
    expect(screen.getByTestId('rotulo')).toHaveTextContent('receitas · 10 a 15 de dez.')
    expect(linhas()).toEqual([expect.stringMatching(/^Salário\s*R\$\s800,00\s*100,0%$/)])
    await escolherPeriodo(user, '2026-12-06', '2026-12-06')
    expect(screen.getByText('Nada lançado em 6 de dez.')).toBeInTheDocument()
  })

  it('vazio no período; Mês inteiro volta ao padrão', async () => {
    const { user } = montar()
    await screen.findByTestId('total')
    await escolherPeriodo(user, '2026-12-16', '2026-12-17')
    expect(screen.getByText('Nada lançado de 16 a 17 de dez.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Período/ }))
    await user.click(within(screen.getByRole('dialog', { name: 'Período' })).getByRole('button', { name: 'Mês inteiro' }))
    expect(await screen.findByTestId('total')).toHaveTextContent('R$ 5.129,90')
    expect(screen.getByRole('button', { name: 'Período Mês inteiro' })).not.toHaveClass('ativo')
  })

  it('trocar de mês volta para o mês inteiro, e voltar não traz o período de volta', async () => {
    const { user, rerender } = montar({ 'GET /api/month?month=2027-01': () => json(200, { ...MES_API, month: '2027-01' }) })
    await screen.findByTestId('total')
    await escolherPeriodo(user, '2026-12-01', '2026-12-15')
    rerender(0, '2027-01')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Período Mês inteiro' })).toBeInTheDocument())
    rerender(0, '2026-12')
    await waitFor(() => expect(screen.getByTestId('total')).toHaveTextContent('R$ 5.129,90'))
    expect(screen.getByRole('button', { name: 'Período Mês inteiro' })).toBeInTheDocument()
  })
})

describe('lançamentos da categoria (feature 21)', () => {
  const abrirCategoria = async (user: ReturnType<typeof userEvent.setup>, nome: string) => {
    await user.click(await screen.findByRole('button', { name: `Ver lançamentos de ${nome}` }))
    return screen.getByRole('dialog', { name: nome })
  }
  const total = (folha: HTMLElement) => within(folha).getByTestId('total-categoria')

  it('tocar na categoria da legenda abre a folha com o total da legenda', async () => {
    const { user } = montar()
    const folha = await abrirCategoria(user, 'Contas da casa')
    expect(within(folha).getByText('Despesas · dezembro')).toBeInTheDocument()
    expect(total(folha)).toHaveTextContent(/^4 lançamentos · R\$\s555,00$/)
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByRole('button', { name: 'Ver lançamentos de Contas da casa' })).toHaveFocus()
  })

  it('com período e pessoa: só os que somam a fatia', async () => {
    const { user } = montar()
    await screen.findByTestId('total')
    await escolherPeriodo(user, '2026-12-01', '2026-12-15')
    await filtrar(user, /^Pessoa/, 'UserA')
    const folha = await abrirCategoria(user, 'Contas da casa')
    expect(within(folha).getByText('Despesas · 1 a 15 de dez.')).toBeInTheDocument()
    expect(total(folha)).toHaveTextContent(/^2 lançamentos · R\$\s340,00$/)
  })

  it('status Pendente; Moradia com as pagas, sem pílula', async () => {
    const { user } = montar()
    await screen.findByTestId('total')
    let folha = await abrirCategoria(user, 'Moradia')
    expect(total(folha)).toHaveTextContent(/^2 lançamentos · R\$\s3\.080,00$/)
    expect(within(folha).queryByRole('button', { name: /^(Separar|Pagar) / })).not.toBeInTheDocument()
    await user.click(within(folha).getByRole('button', { name: 'Fechar' }))
    await filtrar(user, /^Status/, 'Pendente')
    folha = await abrirCategoria(user, 'Contas da casa')
    expect(total(folha)).toHaveTextContent(/^2 lançamentos · R\$\s305,00$/)
  })

  it('despesa: a linha abre o Detalhe e a pílula, o Separar', async () => {
    const { user } = montar({ 'GET /api/balance': () => json(200, { balance: 83740 }) })
    const folha = await abrirCategoria(user, 'Contas da casa')
    await user.click(within(folha).getByRole('button', { name: /^Luz:/ }))
    expect(screen.getByRole('dialog', { name: 'Luz' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    await user.click(within(screen.getByRole('dialog', { name: 'Contas da casa' })).getByRole('button', { name: 'Separar Luz' }))
    expect(screen.getByRole('dialog', { name: 'Separar dinheiro' })).toBeInTheDocument()
  })

  it('saques: Pendente e Restituído somam o que falta e o que voltou; o meu abre o Editar saque, o da outra o só leitura', async () => {
    const { user } = montar()
    await user.click(await screen.findByRole('button', { name: 'Saques' }))
    let folha = await abrirCategoria(user, 'Saúde')
    expect(within(folha).getByText('Saques · dezembro')).toBeInTheDocument()
    expect(total(folha)).toHaveTextContent(/^1 lançamento · R\$\s200,00$/)
    await user.click(within(folha).getByRole('button', { name: /^Farmácia:/ }))
    expect(screen.getByRole('dialog', { name: 'Editar saque' })).toBeInTheDocument()
    await user.click(within(screen.getByRole('dialog', { name: 'Editar saque' })).getAllByRole('button', { name: 'Fechar' })[0]!)
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Editar saque' })).not.toBeInTheDocument())
    await user.click(within(screen.getByRole('dialog', { name: 'Saúde' })).getByRole('button', { name: 'Fechar' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await filtrar(user, /^Estado/, 'Pendente')
    folha = await abrirCategoria(user, 'Saúde')
    expect(total(folha)).toHaveTextContent(/^1 lançamento · R\$\s50,00$/)
    await user.click(within(folha).getByRole('button', { name: 'Fechar' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await filtrar(user, /^Estado/, 'Restituído')
    folha = await abrirCategoria(user, 'Saúde')
    expect(total(folha)).toHaveTextContent(/^1 lançamento · R\$\s150,00$/)
    await user.click(within(folha).getByRole('button', { name: 'Fechar' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await filtrar(user, /^Estado/, 'Todos')
    folha = await abrirCategoria(user, 'Presentes')
    expect(within(folha).getByText('Só leitura')).toBeInTheDocument()
    await user.click(within(folha).getByRole('button', { name: /^Presente da mãe:/ }))
    const soLeitura = screen.getByRole('dialog', { name: 'Presente da mãe' })
    expect(within(soLeitura).queryByRole('button', { name: /Restituir|Excluir|Editar/ })).not.toBeInTheDocument()
  })

  it('receitas: com Pessoa UserB, e a linha abre o Editar receita', async () => {
    const { user } = montar()
    await user.click(await screen.findByRole('button', { name: 'Receitas' }))
    await filtrar(user, /^Pessoa/, 'UserB')
    const folha = await abrirCategoria(user, 'Salário')
    expect(total(folha)).toHaveTextContent(/^2 lançamentos · R\$\s6\.000,00$/)
    await user.click(within(folha).getAllByRole('button', { name: /^Salário:/ })[0]!)
    expect(screen.getByRole('dialog', { name: 'Editar receita' })).toBeInTheDocument()
  })

  it('depois de separar, os gráficos recarregam e a folha se refaz; vazia, "Nada mais com esses filtros."', async () => {
    const luz = MES_API.expenses.find((d) => d.id === 'luz')!
    const agua = MES_API.expenses.find((d) => d.id === 'agua')!
    const separada = (d: typeof luz) => ({ ...d, status: 'reserved' as const, reservation: { user_id: 'userA', amount: d.amount, date: '2026-12-16' } })
    const comLuz = { ...MES_API, expenses: MES_API.expenses.map((d) => (d.id === 'luz' ? separada(luz) : d)) }
    const comAgua = { ...comLuz, expenses: comLuz.expenses.map((d) => (d.id === 'agua' ? separada(agua) : d)) }
    const { user, onMudou } = montar({
      'GET /api/month?month=2026-12': [() => json(200, MES_API), () => json(200, comLuz), () => json(200, comAgua)],
      'GET /api/balance': () => json(200, { balance: 83740 }),
      'POST /api/expenses/reserve': [() => json(200, { expense: separada(luz) }), () => json(200, { expense: separada(agua) })],
    })
    await screen.findByTestId('total')
    await filtrar(user, /^Status/, 'Pendente')
    let folha = await abrirCategoria(user, 'Contas da casa')
    await user.click(within(folha).getByRole('button', { name: 'Separar Luz' }))
    await user.click(within(screen.getByRole('dialog', { name: 'Separar dinheiro' })).getByRole('button', { name: /^Separar R\$/ }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Separar dinheiro' })).not.toBeInTheDocument())
    folha = screen.getByRole('dialog', { name: 'Contas da casa' })
    await waitFor(() => expect(total(folha)).toHaveTextContent(/^1 lançamento · R\$\s95,00$/))
    expect(onMudou).toHaveBeenCalledTimes(1)
    await user.click(within(folha).getByRole('button', { name: 'Separar Água' }))
    await user.click(within(screen.getByRole('dialog', { name: 'Separar dinheiro' })).getByRole('button', { name: /^Separar R\$/ }))
    expect(await within(screen.getByRole('dialog', { name: 'Contas da casa' })).findByText('Nada mais com esses filtros.')).toBeInTheDocument()
  })

  it('recarga que falha depois de uma ação: a folha fica com os dados de antes, avisa e tenta de novo', async () => {
    const luz = MES_API.expenses.find((d) => d.id === 'luz')!
    const separada = { ...luz, status: 'reserved' as const, reservation: { user_id: 'userA', amount: luz.amount, date: '2026-12-16' } }
    const comLuz = { ...MES_API, expenses: MES_API.expenses.map((d) => (d.id === 'luz' ? separada : d)) }
    const { user } = montar({
      'GET /api/month?month=2026-12': [() => json(200, MES_API), () => json(500, {}), () => json(200, comLuz)],
      'GET /api/balance': () => json(200, { balance: 83740 }),
      'POST /api/expenses/reserve': () => json(200, { expense: separada }),
    })
    await screen.findByTestId('total')
    await filtrar(user, /^Status/, 'Pendente')
    await user.click(screen.getByRole('button', { name: 'Ver lançamentos de Contas da casa' }))
    await user.click(within(screen.getByRole('dialog', { name: 'Contas da casa' })).getByRole('button', { name: 'Separar Luz' }))
    await user.click(within(screen.getByRole('dialog', { name: 'Separar dinheiro' })).getByRole('button', { name: /^Separar R\$/ }))
    const folha = screen.getByRole('dialog', { name: 'Contas da casa' })
    const aviso = await within(folha).findByRole('alert')
    expect(aviso).toHaveTextContent('Não deu para carregar os gráficos.')
    expect(within(folha).getByTestId('total-categoria')).toHaveTextContent(/^2 lançamentos · R\$\s305,00$/)
    await user.click(within(aviso).getByRole('button', { name: 'Tentar de novo' }))
    await waitFor(() => expect(within(folha).getByTestId('total-categoria')).toHaveTextContent(/^1 lançamento · R\$\s95,00$/))
    expect(within(folha).queryByRole('alert')).not.toBeInTheDocument()
  })

  it('receita: salvar e excluir pela folha recarregam e a folha se refaz', async () => {
    const rec1 = MES_API.incomes.find((r) => r.id === 'rec-1')!
    const editada = { ...rec1, amount: 600000 }
    const comEditada = { ...MES_API, incomes: MES_API.incomes.map((r) => (r.id === 'rec-1' ? editada : r)) }
    const semRec1 = { ...MES_API, incomes: MES_API.incomes.filter((r) => r.id !== 'rec-1') }
    const { user, onMudou, fetchMock } = montar({
      'GET /api/month?month=2026-12': [() => json(200, MES_API), () => json(200, comEditada), () => json(200, semRec1)],
      'PUT /api/incomes': () => json(200, { income: editada }),
      'POST /api/incomes/delete': () => new Response(null, { status: 204 }),
    })
    await user.click(await screen.findByRole('button', { name: 'Receitas' }))
    await filtrar(user, /^Pessoa/, 'UserB')
    await user.click(screen.getByRole('button', { name: 'Ver lançamentos de Salário' }))
    const folha = screen.getByRole('dialog', { name: 'Salário' })
    await user.click(within(folha).getAllByRole('button', { name: /^Salário:/ })[0]!)
    let form = screen.getByRole('dialog', { name: 'Editar receita' })
    await within(form).findByRole('button', { name: /Categoria.*Salário/ })
    // o valor novo vem da resposta e da releitura do mês
    await user.click(within(form).getByRole('button', { name: 'Salvar alterações' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Editar receita' })).not.toBeInTheDocument())
    await waitFor(() => expect(within(folha).getByTestId('total-categoria')).toHaveTextContent(/^2 lançamentos · R\$\s6\.800,00$/))
    expect(onMudou).toHaveBeenCalledTimes(1)

    await user.click(within(folha).getAllByRole('button', { name: /^Salário:/ })[0]!)
    form = screen.getByRole('dialog', { name: 'Editar receita' })
    await user.click(within(form).getByRole('button', { name: 'Excluir' }))
    await user.click(within(screen.getByRole('dialog', { name: 'Excluir “Salário”?' })).getByRole('button', { name: 'Excluir' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Editar receita' })).not.toBeInTheDocument())
    await waitFor(() => expect(within(folha).getByTestId('total-categoria')).toHaveTextContent(/^1 lançamento · R\$\s800,00$/))
    expect(onMudou).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls.filter(([u]) => String(u) === '/api/incomes/delete')).toHaveLength(1)
  })

  it('Pessoa UserB pela tela; Moradia com as duas "Paga"; o véu fecha', async () => {
    const { user } = montar()
    await screen.findByTestId('total')
    let folha = await abrirCategoria(user, 'Moradia')
    expect(within(folha).getAllByText(/^Paga · /)).toHaveLength(2)
    await user.click(screen.getByTestId('veu'))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await filtrar(user, /^Pessoa/, 'UserB')
    folha = await abrirCategoria(user, 'Contas da casa')
    expect(total(folha)).toHaveTextContent(/^1 lançamento · R\$\s95,00$/)
  })

  it('a linha da legenda descreve o valor e o % para o leitor de tela', async () => {
    montar()
    const botao = await screen.findByRole('button', { name: 'Ver lançamentos de Contas da casa' })
    expect(botao).toHaveAccessibleDescription(/^R\$\s555,00 10,8%$/)
  })
})
