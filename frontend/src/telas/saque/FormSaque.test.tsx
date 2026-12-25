import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Saque } from '../../api/saques'
import { json, mockApi } from '../../test-api'
import FormSaque from './FormSaque'
import { FARMACIA, SAUDE, userA, userB } from './fixtures-teste'

type Rotas = Parameters<typeof mockApi>[0]

function montar(rotas: Rotas = {}, saque?: Saque) {
  const fetchMock = mockApi({
    'GET /api/balance': () => json(200, { balance: 83740 }),
    'GET /api/categories': () => json(200, [SAUDE]),
    'GET /api/leftovers': () => json(200, { available: 3740 }),
    ...rotas,
  })
  const onSalvo = vi.fn<(s: Saque) => void>()
  const onMudou = vi.fn<() => void>()
  const onExcluido = vi.fn<() => void>()
  const onFechar = vi.fn<() => void>()
  const onDesatualizada = vi.fn<() => void>()
  const onCategoriaNova = vi.fn<() => void>()
  render(
    <FormSaque
      eu={userA}
      users={[userA, userB]}
      today="2026-12-16"
      saque={saque}
      onSalvo={onSalvo}
      onMudou={onMudou}
      onExcluido={onExcluido}
      onFechar={onFechar}
      onDesatualizada={onDesatualizada}
      onCategoriaNova={onCategoriaNova}
    />,
  )
  return { user: userEvent.setup(), fetchMock, onSalvo, onMudou, onExcluido, onFechar, onDesatualizada, onCategoriaNova }
}

const form = (nome: string) => screen.getByRole('dialog', { name: nome })
const corpoDe = (fetchMock: ReturnType<typeof mockApi>, metodo: string, url: string) => {
  const chamada = fetchMock.mock.calls.find(([u, init]) => init?.method === metodo && String(u) === url)
  return chamada ? JSON.parse(String(chamada[1]!.body)) : undefined
}

async function valor(user: ReturnType<typeof userEvent.setup>, dialogo: HTMLElement, teclas: string) {
  await user.click(within(dialogo).getByRole('button', { name: /Toque para calcular/ }))
  const calc = screen.getByRole('dialog', { name: 'Calculadora' })
  await user.click(within(calc).getByRole('button', { name: 'Limpar' }))
  await user.keyboard(teclas)
  await user.click(within(calc).getByRole('button', { name: /^Usar R\$/ }))
}

async function escolherSaude(user: ReturnType<typeof userEvent.setup>, dialogo: HTMLElement) {
  await user.click(within(dialogo).getByRole('button', { name: /Categoria/ }))
  await user.click(await within(screen.getByRole('dialog', { name: 'Escolher categoria' })).findByRole('button', { name: 'Saúde' }))
}

async function criarCarro(user: ReturnType<typeof userEvent.setup>, dialogo: HTMLElement) {
  await user.click(within(dialogo).getByRole('button', { name: /Categoria/ }))
  await user.click(await within(screen.getByRole('dialog', { name: 'Escolher categoria' })).findByRole('button', { name: 'Nova categoria' }))
  const nova = screen.getByRole('dialog', { name: 'Nova categoria' })
  await user.type(within(nova).getByLabelText('Nome'), 'Carro')
  await user.click(within(nova).getByRole('button', { name: 'Salvar' }))
  await within(dialogo).findByRole('button', { name: /Categoria.*Carro/ })
}

