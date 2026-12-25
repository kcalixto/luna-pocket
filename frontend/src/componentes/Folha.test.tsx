import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import Folha, { haFolhaAberta, useVoltar } from './Folha'

function Teste() {
  const [aberta, setAberta] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setAberta(true)}>
        Abrir
      </button>
      {aberta && (
        <Folha titulo="Novo lançamento" onFechar={() => setAberta(false)}>
          <button type="button">Dentro</button>
        </Folha>
      )}
    </>
  )
}

async function abrir() {
  const user = userEvent.setup()
  render(<Teste />)
  await user.click(screen.getByRole('button', { name: 'Abrir' }))
  return user
}

describe('Folha', () => {
  it('centro (diálogo de alcance): cartão no meio, sem alça nem x; Esc e véu ainda fecham', async () => {
    const onFechar = vi.fn<() => void>()
    const user = userEvent.setup()
    render(
      <Folha titulo="Salvar alterações?" centro onFechar={onFechar}>
        <button type="button">Cancelar</button>
      </Folha>,
    )
    const dialogo = screen.getByRole('dialog', { name: 'Salvar alterações?' })
    expect(dialogo).toHaveClass('folha-centro')
    expect(screen.queryByRole('button', { name: 'Fechar' })).not.toBeInTheDocument()
    expect(dialogo.querySelector('.folha-alca')).toBeNull()
    await user.keyboard('{Escape}')
    expect(onFechar).toHaveBeenCalledTimes(1)
    await user.click(screen.getByTestId('veu'))
    expect(onFechar).toHaveBeenCalledTimes(2)
  })

  it('centro empilhado: o voltar fecha só o diálogo', async () => {
    // o diálogo abre depois do Detalhe, como no app (montadas no mesmo
    // render, o efeito da filha rodaria antes e inverteria a pilha)
    function Pilha() {
      const [dialogo, setDialogo] = useState(false)
      return (
        <Folha titulo="Gás" onFechar={() => {}}>
          <button type="button" onClick={() => setDialogo(true)}>
            Excluir
          </button>
          {dialogo && (
            <Folha titulo="Excluir “Gás”?" centro onFechar={() => setDialogo(false)}>
              <button type="button">Cancelar</button>
            </Folha>
          )}
        </Folha>
      )
    }
    const user = userEvent.setup()
    render(<Pilha />)
    await user.click(screen.getByRole('button', { name: 'Excluir' }))
    act(() => {
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    expect(screen.queryByRole('dialog', { name: 'Excluir “Gás”?' })).not.toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'Gás' })).toBeInTheDocument()
  })

  it('acoes (Detalhe.png): os botões do cabeçalho tomam o lugar do x', () => {
    render(
      <Folha titulo="Gás" acoes={<button type="button">Editar</button>} onFechar={() => {}}>
        <p>corpo</p>
      </Folha>,
    )
    expect(screen.getByRole('button', { name: 'Editar' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Fechar' })).not.toBeInTheDocument()
  })

  it('é um diálogo modal com o título como nome, e o foco entra nele', async () => {
    await abrir()
    const dialogo = screen.getByRole('dialog', { name: 'Novo lançamento' })
    expect(dialogo).toHaveAttribute('aria-modal', 'true')
    expect(dialogo.contains(document.activeElement)).toBe(true)
  })

  it.each([
    ['Esc', async (user: ReturnType<typeof userEvent.setup>) => user.keyboard('{Escape}')],
    ['o x', async (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: 'Fechar' }))],
    ['o véu', async (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByTestId('veu'))],
  ])('fecha com %s e devolve o foco a quem abriu', async (_nome, fechar) => {
    const user = await abrir()
    await fechar(user)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Abrir' })).toHaveFocus()
  })

  it('haFolhaAberta acompanha a folha (o pwa.ts não procura versão nova com ela aberta)', async () => {
    expect(haFolhaAberta()).toBe(false)
    const user = await abrir()
    expect(haFolhaAberta()).toBe(true)
    await user.keyboard('{Escape}')
    expect(haFolhaAberta()).toBe(false)
  })

  it('clicar dentro da folha não fecha', async () => {
    const user = await abrir()
    await user.click(screen.getByRole('button', { name: 'Dentro' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })
})

describe('Folha: foco preso', () => {
  it('Tab dá a volta dentro da folha, nos dois sentidos', async () => {
    const user = await abrir()
    const fechar = screen.getByRole('button', { name: 'Fechar' })
    const dentro = screen.getByRole('button', { name: 'Dentro' })
    expect(fechar).toHaveFocus()
    await user.tab()
    expect(dentro).toHaveFocus()
    await user.tab()
    expect(fechar).toHaveFocus()
    await user.tab({ shift: true })
    expect(dentro).toHaveFocus()
  })

  it('com o foco fora da folha, o Tab volta para dentro', async () => {
    const user = await abrir()
    ;(document.activeElement as HTMLElement).blur()
    await user.tab()
    expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true)
  })
})

function Empilhadas() {
  const [baixo, setBaixo] = useState(false)
  const [cima, setCima] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setBaixo(true)}>
        Abrir
      </button>
      {baixo && (
        <Folha titulo="Nova despesa" onFechar={() => setBaixo(false)}>
          <button type="button" onClick={() => setCima(true)}>
            Calcular
          </button>
          {cima && (
            <Folha titulo="Calculadora" onFechar={() => setCima(false)}>
              <button type="button" onClick={() => setCima(false)}>
                Usar
              </button>
            </Folha>
          )}
        </Folha>
      )}
    </>
  )
}

