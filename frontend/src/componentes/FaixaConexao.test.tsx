import { act, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { leituraDoCache } from '../conexao'
import FaixaConexao from './FaixaConexao'

describe('FaixaConexao', () => {
  afterEach(() => leituraDoCache(false))

  it('online, não aparece; offline, avisa que mostra o último estado salvo; volta a sumir', () => {
    render(<FaixaConexao />)
    expect(screen.queryByText(/Sem conexão/)).not.toBeInTheDocument()
    act(() => leituraDoCache(true))
    const faixa = screen.getByRole('status')
    expect(faixa).toHaveTextContent('Sem conexão · mostrando o último estado salvo.')
    expect(faixa).toHaveAttribute('aria-live', 'polite')
    act(() => leituraDoCache(false))
    expect(screen.queryByText(/Sem conexão/)).not.toBeInTheDocument()
  })
})
