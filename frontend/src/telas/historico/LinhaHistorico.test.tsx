import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { ItemHistorico } from '../../api/historico'
import { CATEGORIAS, ITENS, userA, userB } from './fixtures-teste'
import LinhaHistorico from './LinhaHistorico'

const item = (id: string) => ITENS.find((i) => i.id === id)!
const cat = (id: string) => CATEGORIAS.find((c) => c.id === id)

// null: a linha sem toque (lançamento excluído)
function montar(i: ItemHistorico, onAbrir: (() => void) | null = vi.fn<() => void>()) {
  render(<LinhaHistorico item={i} categoria={cat(i.category_id)} pessoa={i.user_id === 'userA' ? userA : userB} onAbrir={onAbrir ?? undefined} />)
  return { onAbrir, user: userEvent.setup() }
}

describe('LinhaHistorico (feature 18)', () => {
  it('separação: nome, tipo, pessoa e o valor com sinal; tocar abre', async () => {
    const { onAbrir, user } = montar(item('tx-gas-reservation'))
    const linha = screen.getByRole('button', { name: /^Gás: Separação, \+R\$\s130,00, UserA$/ })
    expect(linha).toHaveTextContent('Separação')
    expect(screen.getByText('+R$ 130,00')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'UserA' })).toBeInTheDocument()
    await user.click(linha)
    expect(onAbrir).toHaveBeenCalledTimes(1)
  })

  it('pagamento, saque e restituição: os nomes e os sinais', () => {
    montar(item('tx-aluguel-payment'))
    montar(item('tx-presente-withdrawal'))
    montar(item('tx-farmacia-repayment-1'))
    expect(screen.getByRole('button', { name: /^Aluguel: Pagamento, −R\$\s2\.400,00/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Presente da mãe: Saque, −R\$\s300,00, UserB$/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Farmácia: Restituição, \+R\$\s150,00/ })).toBeInTheDocument()
  })

  it('estorno: linha própria com o tipo estornado e o sinal contrário', () => {
    montar(item('rev#tx-condominio-payment'))
    expect(screen.getByRole('button', { name: /^Condomínio: Estorno de pagamento, \+R\$\s680,00/ })).toBeInTheDocument()
  })

  it.each([
    ['reservation', 'Estorno de separação'],
    ['withdrawal', 'Estorno de saque'],
    ['repayment', 'Estorno de restituição'],
  ] as const)('estorno de %s', (tipo, texto) => {
    montar({ ...item('rev#tx-condominio-payment'), reverses_kind: tipo })
    expect(screen.getByText(texto)).toBeInTheDocument()
  })

  it('a original estornada: "· estornada" e o valor riscado', () => {
    montar(item('tx-condominio-payment'))
    expect(screen.getByRole('button', { name: /^Condomínio: Pagamento · estornada, −R\$\s680,00/ })).toBeInTheDocument()
    expect(screen.getByText('−R$ 680,00').tagName).toBe('S')
  })

  it('lançamento excluído: "· excluído" e a linha não é botão', () => {
    montar({ ...item('tx-gas-reservation'), deleted: true, reversed: true }, null)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(screen.getByText('Separação · estornada · excluído')).toBeInTheDocument()
  })

  it('parcela: "Sofá · 4/10"', () => {
    montar({ ...item('tx-gas-reservation'), name: 'Sofá', installment: { n: 4, of: 10 } })
    expect(screen.getByRole('button', { name: /^Sofá · 4\/10: Separação/ })).toBeInTheDocument()
  })
})

describe('LinhaHistorico: saque sem devolução (feature 20)', () => {
  it('o tipo do saque e o do estorno dele', () => {
    const saque = { ...item('tx-presente-withdrawal'), from_leftovers: true }
    montar(saque)
    expect(screen.getByRole('button', { name: /^Presente da mãe: Saque sem devolução, / })).toBeInTheDocument()
    const estorno: ItemHistorico = { ...saque, id: 'rev#x', kind: 'reversal', amount: 30000, reverses_id: saque.id, reverses_kind: 'withdrawal', deleted: true }
    montar(estorno, null)
    expect(screen.getByText(/^Estorno de saque sem devolução · excluído$/)).toBeInTheDocument()
  })
})
