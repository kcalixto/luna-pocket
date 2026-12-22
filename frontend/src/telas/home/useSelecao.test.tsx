import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Conta } from '../../api/despesas'
import BarraSelecao from '../../componentes/BarraSelecao'
import ItemConta from '../../componentes/ItemConta'
import LinhaDespesa from '../../componentes/LinhaDespesa'
import LinhaSaque from '../../componentes/LinhaSaque'
import { DESPESAS, FARMACIA, saque, userA } from '../gestao/fixtures-teste'
import { chaveConta, podeMarcar } from './selecao'
import { useSelecao } from './useSelecao'

// a seleção que a Home e a tela de Despesas usam (features 22 e 23), numa lista mínima
const CINEMA = saque('cinema', 'Cinema', '2026-12-04', 'lazer', 4000, 'userA', 4000) // restituído
const CONTAS: Conta[] = [
  { kind: 'expense', expense: DESPESAS.find((d) => d.id === 'aluguel')! },
  { kind: 'withdrawal', withdrawal: FARMACIA },
  { kind: 'withdrawal', withdrawal: CINEMA },
]

function Lista({ onAbrir }: { onAbrir: (nome: string) => void }) {
  const sel = useSelecao({ lista: 'dez', contas: CONTAS, erro: false })
  return (
    <>
      <ul ref={sel.listaRef}>
        {CONTAS.map((c) => (
          <ItemConta key={chaveConta(c)} chave={chaveConta(c)} marcavel={podeMarcar(c)} onSegurar={() => sel.segurar(c)}>
            {c.kind === 'expense' ? (
              <LinhaDespesa
                despesa={c.expense}
                onAbrir={() => onAbrir(c.expense.name)}
                onAcao={() => {}}
                marcada={sel.marcada(c)}
                onMarcar={() => sel.alternar(c)}
              />
            ) : (
              <LinhaSaque
                saque={c.withdrawal}
                pessoa={userA}
                onAbrir={() => onAbrir(c.withdrawal.name)}
                onRestituir={() => {}}
                marcada={sel.marcada(c)}
                onMarcar={() => sel.alternar(c)}
                semToque={sel.travada(c)}
              />
            )}
          </ItemConta>
        ))}
      </ul>
      <BarraSelecao quantidade={sel.quantidade} total={sel.total} onSair={sel.sair} />
    </>
  )
}

const barra = () => screen.queryAllByRole('status').find((e) => e.parentElement?.classList.contains('barra-selecao')) ?? null

describe('useSelecao (feature 23)', () => {
  it('a despesa paga entra e soma o pago; o saque soma o que falta', async () => {
    const user = userEvent.setup()
    render(<Lista onAbrir={() => {}} />)
    fireEvent.contextMenu(screen.getByRole('button', { name: /^Aluguel:/ }))
    expect(barra()).toHaveTextContent(/^1 selecionada R\$\s2\.400,00$/)
    await user.click(screen.getByRole('button', { name: /^Farmácia:/ }))
    expect(barra()).toHaveTextContent(/^2 selecionadas R\$\s2\.450,00$/)
  })

  it('o saque restituído não se marca: segurar não entra no modo e, no modo, ele não tem marcador nem abre nada', async () => {
    const user = userEvent.setup()
    const onAbrir = vi.fn<(nome: string) => void>()
    const { container } = render(<Lista onAbrir={onAbrir} />)
    const cinema = screen.getByRole('button', { name: /^Cinema:/ })
    fireEvent.contextMenu(cinema)
    expect(barra()).not.toBeInTheDocument()
    fireEvent.contextMenu(screen.getByRole('button', { name: /^Farmácia:/ }))
    expect(barra()).toHaveTextContent(/^1 selecionada/)
    expect(screen.queryByRole('button', { name: /^Cinema:/ })).not.toBeInTheDocument()
    const linha = container.querySelector<HTMLElement>('[data-chave="saque:cinema"]')!
    expect(linha.querySelector('.marcador-selecao')).toBeNull()
    await user.click(within(linha).getByText('Cinema'))
    expect(onAbrir).not.toHaveBeenCalled()
    expect(barra()).toHaveTextContent(/^1 selecionada R\$\s50,00$/)
  })
})
