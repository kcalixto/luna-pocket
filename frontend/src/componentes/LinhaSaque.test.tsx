import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { FARMACIA, saque, userA } from '../telas/gestao/fixtures-teste'
import LinhaSaque from './LinhaSaque'

const PIZZA = { ...saque('pizza', 'Pizza', '2026-12-16', 'lazer', 2000, 'userA', 0), remaining: 0, from_leftovers: true }

describe('LinhaSaque', () => {
  it('o normal: barra, devolvidos, Falta e a pílula Restituir', async () => {
    const onRestituir = vi.fn<() => void>()
    render(<LinhaSaque saque={FARMACIA} pessoa={userA} onAbrir={() => {}} onRestituir={onRestituir} />)
    expect(screen.getByRole('progressbar', { name: 'Devolvido' })).toBeInTheDocument()
    expect(screen.getByText(/R\$\s150,00 de R\$\s200,00 devolvidos/)).toBeInTheDocument()
    expect(screen.getByText('Falta')).toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Restituir Farmácia' }))
    expect(onRestituir).toHaveBeenCalledTimes(1)
  })

  it('sem devolução (feature 20): sem barra nem Restituir; "Das sobras de contas pagas", Valor e o selo', async () => {
    const onAbrir = vi.fn<() => void>()
    render(<LinhaSaque saque={PIZZA} pessoa={userA} onAbrir={onAbrir} onRestituir={() => {}} />)
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Restituir/ })).not.toBeInTheDocument()
    expect(screen.getByText('Das sobras de contas pagas')).toBeInTheDocument()
    expect(screen.getByText('Valor')).toBeInTheDocument()
    expect(screen.getByText('Sem devolução')).toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Pizza: saque sem devolução, R$ 20,00' }))
    expect(onAbrir).toHaveBeenCalledTimes(1)
  })

  it('sem devolução da outra pessoa: só leitura, sem botão', () => {
    render(<LinhaSaque saque={PIZZA} pessoa={userA} soLeitura onAbrir={() => {}} onRestituir={() => {}} />)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(screen.getByText('Só leitura')).toBeInTheDocument()
  })

  it('só leitura com onVer (Gráficos, feature 21): o corpo abre a vista só leitura, sem Restituir', async () => {
    const onVer = vi.fn<() => void>()
    render(<LinhaSaque saque={FARMACIA} pessoa={userA} soLeitura onVer={onVer} onAbrir={() => {}} onRestituir={() => {}} />)
    expect(screen.getByText('Só leitura')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Restituir/ })).not.toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Farmácia: saque de UserA, só leitura, falta R$\u00a050,00' }))
    expect(onVer).toHaveBeenCalledTimes(1)
  })

  it('semToque (feature 23): no modo seleção, a linha que não se marca não tem marcador nem abre nada', () => {
    const cinema = saque('cinema', 'Cinema', '2026-12-04', 'lazer', 4000, 'userA', 4000)
    const { container } = render(<LinhaSaque saque={cinema} pessoa={userA} semToque onAbrir={() => {}} onRestituir={() => {}} />)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(container.querySelector('.marcador-selecao')).toBeNull()
    expect(screen.getByText('Restituído')).toBeInTheDocument()
  })

  it('restituído (feature 23): "Valor" com o valor do saque no lugar de "Falta R$ 0,00", e o check', () => {
    const cinema = saque('cinema', 'Cinema', '2026-12-04', 'lazer', 4000, 'userA', 4000)
    const { container } = render(<LinhaSaque saque={cinema} pessoa={userA} onAbrir={() => {}} onRestituir={() => {}} />)
    expect(screen.getByRole('button', { name: 'Cinema: saque restituído, R$\u00a040,00' })).toBeInTheDocument()
    expect(container.querySelector('.linha-saque-falta')).toHaveTextContent(/^Valor\s*R\$\s40,00$/)
    expect(screen.queryByText('Falta')).not.toBeInTheDocument()
    expect(screen.getByText('Restituído')).toBeInTheDocument()
  })

  it('restituído da outra pessoa: só leitura, com o valor', () => {
    const taxi = saque('taxi', 'Táxi', '2026-12-07', 'lazer', 3000, 'userB', 3000)
    const { container } = render(<LinhaSaque saque={taxi} pessoa={userA} soLeitura onVer={() => {}} onAbrir={() => {}} onRestituir={() => {}} />)
    expect(screen.getByRole('button', { name: 'Táxi: saque de UserA, só leitura, restituído, R$\u00a030,00' })).toBeInTheDocument()
    expect(container.querySelector('.linha-saque-falta')).toHaveTextContent(/^Valor\s*R\$\s30,00$/)
  })
})