describe('Novo saque', () => {
  it('os campos: valor, data de hoje, descrição, categoria e responsável (quem está logado)', async () => {
    montar()
    const f = form('Novo saque')
    expect(within(f).getByRole('button', { name: /Toque para calcular/ })).toHaveTextContent('R$ 0,00')
    expect(within(f).getByLabelText('Data')).toHaveValue('2026-12-16')
    expect(within(f).getByLabelText('Nome')).toHaveValue('')
    expect(within(f).getByLabelText('Descrição')).toHaveValue('')
    const quem = within(f).getByRole('group', { name: 'Responsável · quem devolve' })
    expect(within(quem).getByRole('radio', { name: /UserA · você/ })).toBeChecked()
    expect(within(f).queryByText('Frequência')).not.toBeInTheDocument()
    expect(within(f).getByRole('button', { name: 'Salvar saque' })).toBeInTheDocument()
  })

  it('a prévia do saldo tira o valor (R$ 837,40 → R$ 637,40) e salvar manda o saque', async () => {
    const novo = { ...FARMACIA, id: 'novo', name: 'Mercado', description: 'da semana', repaid: 0, remaining: 20000, repayments: [] }
    const { user, fetchMock, onSalvo } = montar({ 'POST /api/withdrawals': () => json(201, { withdrawal: novo }) })
    const f = form('Novo saque')
    await valor(user, f, '200')
    expect(await within(f).findByTestId('previa-saldo')).toHaveTextContent(/R\$ 837,40.*R\$ 637,40/)
    await user.type(within(f).getByLabelText('Nome'), ' Mercado ')
    await user.type(within(f).getByLabelText('Descrição'), ' da semana ')
    await escolherSaude(user, f)
    await user.click(within(f).getByRole('radio', { name: /UserB/ }))
    await user.click(within(f).getByRole('button', { name: 'Salvar saque' }))
    await waitFor(() => expect(onSalvo).toHaveBeenCalledWith(novo))
    expect(corpoDe(fetchMock, 'POST', '/api/withdrawals')).toEqual({
      date: '2026-12-16',
      name: 'Mercado',
      description: 'da semana',
      category_id: 'saude',
      amount: 20000,
      responsible_user_id: 'userB',
    })
  })

  it('sem valor, descrição ou categoria: avisa no campo e não manda', async () => {
    const { user, fetchMock } = montar()
    const f = form('Novo saque')
    await user.click(within(f).getByRole('button', { name: 'Salvar saque' }))
    expect(within(f).getByText('Digite o valor.')).toBeInTheDocument()
    expect(within(f).getByText('Dê um nome para o saque.')).toBeInTheDocument()
    expect(within(f).getByText('Escolha a categoria.')).toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false)
  })

  it('nova categoria (24): criada dali mesmo, já vem escolhida e o saque vai com ela', async () => {
    const carro = { id: 'cat_x', name: 'Carro', color: '#7C9CFF', icon: 'house' }
    const novo = { ...FARMACIA, id: 'novo', name: 'Pneu', category_id: 'cat_x', repaid: 0, remaining: 1000, repayments: [] }
    const { user, fetchMock, onSalvo, onCategoriaNova } = montar({
      'POST /api/categories': () => json(201, { category: carro }),
      'POST /api/withdrawals': () => json(201, { withdrawal: novo }),
    })
    const f = form('Novo saque')
    await valor(user, f, '10')
    await user.type(within(f).getByLabelText('Nome'), 'Pneu')
    await criarCarro(user, f)
    expect(onCategoriaNova).toHaveBeenCalledOnce()
    // reabrir: a nova está na lista, marcada
    await user.click(within(f).getByRole('button', { name: /Categoria.*Carro/ }))
    expect(within(screen.getByRole('dialog', { name: 'Escolher categoria' })).getByRole('button', { name: 'Carro' })).toHaveAttribute('aria-pressed', 'true')
    await user.keyboard('{Escape}')
    await user.click(within(f).getByRole('button', { name: 'Salvar saque' }))
    await waitFor(() => expect(onSalvo).toHaveBeenCalledWith(novo))
    expect(corpoDe(fetchMock, 'POST', '/api/withdrawals')).toMatchObject({ name: 'Pneu', amount: 1000, category_id: 'cat_x' })
  })

  it('categoria excluída no meio: o campo pede outra', async () => {
    const { user } = montar({ 'POST /api/withdrawals': () => json(400, { error: 'invalid_category' }) })
    const f = form('Novo saque')
    await valor(user, f, '10')
    await user.type(within(f).getByLabelText('Nome'), 'x')
    await escolherSaude(user, f)
    await user.click(within(f).getByRole('button', { name: 'Salvar saque' }))
    expect(await within(f).findByText('Essa categoria foi excluída. Escolha outra.')).toBeInTheDocument()
  })

  it('nome recusado pela API: o aviso no campo Nome', async () => {
    const { user } = montar({ 'POST /api/withdrawals': () => json(400, { error: 'invalid_name' }) })
    const f = form('Novo saque')
    await valor(user, f, '10')
    await user.type(within(f).getByLabelText('Nome'), 'x')
    await escolherSaude(user, f)
    await user.click(within(f).getByRole('button', { name: 'Salvar saque' }))
    expect(await within(f).findByText('Dê um nome para o saque.')).toBeInTheDocument()
  })
})

