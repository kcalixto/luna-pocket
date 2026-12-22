import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { json, mockApi } from '../../test-api'
import { CATEGORIAS, CONTAS_TODOS, FARMACIA, MES_API, PRESENTE, saque, userA, userB } from './fixtures-teste'
import Gestao from './Gestao'

const ROTAS = {
  'GET /api/categories': () => json(200, CATEGORIAS),
  'GET /api/month?month=2026-12': () => json(200, MES_API),
  'GET /api/bills?month=2026-12&user=all': () => json(200, CONTAS_TODOS),
}

function montar(rotas: Record<string, unknown> = {}, onMudou = vi.fn<() => void>()) {
  const fetchMock = mockApi({ ...ROTAS, ...(rotas as typeof ROTAS) })
  render(
    <MemoryRouter>
      <Gestao mes="2026-12" eu={userA} users={[userA, userB]} today="2026-12-16" versao={0} onMudou={onMudou} />
    </MemoryRouter>,
  )
  return { fetchMock, onMudou, user: userEvent.setup() }
}

describe('Gestão (07-aceite)', () => {
  it('o card do saldo: valor, a explicação, a composição e os chips por pessoa', async () => {
    montar()
    const card = await screen.findByRole('region', { name: 'Saldo reservado · conta conjunta' })
    expect(within(card).getByTestId('saldo')).toHaveTextContent('R$ 837,40')
    expect(card).toHaveTextContent('Dinheiro separado para as contas. Receitas não entram aqui.')
    const comp = within(card).getByRole('list', { name: 'De onde vem o saldo' })
    const linhas = within(comp).getAllByRole('listitem')
    expect(linhas[0]).toHaveTextContent(/Separado, aguardando pagamento\s*\+R\$\s1\.150,00/)
    expect(linhas[0]).toHaveTextContent(/UserA\s*R\$\s250,00/)
    expect(linhas[0]).toHaveTextContent(/UserB\s*R\$\s900,00/)
    expect(linhas[1]).toHaveTextContent(/Saques a restituir\s*−R\$\s350,00/)
    expect(linhas[2]).toHaveTextContent(/Sobras de contas pagas\s*\+R\$\s37,40/)
  })

  it('Histórico (feature 18): o botão logo abaixo do card do saldo', async () => {
    montar()
    const card = await screen.findByRole('region', { name: 'Saldo reservado · conta conjunta' })
    const link = screen.getByRole('link', { name: 'Histórico' })
    expect(link).toHaveAttribute('href', '/gestao/historico')
    expect(card.nextElementSibling).toBe(link)
  })

  it('sobra negativa (pagou mais que o separado) sai com o menos tipográfico', async () => {
    montar({
      'GET /api/month?month=2026-12': () =>
        json(200, { ...MES_API, balance: 78740, composition: { reserved_awaiting: 25000, withdrawals_to_repay: 35000, paid_leftovers: -1260 } }),
    })
    const comp = await screen.findByRole('list', { name: 'De onde vem o saldo' })
    expect(within(comp).getAllByRole('listitem')[2]).toHaveTextContent(/Sobras de contas pagas\s*−R\$\s12,60$/)
  })

  it('lançar pelo "+" (versão nova) recarrega a Gestão', async () => {
    const fetchMock = mockApi(ROTAS)
    const props = { mes: '2026-12', eu: userA, users: [userA, userB], today: '2026-12-16' }
    const { rerender } = render(
      <MemoryRouter>
        <Gestao {...props} versao={0} />
      </MemoryRouter>,
    )
    await screen.findByTestId('saldo')
    rerender(
      <MemoryRouter>
        <Gestao {...props} versao={1} />
      </MemoryRouter>,
    )
    await waitFor(() => expect(fetchMock.mock.calls.filter(([u]) => String(u) === '/api/month?month=2026-12')).toHaveLength(2))
    expect(fetchMock.mock.calls.filter(([u]) => String(u) === '/api/bills?month=2026-12&user=all')).toHaveLength(2)
  })

  it('os totais do mês', async () => {
    montar()
    const totais = await screen.findByRole('list', { name: 'Totais do mês' })
    const [receitas, despesas, saques] = within(totais).getAllByRole('listitem')
    expect(receitas).toHaveTextContent(/Receitas.*UserA R\$\s6\.500,00 · UserB R\$\s6\.000,00.*R\$\s12\.500,00/)
    expect(despesas).toHaveTextContent(/Despesas.*pagas R\$\s3\.080,00 · abertas R\$\s2\.049,90.*R\$\s5\.129,90/)
    expect(saques).toHaveTextContent(/Saques.*restituído R\$\s150,00 · falta R\$\s350,00.*R\$\s500,00/)

    // feature 23: Despesas e Saques abrem a tela de Despesas; Receitas não
    expect(within(despesas!).getByRole('link', { name: /^Despesas/ })).toHaveAttribute('href', '/gestao/despesas')
    expect(within(saques!).getByRole('link', { name: /^Saques/ })).toHaveAttribute('href', '/gestao/despesas?tipo=saques')
    expect(within(receitas!).queryByRole('link')).not.toBeInTheDocument()
  })

  it('despesas em aberto dos dois, na ordem da API, com as ações; as pagas recolhidas', async () => {
    const { user } = montar()
    const secao = await screen.findByRole('region', { name: /Despesas em aberto/ })
    expect(within(secao).getByRole('heading')).toHaveTextContent('Despesas em aberto · 8')
    expect(secao).toHaveTextContent('dos dois')
    const lista = within(secao).getByRole('list', { name: 'Despesas em aberto' })
    const nomes = within(lista)
      .getAllByRole('listitem')
      .map((li) => li.querySelector('.linha-despesa-nome')?.textContent)
    expect(nomes).toEqual(['Luz', 'Gás', 'Sofá · 3/10', 'Streaming', 'Internet', 'Água', 'Plano pet', 'Mercado'])
    expect(within(lista).getByRole('button', { name: 'Separar Água' })).toBeInTheDocument()
    expect(within(lista).getByRole('button', { name: 'Pagar Mercado' })).toBeInTheDocument()

    const pagas = within(secao).getByRole('button', { name: /2 pagas este mês/ })
    expect(pagas).toHaveTextContent(/2 pagas este mês\s*R\$\s3\.080,00/)
    expect(pagas).toHaveAttribute('aria-expanded', 'false')
    // fechada, a lista não existe: o aria-controls só aponta para ela aberta
    expect(pagas).not.toHaveAttribute('aria-controls')
    expect(within(secao).queryByRole('list', { name: 'Pagas este mês' })).not.toBeInTheDocument()
    await user.click(pagas)
    expect(pagas).toHaveAttribute('aria-expanded', 'true')
    const abertas = within(secao).getByRole('list', { name: 'Pagas este mês' })
    expect(pagas).toHaveAttribute('aria-controls', abertas.id)
    expect(within(abertas).getByRole('button', { name: /^Aluguel: Paga · 05\/12/ })).toBeInTheDocument()
    expect(within(abertas).getByRole('button', { name: /^Condomínio: Paga · 08\/12/ })).toBeInTheDocument()
    // a paga abre o Detalhe (que tem o desfazer)
    await user.click(within(abertas).getByRole('button', { name: /^Aluguel/ }))
    expect(screen.getByRole('dialog', { name: 'Aluguel' })).toBeInTheDocument()
    await user.click(pagas)
    expect(pagas).toHaveAttribute('aria-expanded', 'false')
  })

  it('saques a restituir dos dois: o meu com Restituir, o do outro só leitura; sem restituídos, sem a linha', async () => {
    montar()
    const secao = await screen.findByRole('region', { name: /Saques a restituir/ })
    expect(within(secao).getByRole('heading')).toHaveTextContent('Saques a restituir · 2')
    expect(within(secao).getByRole('button', { name: 'Restituir Farmácia' })).toBeInTheDocument()
    expect(within(secao).queryByRole('button', { name: /Presente da mãe/ })).not.toBeInTheDocument()
    expect(secao).toHaveTextContent('Só leitura')
    expect(within(secao).queryByRole('button', { name: /restituíd/ })).not.toBeInTheDocument()
  })

  it('restituídos do mês numa linha recolhível: o meu abre o Editar saque, o do outro é só leitura', async () => {
    const meu = saque('cinema', 'Cinema', '2026-12-04', 'lazer', 4000, 'userA', 4000)
    const dela = saque('taxi', 'Táxi', '2026-12-07', 'lazer', 3000, 'userB', 3000)
    const { user } = montar({ 'GET /api/month?month=2026-12': () => json(200, { ...MES_API, withdrawals: [FARMACIA, meu, PRESENTE, dela] }) })
    const secao = await screen.findByRole('region', { name: /Saques a restituir/ })
    const linha = within(secao).getByRole('button', { name: /2 restituídos este mês/ })
    expect(linha).toHaveTextContent(/2 restituídos este mês\s*R\$\s70,00/)
    await user.click(linha)
    const lista = within(secao).getByRole('list', { name: 'Restituídos este mês' })
    expect(within(lista).getByText('Táxi')).toBeInTheDocument()
    expect(within(lista).queryByRole('button', { name: /Táxi/ })).not.toBeInTheDocument()
    // quitado não tem Restituir: o selo "Restituído" (o do outro continua "Só leitura")
    expect(within(lista).queryByRole('button', { name: /^Restituir/ })).not.toBeInTheDocument()
    expect(within(lista).getAllByText('Restituído')).toHaveLength(1)
    // feature 23: o quitado mostra o valor do saque, não "Falta R$ 0,00"
    const cinema = within(lista).getByRole('button', { name: 'Cinema: saque restituído, R$\u00a040,00' })
    expect(cinema.closest('.linha-saque')).toHaveTextContent(/Valor\s*R\$\s40,00/)
    expect(within(lista).queryByText('Falta')).not.toBeInTheDocument()
    await user.click(cinema)
    expect(screen.getByRole('dialog', { name: 'Editar saque' })).toBeInTheDocument()
  })

  it('sem devolução (feature 20): linha recolhível própria com o selo, fora dos restituídos; as sobras vêm líquidas da API', async () => {
    const pizza = { ...saque('pizza', 'Pizza', '2026-12-16', 'lazer', 2000, 'userA', 0), remaining: 0, from_leftovers: true }
    const { user } = montar({
      'GET /api/month?month=2026-12': () =>
        json(200, { ...MES_API, balance: 81740, composition: { ...MES_API.composition, paid_leftovers: 1740 }, withdrawals: [FARMACIA, PRESENTE, pizza] }),
    })
    const card = await screen.findByRole('region', { name: 'Saldo reservado · conta conjunta' })
    expect(within(within(card).getByRole('list', { name: 'De onde vem o saldo' })).getAllByRole('listitem')[2]).toHaveTextContent(
      /Sobras de contas pagas\s*\+R\$\s17,40/,
    )
    // o total de saques fecha: restituído + falta + sem devolução
    const totais = within(screen.getByRole('list', { name: 'Totais do mês' })).getAllByRole('listitem')[2]!
    expect(totais).toHaveTextContent(/restituído R\$\s150,00 · falta R\$\s350,00 · sem devolução R\$\s20,00.*R\$\s520,00/)
    const secao = screen.getByRole('region', { name: /Saques a restituir/ })
    expect(within(secao).getByRole('heading')).toHaveTextContent('Saques a restituir · 2')
    expect(within(secao).queryByRole('button', { name: /restituídos? este mês/ })).not.toBeInTheDocument()
    const linha = within(secao).getByRole('button', { name: /1 sem devolução este mês/ })
    expect(linha).toHaveTextContent(/1 sem devolução este mês\s*R\$\s20,00/)
    await user.click(linha)
    const lista = within(secao).getByRole('list', { name: 'Sem devolução este mês' })
    expect(within(lista).getByText('Sem devolução', { selector: '.saque-sem-devolucao' })).toBeInTheDocument()
    expect(within(lista).queryByRole('button', { name: /^Restituir/ })).not.toBeInTheDocument()
    expect(within(lista).queryByRole('progressbar')).not.toBeInTheDocument()
    await user.click(within(lista).getByRole('button', { name: 'Pizza: saque sem devolução, R$\u00a020,00' }))
    expect(screen.getByRole('dialog', { name: 'Editar saque' })).toBeInTheDocument()
  })

  it('só um sem devolução no mês: a seção não diz "Nenhum saque a restituir."', async () => {
    const pizza = { ...saque('pizza', 'Pizza', '2026-12-16', 'lazer', 2000, 'userA', 0), remaining: 0, from_leftovers: true }
    montar({
      'GET /api/month?month=2026-12': () => json(200, { ...MES_API, withdrawals: [pizza] }),
      'GET /api/bills?month=2026-12&user=all': () =>
        json(
          200,
          CONTAS_TODOS.filter((c) => c.kind === 'expense'),
        ),
    })
    const secao = await screen.findByRole('region', { name: /Saques a restituir/ })
    expect(within(secao).queryByText('Nenhum saque a restituir.')).not.toBeInTheDocument()
    expect(within(secao).getByRole('button', { name: /1 sem devolução este mês/ })).toBeInTheDocument()
  })

  it('separar pela Gestão recarrega tudo e avisa a Casca', async () => {
    const luz = MES_API.expenses.find((d) => d.id === 'luz')!
    const separada = { ...luz, status: 'reserved' as const, reservation: { user_id: 'userA', amount: 21000, date: '2026-12-16' } }
    const { fetchMock, onMudou, user } = montar({
      'GET /api/balance': () => json(200, { balance: 83740 }),
      'POST /api/expenses/reserve': () => json(200, { expense: separada }),
      'GET /api/month?month=2026-12': [() => json(200, MES_API), () => json(200, { ...MES_API, balance: 104740 })],
    })
    await user.click(await screen.findByRole('button', { name: 'Separar Luz' }))
    await user.click(within(screen.getByRole('dialog', { name: 'Separar dinheiro' })).getByRole('button', { name: /^Separar R\$/ }))
    await waitFor(() => expect(screen.getByTestId('saldo')).toHaveTextContent('R$ 1.047,40'))
    expect(fetchMock.mock.calls.filter(([u]) => String(u) === '/api/bills?month=2026-12&user=all')).toHaveLength(2)
    expect(onMudou).toHaveBeenCalledTimes(1)
  })

  it('rodapé (feature 17): separado, esperando e pago do mês dos dois, fechando o cartão das despesas', async () => {
    montar()
    const secao = await screen.findByRole('region', { name: /Despesas em aberto/ })
    const rodape = within(secao).getByRole('list', { name: 'Despesas do mês por estado' })
    const [separado, esperando, pago] = within(rodape).getAllByRole('listitem')
    expect(separado).toHaveTextContent(/Separado\s*R\$\s1\.150,00/)
    expect(esperando).toHaveTextContent(/Esperando separação\s*R\$\s899,90/)
    expect(pago).toHaveTextContent(/Pago até agora\s*R\$\s3\.080,00/)
    // o rodapé fecha o cartão, depois da linha "pagas este mês" (como na Home)
    expect(secao.querySelector('.cartao-contas')!.lastElementChild).toBe(rodape)
    // o "Totais do mês" continua sendo só o card de cima
    expect(screen.getAllByRole('list', { name: 'Totais do mês' })).toHaveLength(1)
  })

  it('rodapé (feature 17): separar pela Gestão passa o valor de Esperando para Separado', async () => {
    const luz = MES_API.expenses.find((d) => d.id === 'luz')!
    const separada = { ...luz, status: 'reserved' as const, reservation: { user_id: 'userA', amount: 21000, date: '2026-12-16' } }
    const mesDepois = { ...MES_API, expenses: MES_API.expenses.map((d) => (d.id === 'luz' ? separada : d)) }
    const { user } = montar({
      'GET /api/balance': () => json(200, { balance: 104740 }),
      'POST /api/expenses/reserve': () => json(200, { expense: separada }),
      'GET /api/month?month=2026-12': [() => json(200, MES_API), () => json(200, mesDepois)],
    })
    await user.click(await screen.findByRole('button', { name: 'Separar Luz' }))
    await user.click(within(screen.getByRole('dialog', { name: 'Separar dinheiro' })).getByRole('button', { name: /^Separar R\$/ }))
    // Luz é R$ 210,00: sai de Esperando (899,90 → 689,90) e entra em Separado (1.150,00 → 1.360,00)
    const rodape = () => screen.getByRole('list', { name: 'Despesas do mês por estado' })
    await waitFor(() => expect(rodape()).toHaveTextContent(/Separado\s*R\$\s1\.360,00/))
    expect(rodape()).toHaveTextContent(/Esperando separação\s*R\$\s689,90/)
  })

  it('carregando e erro com tentar de novo', async () => {
    const { user } = montar({ 'GET /api/month?month=2026-12': [() => json(500, {}), () => json(200, MES_API)] })
    expect(screen.getByRole('status', { name: 'Carregando' })).toBeInTheDocument()
    expect(await screen.findByText('Não deu para carregar a Gestão.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(await screen.findByTestId('saldo')).toHaveTextContent('R$ 837,40')
  })

  it('listas vazias: os textos curtos', async () => {
    montar({
      'GET /api/bills?month=2026-12&user=all': () => json(200, []),
      'GET /api/month?month=2026-12': () => json(200, { ...MES_API, expenses: [], withdrawals: [] }),
    })
    expect(await screen.findByText('Nenhuma despesa em aberto.')).toBeInTheDocument()
    expect(screen.getByText('Nenhum saque a restituir.')).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Despesas do mês por estado' })).not.toBeInTheDocument()
  })
})
