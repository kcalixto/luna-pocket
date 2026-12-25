import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { Categoria } from '../../api/categorias'
import { json, mockApi } from '../../test-api'
import EscolherCategoria from './EscolherCategoria'

const moradia = { id: 'moradia', name: 'Moradia', color: '#7C9CFF', icon: 'house', count: 2 }
const contas = { id: 'contas', name: 'Contas da casa', color: '#4FC3D9', icon: 'lightbulb', count: 2 }
const carro = { id: 'cat_x', name: 'Carro', color: '#7C9CFF', icon: 'house' }

// o formulário por trás: guarda a lista e a escolhida, e deixa reabrir a folha
function Formulario({ inicial, onEscolher, onCriada }: { inicial: Categoria[] | null | undefined; onEscolher: (c: Categoria) => void; onCriada: (c: Categoria) => void }) {
  const [lista, setLista] = useState(inicial)
  const [aberta, setAberta] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setAberta(true)}>
        Categoria
      </button>
      {aberta && (
        <EscolherCategoria
          categorias={lista}
          atual="moradia"
          onEscolher={(c) => {
            onEscolher(c)
            setAberta(false)
          }}
          onCriada={(c) => {
            onCriada(c)
            setLista((l) => l && [...l, c])
          }}
          onTentarDeNovo={() => {}}
          onFechar={() => setAberta(false)}
        />
      )}
    </>
  )
}

async function abrir(inicial: Categoria[] | null | undefined) {
  const onEscolher = vi.fn<(c: Categoria) => void>()
  const onCriada = vi.fn<(c: Categoria) => void>()
  const user = userEvent.setup()
  render(<Formulario inicial={inicial} onEscolher={onEscolher} onCriada={onCriada} />)
  await user.click(screen.getByRole('button', { name: 'Categoria' }))
  return { user, onEscolher, onCriada }
}

const lista = () => screen.getByRole('dialog', { name: 'Escolher categoria' })
const nova = () => screen.getByRole('dialog', { name: 'Nova categoria' })
const nomes = () => within(lista()).getAllByRole('listitem').map((li) => li.textContent)

describe('EscolherCategoria', () => {
  it('lista por nome, com "Nova categoria" depois dela', async () => {
    await abrir([moradia, contas])
    expect(nomes()).toEqual(['Contas da casa', 'Moradia'])
    const botoes = within(lista()).getAllByRole('button')
    expect(botoes.at(-1)).toHaveAccessibleName('Nova categoria')
  })

  it('sem categorias: avisa e oferece criar', async () => {
    await abrir([])
    expect(within(lista()).getByText('Nenhuma categoria ainda.')).toBeInTheDocument()
    expect(within(lista()).getByRole('button', { name: 'Nova categoria' })).toBeInTheDocument()
  })

  it.each([
    ['carregando', undefined],
    ['com erro', null],
  ])('%s: sem o botão de criar', async (_, categorias) => {
    await abrir(categorias)
    expect(within(lista()).queryByRole('button', { name: 'Nova categoria' })).not.toBeInTheDocument()
  })

  it('criar avisa quem guarda a lista, escolhe a nova e fecha as duas folhas', async () => {
    const fetchMock = mockApi({ 'POST /api/categories': () => json(201, { category: carro }) })
    const { user, onEscolher, onCriada } = await abrir([moradia, contas])
    await user.click(within(lista()).getByRole('button', { name: 'Nova categoria' }))
    await user.type(within(nova()).getByLabelText('Nome'), 'Carro')
    await user.click(within(nova()).getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(fetchMock).toHaveBeenCalledOnce()
    expect(onCriada).toHaveBeenCalledExactlyOnceWith({ ...carro, count: 0 })
    expect(onEscolher).toHaveBeenCalledExactlyOnceWith({ ...carro, count: 0 })
  })

  it('fechar "Nova categoria" volta para a lista, sem criar nada', async () => {
    const fetchMock = mockApi({})
    const { user, onEscolher, onCriada } = await abrir([moradia, contas])
    await user.click(within(lista()).getByRole('button', { name: 'Nova categoria' }))
    await user.type(within(nova()).getByLabelText('Nome'), 'Carro')
    await user.click(within(nova()).getByRole('button', { name: 'Fechar' }))
    expect(screen.queryByRole('dialog', { name: 'Nova categoria' })).not.toBeInTheDocument()
    expect(nomes()).toEqual(['Contas da casa', 'Moradia'])
    expect(fetchMock).not.toHaveBeenCalled()
    expect(onCriada).not.toHaveBeenCalled()
    expect(onEscolher).not.toHaveBeenCalled()
  })

  it('fechada com o salvar em curso: a nova entra na lista, mas não troca a escolhida', async () => {
    let responder: (r: Response) => void = () => {}
    mockApi({ 'POST /api/categories': () => new Promise<Response>((r) => (responder = r)) })
    const { user, onEscolher, onCriada } = await abrir([moradia, contas])
    await user.click(within(lista()).getByRole('button', { name: 'Nova categoria' }))
    await user.type(within(nova()).getByLabelText('Nome'), 'Carro')
    await user.click(within(nova()).getByRole('button', { name: 'Salvar' }))
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Nova categoria' })).not.toBeInTheDocument()
    responder(json(201, { category: carro }))
    await waitFor(() => expect(nomes()).toEqual(['Carro', 'Contas da casa', 'Moradia']))
    expect(onCriada).toHaveBeenCalledOnce()
    expect(onEscolher).not.toHaveBeenCalled()
  })

  it('fechada e reaberta com o primeiro salvar em curso: a resposta não fecha a que está sendo digitada', async () => {
    let responder: (r: Response) => void = () => {}
    mockApi({ 'POST /api/categories': () => new Promise<Response>((r) => (responder = r)) })
    const { user, onEscolher, onCriada } = await abrir([moradia, contas])
    await user.click(within(lista()).getByRole('button', { name: 'Nova categoria' }))
    await user.type(within(nova()).getByLabelText('Nome'), 'Carro')
    await user.click(within(nova()).getByRole('button', { name: 'Salvar' }))
    await user.keyboard('{Escape}')
    await user.click(within(lista()).getByRole('button', { name: 'Nova categoria' }))
    await user.type(within(nova()).getByLabelText('Nome'), 'Viagem')
    responder(json(201, { category: carro }))
    await waitFor(() => expect(onCriada).toHaveBeenCalledOnce())
    expect(onEscolher).not.toHaveBeenCalled()
    expect(within(nova()).getByLabelText('Nome')).toHaveValue('Viagem')
  })

  it('nome repetido: o aviso aparece e as folhas ficam abertas', async () => {
    mockApi({ 'POST /api/categories': () => json(409, { error: 'name_taken' }) })
    const { user, onEscolher, onCriada } = await abrir([moradia, contas])
    await user.click(within(lista()).getByRole('button', { name: 'Nova categoria' }))
    await user.type(within(nova()).getByLabelText('Nome'), 'moradia')
    await user.click(within(nova()).getByRole('button', { name: 'Salvar' }))
    expect(await within(nova()).findByRole('alert')).toHaveTextContent('Já existe uma categoria com esse nome.')
    expect(onCriada).not.toHaveBeenCalled()
    expect(onEscolher).not.toHaveBeenCalled()
  })
})
