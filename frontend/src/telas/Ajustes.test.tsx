import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { json, mockApi } from '../test-api'
import Ajustes from './Ajustes'

const moradia = { id: 'moradia', name: 'Moradia', color: '#7C9CFF', icon: 'house', count: 24 }
const moveis = { id: 'moveis', name: 'Móveis', color: '#C79BFF', icon: 'sofa', count: 12 }
const lazer = { id: 'lazer', name: 'Lazer', color: '#E58FD6', icon: 'tv', count: 1 }
const presentes = { id: 'presentes', name: 'Presentes', color: '#9BD27A', icon: 'gift', count: 0 }

const userA = { id: 'userA', name: 'UserA', color: '#8E7CFF' }
const userB = { id: 'userB', name: 'UserB', color: '#F28DB2' }
const meA = { user: userA, users: [userA, userB], today: '2026-12-16' }

const tela = (versao: number) => (
  <MemoryRouter>
    <Ajustes me={meA} versao={versao} onPerfilSalvo={() => {}} onSair={() => {}} />
  </MemoryRouter>
)
const abrir = () => render(tela(0))

describe('Ajustes: ordem', () => {
  it('Meu perfil vem antes de Categorias', async () => {
    mockApi({ 'GET /api/categories': () => json(200, []) })
    abrir()
    const titulos = await screen.findAllByRole('heading', { level: 2 })
    expect(titulos.map((t) => t.textContent)).toEqual(['Meu perfil', expect.stringMatching(/^Categorias/)])
    expect(within(screen.getByRole('region', { name: 'Meu perfil' })).getByLabelText('Nome')).toHaveValue('UserA')
  })
})

const secao = () => screen.getByRole('region', { name: /Categorias/ })

describe('Ajustes: categorias', () => {
  it('lista por nome com a contagem e o total', async () => {
    mockApi({ 'GET /api/categories': () => json(200, [moveis, moradia, presentes, lazer]) })
    abrir()
    const linhas = await within(secao()).findAllByRole('button', { name: /lançamento/ })
    expect(linhas.map((l) => l.textContent)).toEqual([
      'Lazer1 lançamento',
      'Moradia24 lançamentos',
      'Móveis12 lançamentos',
      'PresentesNenhum lançamento',
    ])
    expect(within(secao()).getByRole('heading', { name: 'Categorias · 4' })).toBeInTheDocument()
    expect(within(secao()).getByRole('button', { name: 'Nova categoria' })).toBeInTheDocument()
  })

  it('falha ao carregar avisa e tenta de novo', async () => {
    mockApi({ 'GET /api/categories': [() => json(500, {}), () => json(200, [moradia])] })
    abrir()
    expect(await screen.findByRole('alert')).toHaveTextContent('Não deu para carregar as categorias.')
    await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(await within(secao()).findByRole('button', { name: /Moradia/ })).toBeInTheDocument()
  })

  // a versao sobe com o "+" e quando a conexão volta: a leitura dela concorre
  // com a que a própria tela pediu, e as respostas podem chegar trocadas
  describe('leituras fora de ordem (24)', () => {
    function lerNaMao() {
      const respostas: ((r: Response) => void)[] = []
      mockApi({ 'GET /api/categories': () => new Promise<Response>((r) => respostas.push(r)) })
      return async (i: number, r: Response) => {
        await waitFor(() => expect(respostas.length).toBeGreaterThan(i))
        await act(async () => respostas[i]!(r))
      }
    }

    it('a lista velha que chega por último não apaga a nova', async () => {
      const responder = lerNaMao()
      const { rerender } = abrir()
      await responder(0, json(500, {}))
      await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }))
      rerender(tela(1))
      await responder(2, json(200, [moradia, lazer]))
      await responder(1, json(200, [moradia]))
      expect(within(secao()).getByRole('heading', { name: 'Categorias · 2' })).toBeInTheDocument()
    })

    it('duas falhas, a velha por último: o "Tentar de novo" continua na tela', async () => {
      const responder = lerNaMao()
      const { rerender } = abrir()
      await responder(0, json(500, {}))
      await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }))
      rerender(tela(1))
      await responder(2, json(500, {}))
      await responder(1, json(500, {}))
      expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument()
    })
  })

  it('+ Nova cria e a lista recarrega', async () => {
    const carro = { id: 'cat_x', name: 'Carro', color: '#7C9CFF', icon: 'house' }
    mockApi({
      'GET /api/categories': [() => json(200, [moradia]), () => json(200, [moradia, { ...carro, count: 0 }])],
      'POST /api/categories': () => json(201, { category: carro }),
    })
    abrir()
    await userEvent.click(await within(secao()).findByRole('button', { name: 'Nova categoria' }))
    const folha = screen.getByRole('dialog', { name: 'Nova categoria' })
    await userEvent.type(within(folha).getByLabelText('Nome'), 'Carro')
    await userEvent.click(within(folha).getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(await within(secao()).findByRole('button', { name: /Carro/ })).toBeInTheDocument()
  })

  // Oráculo (07-aceite.md): "Móveis" não pode ser excluída; depois de mover
  // para "Moradia", pode.
  it('Móveis: editar → Excluir → mover para Moradia → excluir', async () => {
    mockApi({
      'GET /api/categories': [
        () => json(200, [moradia, moveis]),
        () => json(200, [{ ...moradia, count: 36 }, { ...moveis, count: 0 }]),
        () => json(200, [{ ...moradia, count: 36 }]),
      ],
      'POST /api/categories/moveis/move': () => json(200, { moved: 12 }),
      'DELETE /api/categories/moveis': () => new Response(null, { status: 204 }),
    })
    abrir()
    await userEvent.click(await within(secao()).findByRole('button', { name: /Móveis/ }))
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Editar categoria' })).getByRole('button', { name: 'Excluir categoria' }))

    const folha = screen.getByRole('dialog', { name: 'Excluir “Móveis”' })
    expect(within(folha).getByRole('button', { name: 'Excluir categoria' })).toBeDisabled()
    await userEvent.click(within(folha).getByRole('button', { name: 'Mover 12 lançamentos para Moradia' }))
    await waitFor(() => expect(within(folha).getByRole('button', { name: 'Excluir categoria' })).toBeEnabled())
    await waitFor(() => expect(within(folha).getByRole('button', { name: 'Excluir categoria' })).toHaveFocus())
    await userEvent.click(within(folha).getByRole('button', { name: 'Excluir categoria' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(await within(secao()).findByRole('button', { name: 'Moradia, 36 lançamentos' })).toBeInTheDocument()
    expect(within(secao()).queryByRole('button', { name: /Móveis/ })).not.toBeInTheDocument()
    // a linha que abriu a folha sumiu: o foco volta para "Nova", não para o body
    await waitFor(() => expect(within(secao()).getByRole('button', { name: 'Nova categoria' })).toHaveFocus())
  })

  it('vazia: Excluir pede só a confirmação simples', async () => {
    mockApi({
      'GET /api/categories': [() => json(200, [moradia, presentes]), () => json(200, [moradia])],
      'DELETE /api/categories/presentes': () => new Response(null, { status: 204 }),
    })
    abrir()
    await userEvent.click(await within(secao()).findByRole('button', { name: /Presentes/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Excluir categoria' }))
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Excluir “Presentes”?' })).getByRole('button', { name: 'Excluir' }))
    await waitFor(() => expect(within(secao()).queryByRole('button', { name: /Presentes/ })).not.toBeInTheDocument())
  })
})