function Troca() {
  const [qual, setQual] = useState<'' | 'menu' | 'form'>('')
  return (
    <>
      <button type="button" onClick={() => setQual('menu')}>
        Abrir
      </button>
      {qual === 'menu' && (
        <Folha titulo="Novo lançamento" onFechar={() => setQual('')}>
          <button type="button" onClick={() => setQual('form')}>
            Despesa
          </button>
        </Folha>
      )}
      {qual === 'form' && (
        <Folha titulo="Nova despesa" onFechar={() => setQual('')}>
          <button type="button">Dentro</button>
        </Folha>
      )}
    </>
  )
}

async function abrirEmpilhadas() {
  const user = userEvent.setup()
  render(<Empilhadas />)
  await user.click(screen.getByRole('button', { name: 'Abrir' }))
  await user.click(screen.getByRole('button', { name: 'Calcular' }))
  return user
}

const camadaDe = (nome: string) => screen.getByRole('dialog', { name: nome, hidden: true }).closest('.folha-camada')!

describe('Folha: empilhadas', () => {
  it('a de baixo fica inerte e volta a responder quando a de cima fecha', async () => {
    const user = await abrirEmpilhadas()
    expect(camadaDe('Nova despesa')).toHaveAttribute('inert')
    expect(camadaDe('Calculadora')).not.toHaveAttribute('inert')
    await user.click(screen.getByRole('button', { name: 'Usar' }))
    expect(screen.queryByRole('dialog', { name: 'Calculadora' })).not.toBeInTheDocument()
    expect(camadaDe('Nova despesa')).not.toHaveAttribute('inert')
  })

  it('Esc fecha só a de cima, e o foco volta para quem a abriu', async () => {
    const user = await abrirEmpilhadas()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Calculadora' })).not.toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'Nova despesa' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Calcular' })).toHaveFocus()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('o véu de cima fecha só a de cima', async () => {
    const user = await abrirEmpilhadas()
    const veus = screen.getAllByTestId('veu')
    await user.click(veus[veus.length - 1]!)
    expect(screen.queryByRole('dialog', { name: 'Calculadora' })).not.toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'Nova despesa' })).toBeInTheDocument()
  })
})

// Escolher categoria → Nova categoria (feature 24): salvar fecha as duas de uma vez
function TresFolhas() {
  const [lista, setLista] = useState(false)
  const [nova, setNova] = useState(false)
  return (
    <Folha titulo="Nova despesa" onFechar={() => {}}>
      <button type="button" onClick={() => setLista(true)}>
        Categoria
      </button>
      {lista && (
        <Folha titulo="Escolher categoria" onFechar={() => setLista(false)}>
          <button type="button" onClick={() => setNova(true)}>
            Nova
          </button>
          {nova && (
            <Folha titulo="Nova categoria" onFechar={() => setNova(false)}>
              <button type="button" onClick={() => setLista(false)}>
                Salvar
              </button>
            </Folha>
          )}
        </Folha>
      )}
    </Folha>
  )
}

describe('Folha: duas fecham no mesmo instante (feature 24)', () => {
  // o jsdom deixa focar dentro de um inert; o navegador, não
  function focoComoNoNavegador() {
    const focar = HTMLElement.prototype.focus
    vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(function (this: HTMLElement, opcoes?: FocusOptions) {
      if (!this.closest('[inert]')) focar.call(this, opcoes)
    })
  }

  it('o foco volta para quem abriu a de baixo, nada fica inerte e as duas entradas do histórico são devolvidas', async () => {
    const go = vi.mocked(history.go)
    await new Promise((r) => setTimeout(r, 10))
    go.mockClear()
    focoComoNoNavegador()
    const user = userEvent.setup()
    render(<TresFolhas />)
    await user.click(screen.getByRole('button', { name: 'Categoria' }))
    await user.click(screen.getByRole('button', { name: 'Nova' }))
    await user.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    expect(camadaDe('Nova despesa')).not.toHaveAttribute('inert')
    expect(screen.getByRole('button', { name: 'Categoria' })).toHaveFocus()
    await waitFor(() => expect(go).toHaveBeenCalledWith(-2))
    expect(go).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('dialog', { name: 'Nova despesa' })).toBeInTheDocument()
  })
})

