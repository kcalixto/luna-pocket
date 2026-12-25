import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Categoria } from '../../api/categorias'
import { json, mockApi } from '../../test-api'
import FormCategoria from './FormCategoria'

const moveis = { id: 'moveis', name: 'Móveis', color: '#C79BFF', icon: 'sofa', count: 12 }

describe('FormCategoria', () => {
  it('nova: começa vazia; a prévia acompanha nome, cor e ícone; salva e avisa', async () => {
    const fetchMock = mockApi({ 'POST /api/categories': () => json(201, { category: { id: 'cat_x', name: 'Carro', color: '#8FD3FF', icon: 'car' } }) })
    const onSalvo = vi.fn<(c: Categoria) => void>()
    render(<FormCategoria onSalvo={onSalvo} onFechar={() => {}} />)
    expect(screen.getByRole('dialog', { name: 'Nova categoria' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Excluir/ })).not.toBeInTheDocument()

    await userEvent.type(screen.getByLabelText('Nome'), 'Carro')
    await userEvent.click(screen.getByRole('radio', { name: 'Céu' }))
    await userEvent.click(screen.getByRole('radio', { name: 'Carro' }))
    expect(screen.getByTestId('previa')).toHaveTextContent('Carro')
    expect(screen.getByTestId('previa').querySelector('svg')).toHaveClass('lucide-car')

    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(JSON.parse(String(fetchMock.mock.calls[0]![1]?.body))).toEqual({ name: 'Carro', color: '#8FD3FF', icon: 'car' })
    expect(onSalvo).toHaveBeenCalledOnce()
    // a categoria como a API gravou; nova, ainda sem lançamentos
    expect(onSalvo).toHaveBeenCalledWith({ id: 'cat_x', name: 'Carro', color: '#8FD3FF', icon: 'car', count: 0 })
  })

  it('editar: vem preenchida, manda PUT e oferece Excluir', async () => {
    const fetchMock = mockApi({ 'PUT /api/categories/moveis': () => json(200, { category: { id: 'moveis', name: 'Casa', color: '#C79BFF', icon: 'sofa' } }) })
    const onExcluir = vi.fn<() => void>()
    const onSalvo = vi.fn<(c: Categoria) => void>()
    render(<FormCategoria categoria={moveis} onSalvo={onSalvo} onExcluir={onExcluir} onFechar={() => {}} />)
    expect(screen.getByRole('dialog', { name: 'Editar categoria' })).toBeInTheDocument()
    expect(screen.getByLabelText('Nome')).toHaveValue('Móveis')
    expect(screen.getByRole('radio', { name: 'Lilás' })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Móveis' })).toBeChecked()

    await userEvent.clear(screen.getByLabelText('Nome'))
    await userEvent.type(screen.getByLabelText('Nome'), 'Casa')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(fetchMock).toHaveBeenCalledOnce()
    expect(onSalvo).toHaveBeenCalledWith({ ...moveis, name: 'Casa' })

    await userEvent.click(screen.getByRole('button', { name: 'Excluir categoria' }))
    expect(onExcluir).toHaveBeenCalledOnce()
  })

  it('nome vazio avisa sem chamar a API', async () => {
    const fetchMock = mockApi({})
    render(<FormCategoria onSalvo={() => {}} onFechar={() => {}} />)
    await userEvent.type(screen.getByLabelText('Nome'), '   ')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Dê um nome para a categoria.')
    expect(screen.getByLabelText('Nome')).toHaveAttribute('aria-invalid', 'true')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each([
    ['name_taken', 409, 'Já existe uma categoria com esse nome.'],
    ['invalid_name', 400, 'Dê um nome para a categoria.'],
    ['internal', 500, 'Não deu para salvar. Tente de novo.'],
  ])('erro %s aparece inline', async (error, status, texto) => {
    mockApi({ 'POST /api/categories': () => json(status, { error }) })
    const onSalvo = vi.fn<() => void>()
    render(<FormCategoria onSalvo={onSalvo} onFechar={() => {}} />)
    await userEvent.type(screen.getByLabelText('Nome'), 'Moradia')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(texto)
    expect(onSalvo).not.toHaveBeenCalled()
    // só erro do nome marca o campo como inválido
    expect(screen.getByLabelText('Nome')).toHaveAttribute('aria-invalid', String(error !== 'internal'))
  })
})
