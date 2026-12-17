import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { Categoria } from '../../api/categorias'
import { json, mockApi } from '../../test-api'
import ExcluirCategoria from './ExcluirCategoria'

const moradia = { id: 'moradia', name: 'Moradia', color: '#7C9CFF', icon: 'house', count: 24 }
const contas = { id: 'contas', name: 'Contas da casa', color: '#4FC3D9', icon: 'lightbulb', count: 48 }
const moveis = { id: 'moveis', name: 'Móveis', color: '#C79BFF', icon: 'sofa', count: 12 }

// o pai recarrega a lista depois de mover: aqui, a contagem nova chega por prop
function ComPai({ inicial, depois, onExcluida }: { inicial: Categoria; depois: Categoria; onExcluida: () => void }) {
  const [cat, setCat] = useState(inicial)
  return (
    <ExcluirCategoria
      categoria={cat}
      outras={[moradia, contas]}
      onMudou={async () => {
        setCat(depois)
        return true
      }}
      onExcluida={onExcluida}
      onFechar={() => {}}
    />
  )
}

describe('ExcluirCategoria', () => {
  it('com lançamentos: aviso, etapa 1, Excluir travado até mover; depois libera', async () => {
    const fetchMock = mockApi({
      'POST /api/categories/moveis/move': () => json(200, { moved: 12 }),
      'DELETE /api/categories/moveis': () => new Response(null, { status: 204 }),
    })
    const onExcluida = vi.fn<() => void>()
    render(<ComPai inicial={moveis} depois={{ ...moveis, count: 0 }} onExcluida={onExcluida} />)

    expect(screen.getByRole('dialog', { name: 'Excluir “Móveis”' })).toBeInTheDocument()
    expect(screen.getByText(/Esta categoria tem/)).toHaveTextContent('Esta categoria tem 12 lançamentos. Para excluir, mova todos para outra categoria primeiro.')
    expect(screen.getByText('Mover lançamentos').closest('li')).toHaveAttribute('aria-current', 'step')
    expect(screen.getByRole('group', { name: 'Mover os 12 lançamentos para' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Moradia' })).toBeChecked()
    expect(screen.getByRole('button', { name: 'Excluir categoria' })).toBeDisabled()
    expect(screen.getByText('Libera quando ‘Móveis’ ficar vazia.')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('radio', { name: 'Contas da casa' }))
    await userEvent.click(screen.getByRole('button', { name: 'Mover 12 lançamentos para Contas da casa' }))
    expect(JSON.parse(String(fetchMock.mock.calls[0]![1]?.body))).toEqual({ to: 'contas' })

    expect(await screen.findByText('Excluir categoria', { selector: 'li *' })).toBeInTheDocument()
    expect(screen.getByText('Excluir categoria', { selector: 'li *' }).closest('li')).toHaveAttribute('aria-current', 'step')
    expect(screen.queryByRole('button', { name: /^Mover/ })).not.toBeInTheDocument()
    const excluir = screen.getByRole('button', { name: 'Excluir categoria' })
    expect(excluir).toBeEnabled()
    // o botão Mover sumiu: o foco vai para o próximo passo, não para o body
    expect(excluir).toHaveFocus()
    await userEvent.click(excluir)
    expect(onExcluida).toHaveBeenCalledOnce()
  })

  it('vazia: só a confirmação simples', async () => {
    mockApi({ 'DELETE /api/categories/moveis': () => new Response(null, { status: 204 }) })
    const onExcluida = vi.fn<() => void>()
    const onFechar = vi.fn<() => void>()
    render(<ExcluirCategoria categoria={{ ...moveis, count: 0 }} outras={[moradia]} onMudou={async () => true} onExcluida={onExcluida} onFechar={onFechar} />)
    expect(screen.getByRole('dialog', { name: 'Excluir “Móveis”?' })).toBeInTheDocument()
    expect(screen.queryByText(/Mover/)).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(onFechar).toHaveBeenCalledOnce()
    await userEvent.click(screen.getByRole('button', { name: 'Excluir' }))
    expect(onExcluida).toHaveBeenCalledOnce()
  })

  it('1 lançamento fica no singular', () => {
    mockApi({})
    render(<ExcluirCategoria categoria={{ ...moveis, count: 1 }} outras={[moradia]} onMudou={async () => true} onExcluida={() => {}} onFechar={() => {}} />)
    expect(screen.getByText(/Esta categoria tem/)).toHaveTextContent('Esta categoria tem 1 lançamento.')
    expect(screen.getByRole('button', { name: 'Mover 1 lançamento para Moradia' })).toBeInTheDocument()
  })

  it('sem outra categoria, pede para criar uma antes', () => {
    mockApi({})
    render(<ExcluirCategoria categoria={moveis} outras={[]} onMudou={async () => true} onExcluida={() => {}} onFechar={() => {}} />)
    expect(screen.getByText('Crie outra categoria para receber os lançamentos.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Mover/ })).not.toBeInTheDocument()
  })

  it('conflito ao mover avisa e recarrega', async () => {
    mockApi({ 'POST /api/categories/moveis/move': () => json(409, { error: 'conflict' }) })
    const onMudou = vi.fn<() => Promise<boolean>>(async () => true)
    render(<ExcluirCategoria categoria={moveis} outras={[moradia]} onMudou={onMudou} onExcluida={() => {}} onFechar={() => {}} />)
    await userEvent.click(screen.getByRole('button', { name: 'Mover 12 lançamentos para Moradia' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Alguém mexeu nesses lançamentos agora. Tente de novo.')
    expect(onMudou).toHaveBeenCalledOnce()
  })

  it('alguém lançou antes de excluir: volta a pedir para mover', async () => {
    mockApi({ 'DELETE /api/categories/moveis': () => json(409, { error: 'category_in_use', count: 2 }) })
    const onMudou = vi.fn<() => Promise<boolean>>(async () => true)
    const onExcluida = vi.fn<() => void>()
    render(<ExcluirCategoria categoria={{ ...moveis, count: 0 }} outras={[moradia]} onMudou={onMudou} onExcluida={onExcluida} onFechar={() => {}} />)
    await userEvent.click(screen.getByRole('button', { name: 'Excluir' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Alguém mexeu nesses lançamentos agora. Tente de novo.')
    expect(onMudou).toHaveBeenCalledOnce()
    expect(onExcluida).not.toHaveBeenCalled()
  })

  it('moveu mas a lista não recarregou: avisa dentro da folha', async () => {
    mockApi({ 'POST /api/categories/moveis/move': () => json(200, { moved: 12 }) })
    render(<ExcluirCategoria categoria={moveis} outras={[moradia]} onMudou={async () => false} onExcluida={() => {}} onFechar={() => {}} />)
    await userEvent.click(screen.getByRole('button', { name: 'Mover 12 lançamentos para Moradia' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Não deu para carregar as categorias. Tente de novo.')
  })
})