describe('Folha: voltar do navegador', () => {
  it('abrir põe uma entrada no histórico, e o voltar fecha só a de cima', async () => {
    const push = vi.spyOn(history, 'pushState')
    await abrirEmpilhadas()
    expect(push).toHaveBeenCalledTimes(2)
    act(() => {
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    expect(screen.queryByRole('dialog', { name: 'Calculadora' })).not.toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'Nova despesa' })).toBeInTheDocument()
    act(() => {
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('fechar pelo x consome a entrada do histórico sem fechar a folha de baixo', async () => {
    const go = vi.mocked(history.go) // simulado em test-setup.ts
    const user = await abrirEmpilhadas()
    const fechar = screen.getAllByRole('button', { name: 'Fechar' })
    await user.click(fechar[fechar.length - 1]!)
    await waitFor(() => expect(go).toHaveBeenCalledWith(-1))
    expect(go).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog', { name: 'Calculadora' })).not.toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'Nova despesa' })).toBeInTheDocument()
  })

  it('fechar pelo voltar não chama outro voltar', async () => {
    const go = vi.mocked(history.go)
    // a devolução das folhas do teste anterior (desmontadas no cleanup) sai numa tarefa depois
    await new Promise((r) => setTimeout(r, 10))
    go.mockClear()
    await abrir()
    act(() => {
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await new Promise((r) => setTimeout(r, 10))
    expect(go).not.toHaveBeenCalled()
  })

  it('uma folha que fecha enquanto outra abre (o "+" → Despesa) passa a entrada adiante', async () => {
    const go = vi.mocked(history.go)
    await new Promise((r) => setTimeout(r, 10))
    go.mockClear()
    const push = vi.spyOn(history, 'pushState')
    const user = userEvent.setup()
    render(<Troca />)
    await user.click(screen.getByRole('button', { name: 'Abrir' }))
    await user.click(screen.getByRole('button', { name: 'Despesa' }))
    expect(screen.getByRole('dialog', { name: 'Nova despesa' })).toBeInTheDocument()
    await new Promise((r) => setTimeout(r, 10))
    expect(push).toHaveBeenCalledTimes(1)
    expect(go).not.toHaveBeenCalled()
    // e o voltar fecha a folha nova
    act(() => {
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

// o modo de seleção da Home (feature 22): entra na pilha das folhas sem ser folha
function Selecao() {
  const [ativo, setAtivo] = useState(false)
  const [folha, setFolha] = useState(false)
  useVoltar(ativo, () => setAtivo(false))
  return (
    <>
      <button type="button" onClick={() => setAtivo(true)}>
        Selecionar
      </button>
      <button type="button" onClick={() => setAtivo(false)}>
        Sair
      </button>
      <p data-testid="modo">{ativo ? 'selecionando' : 'normal'}</p>
      <button type="button" onClick={() => setFolha(true)}>
        Abrir
      </button>
      {folha && (
        <Folha titulo="A receber" onFechar={() => setFolha(false)}>
          <button type="button">Dentro</button>
        </Folha>
      )}
    </>
  )
}

describe('useVoltar (feature 22)', () => {
  async function selecionar() {
    const go = vi.mocked(history.go)
    await new Promise((r) => setTimeout(r, 10))
    go.mockClear()
    const push = vi.spyOn(history, 'pushState')
    const user = userEvent.setup()
    render(<Selecao />)
    await user.click(screen.getByRole('button', { name: 'Selecionar' }))
    return { user, go, push }
  }
  const modo = () => screen.getByTestId('modo')

  it('ativo: põe uma entrada no histórico, conta como folha aberta, e o voltar sai sem chamar outro voltar', async () => {
    const { go, push } = await selecionar()
    expect(push).toHaveBeenCalledTimes(1)
    expect(haFolhaAberta()).toBe(true)
    act(() => {
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    expect(modo()).toHaveTextContent('normal')
    expect(haFolhaAberta()).toBe(false)
    await new Promise((r) => setTimeout(r, 10))
    expect(go).not.toHaveBeenCalled()
  })

  it('Esc sai', async () => {
    const { user } = await selecionar()
    await user.keyboard('{Escape}')
    expect(modo()).toHaveTextContent('normal')
  })

  it('sair pelo código (o x) devolve a entrada do histórico', async () => {
    const { user, go } = await selecionar()
    await user.click(screen.getByRole('button', { name: 'Sair' }))
    await waitFor(() => expect(go).toHaveBeenCalledWith(-1))
    expect(go).toHaveBeenCalledTimes(1)
  })

  it('uma folha aberta por cima fecha primeiro, pelo voltar e pelo Esc', async () => {
    const { user } = await selecionar()
    await user.click(screen.getByRole('button', { name: 'Abrir' }))
    act(() => {
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(modo()).toHaveTextContent('selecionando')
    // a folha fechada não deixa o fundo inerte: o botão volta a responder
    await user.click(screen.getByRole('button', { name: 'Abrir' }))
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(modo()).toHaveTextContent('selecionando')
    act(() => {
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    expect(modo()).toHaveTextContent('normal')
  })
})