describe('Editar saque', () => {
  it('nova categoria (24): também dá para criar ao editar', async () => {
    const carro = { id: 'cat_x', name: 'Carro', color: '#7C9CFF', icon: 'house' }
    const { user, fetchMock, onSalvo } = montar(
      {
        'POST /api/categories': () => json(201, { category: carro }),
        'PUT /api/withdrawals': () => json(200, { withdrawal: { ...FARMACIA, category_id: 'cat_x' } }),
      },
      FARMACIA,
    )
    const f = form('Editar saque')
    await within(f).findByText('Saúde')
    await criarCarro(user, f)
    await user.click(within(f).getByRole('button', { name: 'Salvar alterações' }))
    await waitFor(() => expect(onSalvo).toHaveBeenCalled())
    expect(corpoDe(fetchMock, 'PUT', '/api/withdrawals')).toMatchObject({ id: FARMACIA.id, category_id: 'cat_x' })
  })

  it('preenchido; o responsável travado; x à esquerda e lixeira; sem prévia até o valor mudar', async () => {
    montar({}, FARMACIA)
    const f = form('Editar saque')
    expect(within(f).getByRole('button', { name: /Toque para calcular/ })).toHaveTextContent('R$ 200,00')
    expect(within(f).getByLabelText('Data')).toHaveValue('2026-12-02')
    expect(within(f).getByLabelText('Nome')).toHaveValue('Farmácia')
    expect(within(f).getByLabelText('Descrição')).toHaveValue('Remédios do mês')
    expect(await within(f).findByText('Saúde')).toBeInTheDocument()
    const quem = within(f).getByRole('group', { name: 'Responsável · quem devolve' })
    expect(within(quem).getByRole('radio', { name: /UserA · você/ })).toBeChecked()
    expect(within(quem).getByRole('radio', { name: /UserB/ })).toBeDisabled()
    expect(within(f).getByRole('button', { name: 'Fechar' })).toBeInTheDocument()
    expect(within(f).getByRole('button', { name: 'Excluir' })).toBeInTheDocument()
    expect(within(f).queryByTestId('previa-saldo')).not.toBeInTheDocument()
    expect(within(f).getByRole('button', { name: 'Salvar alterações' })).toBeInTheDocument()
  })

  it('mudar o valor mostra a diferença no saldo (R$ 837,40 → R$ 737,40) e salva sem responsável', async () => {
    const editado = { ...FARMACIA, amount: 30000, remaining: 15000 }
    const { user, fetchMock, onSalvo } = montar({ 'PUT /api/withdrawals': () => json(200, { withdrawal: editado }) }, FARMACIA)
    const f = form('Editar saque')
    await within(f).findByText('Saúde')
    await valor(user, f, '300')
    expect(await within(f).findByTestId('previa-saldo')).toHaveTextContent(/R\$ 837,40.*R\$ 737,40/)
    await user.click(within(f).getByRole('button', { name: 'Salvar alterações' }))
    await waitFor(() => expect(onSalvo).toHaveBeenCalledWith(editado))
    expect(corpoDe(fetchMock, 'PUT', '/api/withdrawals')).toEqual({
      id: 'farmacia',
      date: '2026-12-02',
      name: 'Farmácia',
      description: 'Remédios do mês',
      category_id: 'saude',
      amount: 30000,
    })
  })

  it('abaixo do devolvido: o aviso no valor', async () => {
    const { user } = montar({ 'PUT /api/withdrawals': () => json(400, { error: 'below_repaid' }) }, FARMACIA)
    const f = form('Editar saque')
    await within(f).findByText('Saúde')
    await valor(user, f, '100')
    await user.click(within(f).getByRole('button', { name: 'Salvar alterações' }))
    expect(await within(f).findByText('O valor não pode ficar abaixo do já devolvido (R$ 150,00).')).toBeInTheDocument()
  })

  it('conflito: o aviso geral e a lista de trás recarrega', async () => {
    const { user, onDesatualizada } = montar({ 'PUT /api/withdrawals': () => json(409, { error: 'conflict' }) }, FARMACIA)
    const f = form('Editar saque')
    await within(f).findByText('Saúde')
    await user.click(within(f).getByRole('button', { name: 'Salvar alterações' }))
    expect(await within(f).findByText('Esse saque mudou enquanto você olhava. Feche e abra de novo.')).toBeInTheDocument()
    expect(onDesatualizada).toHaveBeenCalled()
  })

  it('desfazer a última restituição: o formulário continua aberto com o saque novo', async () => {
    const semRestituicao = { ...FARMACIA, repaid: 0, remaining: 20000, repayments: [] }
    const { user, fetchMock, onMudou, onSalvo } = montar({ 'POST /api/withdrawals/undo': () => json(200, { withdrawal: semRestituicao }) }, FARMACIA)
    const f = form('Editar saque')
    const botao = within(f).getByRole('button', { name: 'Desfazer última restituição · R$ 150,00 em 09/12' })
    expect(f).toHaveTextContent('Tira R$ 150,00 do saldo.')
    await user.click(botao)
    await waitFor(() => expect(onMudou).toHaveBeenCalled())
    expect(corpoDe(fetchMock, 'POST', '/api/withdrawals/undo')).toEqual({ id: 'farmacia' })
    expect(form('Editar saque')).toBeInTheDocument()
    expect(within(f).queryByRole('button', { name: /Desfazer/ })).not.toBeInTheDocument()
    expect(onSalvo).not.toHaveBeenCalled()
  })

  it('sem restituição, não há desfazer', () => {
    montar({}, { ...FARMACIA, repaid: 0, remaining: 20000, repayments: [] })
    expect(within(form('Editar saque')).queryByRole('button', { name: /Desfazer/ })).not.toBeInTheDocument()
  })

  it('excluir: o diálogo diz o que volta ao saldo; confirmar exclui', async () => {
    const { user, fetchMock, onExcluido } = montar({ 'POST /api/withdrawals/delete': () => new Response(null, { status: 204 }) }, FARMACIA)
    await user.click(within(form('Editar saque')).getByRole('button', { name: 'Excluir' }))
    const dialogo = screen.getByRole('dialog', { name: 'Excluir “Farmácia”?' })
    expect(dialogo).toHaveTextContent('Saque de R$ 200,00 em 02/12.')
    expect(dialogo).toHaveTextContent('Devolve R$ 50,00 ao saldo.')
    await user.click(within(dialogo).getByRole('button', { name: 'Excluir' }))
    await waitFor(() => expect(onExcluido).toHaveBeenCalled())
    expect(corpoDe(fetchMock, 'POST', '/api/withdrawals/delete')).toEqual({ id: 'farmacia' })
  })

  it('o voltar fecha só o diálogo de excluir; o "Editar saque" continua', async () => {
    const { user, onFechar } = montar({}, FARMACIA)
    await user.click(within(form('Editar saque')).getByRole('button', { name: 'Excluir' }))
    expect(screen.getByRole('dialog', { name: 'Excluir “Farmácia”?' })).toBeInTheDocument()
    act(() => {
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    expect(screen.queryByRole('dialog', { name: 'Excluir “Farmácia”?' })).not.toBeInTheDocument()
    expect(form('Editar saque')).toBeInTheDocument()
    expect(onFechar).not.toHaveBeenCalled()
  })

  it('excluir com 403: o aviso fica no diálogo', async () => {
    const { user, onExcluido } = montar({ 'POST /api/withdrawals/delete': () => json(403, { error: 'not_responsible' }) }, FARMACIA)
    await user.click(within(form('Editar saque')).getByRole('button', { name: 'Excluir' }))
    const dialogo = screen.getByRole('dialog', { name: 'Excluir “Farmácia”?' })
    await user.click(within(dialogo).getByRole('button', { name: 'Excluir' }))
    expect(await within(dialogo).findByRole('alert')).toHaveTextContent('Só quem fez o saque pode mexer nele.')
    expect(onExcluido).not.toHaveBeenCalled()
  })
})

describe('Saque sem devolução (feature 20)', () => {
  const PIZZA: Saque = { ...FARMACIA, id: 'pizza', name: 'Pizza', description: '', amount: 2000, repaid: 0, remaining: 0, repayments: [], from_leftovers: true }
  const interruptor = (f: HTMLElement) => within(f).getByRole('switch', { name: 'Sacar das sobras · não precisa devolver' })

  it('o interruptor com o limite; ligado, salvar manda from_leftovers', async () => {
    const { user, fetchMock, onSalvo } = montar({ 'POST /api/withdrawals': () => json(201, { withdrawal: PIZZA }) })
    const f = form('Novo saque')
    const chave = interruptor(f)
    expect(chave).not.toBeChecked()
    await waitFor(() => expect(chave).toBeEnabled())
    expect(chave).toHaveAccessibleDescription(/Até R\$\s37,40, o que sobrou das contas pagas\./)
    await user.click(chave)
    expect(chave).toBeChecked()
    await valor(user, f, '20')
    await user.type(within(f).getByLabelText('Nome'), 'Pizza')
    await escolherSaude(user, f)
    await user.click(within(f).getByRole('button', { name: 'Salvar saque' }))
    await waitFor(() => expect(onSalvo).toHaveBeenCalledWith(PIZZA))
    expect(corpoDe(fetchMock, 'POST', '/api/withdrawals')).toMatchObject({ amount: 2000, from_leftovers: true })
  })

  it('acima das sobras: o aviso no valor e nada é enviado', async () => {
    const { user, fetchMock } = montar()
    const f = form('Novo saque')
    await waitFor(() => expect(interruptor(f)).toBeEnabled())
    await user.click(interruptor(f))
    await valor(user, f, '40')
    await user.type(within(f).getByLabelText('Nome'), 'Pizza')
    await escolherSaude(user, f)
    await user.click(within(f).getByRole('button', { name: 'Salvar saque' }))
    expect(within(f).getByRole('alert')).toHaveTextContent(/Acima das sobras: até R\$\s37,40\./)
    expect(corpoDe(fetchMock, 'POST', '/api/withdrawals')).toBeUndefined()
  })

  it('a API recusa (as sobras mudaram): relê e o aviso traz o limite novo', async () => {
    const { user } = montar({
      'POST /api/withdrawals': () => json(400, { error: 'exceeds_leftovers' }),
      'GET /api/leftovers': [() => json(200, { available: 3740 }), () => json(200, { available: 740 })],
    })
    const f = form('Novo saque')
    await waitFor(() => expect(interruptor(f)).toBeEnabled())
    await user.click(interruptor(f))
    await valor(user, f, '30')
    await user.type(within(f).getByLabelText('Nome'), 'Pizza')
    await escolherSaude(user, f)
    await user.click(within(f).getByRole('button', { name: 'Salvar saque' }))
    expect(await within(f).findByRole('alert')).toHaveTextContent(/Acima das sobras: até R\$\s7,40\./)
    expect(interruptor(f)).toHaveAccessibleDescription(/Até R\$\s7,40/)
  })

  it('conflito (409) ao lançar das sobras: relê as sobras para a próxima tentativa', async () => {
    const { user } = montar({
      'POST /api/withdrawals': () => json(409, { error: 'conflict' }),
      'GET /api/leftovers': [() => json(200, { available: 3740 }), () => json(200, { available: 1240 })],
    })
    const f = form('Novo saque')
    await waitFor(() => expect(interruptor(f)).toBeEnabled())
    await user.click(interruptor(f))
    await valor(user, f, '20')
    await user.type(within(f).getByLabelText('Nome'), 'Pizza')
    await escolherSaude(user, f)
    await user.click(within(f).getByRole('button', { name: 'Salvar saque' }))
    await waitFor(() => expect(interruptor(f)).toHaveAccessibleDescription(/Até R\$\s12,40/))
  })

  it('as sobras acabaram depois de ligar: dá para desligar e lançar como saque normal', async () => {
    const { user, onSalvo, fetchMock } = montar({
      'POST /api/withdrawals': [() => json(400, { error: 'exceeds_leftovers' }), () => json(201, { withdrawal: FARMACIA })],
      'GET /api/leftovers': [() => json(200, { available: 3740 }), () => json(200, { available: 0 })],
    })
    const f = form('Novo saque')
    await waitFor(() => expect(interruptor(f)).toBeEnabled())
    await user.click(interruptor(f))
    await valor(user, f, '20')
    await user.type(within(f).getByLabelText('Nome'), 'Pizza')
    await escolherSaude(user, f)
    await user.click(within(f).getByRole('button', { name: 'Salvar saque' }))
    await within(f).findByText('Não há sobras para sacar.')
    expect(interruptor(f)).toBeChecked()
    expect(interruptor(f)).toBeEnabled()
    await user.click(interruptor(f))
    expect(interruptor(f)).toBeDisabled()
    await user.click(within(f).getByRole('button', { name: 'Salvar saque' }))
    await waitFor(() => expect(onSalvo).toHaveBeenCalled())
    const posts = fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST')
    expect(posts).toHaveLength(2)
    expect(JSON.parse(String(posts[1]![1]!.body))).not.toHaveProperty('from_leftovers')
  })

  it('diminuir um sem devolução vale mesmo com as sobras negativas', async () => {
    const pizza = { ...PIZZA, amount: 3740 }
    const { user, fetchMock } = montar(
      { 'GET /api/leftovers': () => json(200, { available: -5000 }), 'PUT /api/withdrawals': () => json(200, { withdrawal: pizza }) },
      pizza,
    )
    const f = form('Editar saque')
    await within(f).findByText(/Não muda depois de lançado\./)
    await valor(user, f, '10')
    await user.click(within(f).getByRole('button', { name: 'Salvar alterações' }))
    await waitFor(() => expect(corpoDe(fetchMock, 'PUT', '/api/withdrawals')).toMatchObject({ amount: 1000 }))
  })

  it.each([
    [{ available: 0 }, 'Não há sobras para sacar.'],
    [{ available: -500 }, 'Não há sobras para sacar.'],
  ])('sem sobras (%o): desligado com o aviso', async (corpo, texto) => {
    montar({ 'GET /api/leftovers': () => json(200, corpo) })
    const f = form('Novo saque')
    expect(await within(f).findByText(texto)).toBeInTheDocument()
    expect(interruptor(f)).toBeDisabled()
  })

  it('normal desligado: o corpo não leva a marca', async () => {
    const { user, fetchMock } = montar({ 'POST /api/withdrawals': () => json(201, { withdrawal: FARMACIA }) })
    const f = form('Novo saque')
    await valor(user, f, '20')
    await user.type(within(f).getByLabelText('Nome'), 'x')
    await escolherSaude(user, f)
    await user.click(within(f).getByRole('button', { name: 'Salvar saque' }))
    await waitFor(() => expect(corpoDe(fetchMock, 'POST', '/api/withdrawals')).toBeDefined())
    expect(corpoDe(fetchMock, 'POST', '/api/withdrawals')).not.toHaveProperty('from_leftovers')
  })

  it('editar o sem devolução: interruptor travado e marcado; o limite é as sobras + o valor atual', async () => {
    const { user, fetchMock } = montar({ 'GET /api/leftovers': () => json(200, { available: 1740 }) }, PIZZA)
    const f = form('Editar saque')
    const chave = interruptor(f)
    expect(chave).toBeChecked()
    expect(chave).toBeDisabled()
    expect(await within(f).findByText(/Não muda depois de lançado\./)).toBeInTheDocument()
    expect(chave).toHaveAccessibleDescription(/Até R\$\s37,40/)
    await valor(user, f, '37,41')
    await user.click(within(f).getByRole('button', { name: 'Salvar alterações' }))
    expect(within(f).getByRole('alert')).toHaveTextContent(/Acima das sobras: até R\$\s37,40\./)
    expect(corpoDe(fetchMock, 'PUT', '/api/withdrawals')).toBeUndefined()
  })

  it('editar o normal: interruptor travado desmarcado e nenhuma leitura das sobras', async () => {
    const { fetchMock } = montar({}, FARMACIA)
    const f = form('Editar saque')
    expect(interruptor(f)).not.toBeChecked()
    expect(interruptor(f)).toBeDisabled()
    await waitFor(() => expect(fetchMock.mock.calls.some(([u]) => String(u) === '/api/categories')).toBe(true))
    expect(fetchMock.mock.calls.some(([u]) => String(u) === '/api/leftovers')).toBe(false)
  })
})
