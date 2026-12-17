import { FolderInput, Lock } from 'lucide-react'
import { useState } from 'react'
import { type Categoria, excluirCategoria, moverCategoria } from '../../api/categorias'
import { lancamentos } from '../../categorias/contagem'
import Folha from '../../componentes/Folha'
import Ladrilho from '../../componentes/Ladrilho'

type Props = {
  categoria: Categoria // a contagem vem do pai, que recarrega depois de mover
  outras: Categoria[]
  onMudou: () => Promise<void> // recarrega a lista
  onExcluida: () => void
  onFechar: () => void
}

const MEXERAM = 'Alguém mexeu nesses lançamentos agora. Tente de novo.'

// Excluir categoria (05-fluxos.md): vazia pede a confirmação simples; com
// lançamentos, a folha em 2 etapas (mover, depois excluir).
export default function ExcluirCategoria({ categoria, outras, onMudou, onExcluida, onFechar }: Props) {
  // depois de mover, a folha fica na etapa 2 (não volta à confirmação simples)
  const [emEtapas, setEmEtapas] = useState(categoria.count > 0)
  const [destino, setDestino] = useState(outras[0]?.id ?? '')
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const n = categoria.count
  const alvo = outras.find((o) => o.id === destino) ?? outras[0]

  async function mover() {
    if (ocupado || !alvo) return
    setOcupado(true)
    setErro('')
    const r = await moverCategoria(categoria.id, alvo.id)
    if (!r.ok) setErro(r.erro === 'conflict' ? MEXERAM : 'Não deu para mover. Tente de novo.')
    await onMudou()
    setOcupado(false)
  }

  async function excluir() {
    if (ocupado) return
    setOcupado(true)
    setErro('')
    const r = await excluirCategoria(categoria.id)
    if (r.ok) {
      onExcluida()
      return
    }
    if (r.erro === 'em_uso') {
      setErro(MEXERAM)
      setEmEtapas(true)
      await onMudou()
    } else {
      setErro('Não deu para excluir. Tente de novo.')
    }
    setOcupado(false)
  }

  const mensagemErro = erro && (
    <p className="campo-erro" role="alert">
      {erro}
    </p>
  )

  if (!emEtapas) {
    return (
      <Folha titulo={`Excluir “${categoria.name}”?`} onFechar={onFechar}>
        {mensagemErro}
        <div className="botoes-lado">
          <button type="button" className="botao-contorno" onClick={onFechar}>
            Cancelar
          </button>
          <button type="button" className="botao-perigo-cheio" onClick={excluir} disabled={ocupado}>
            Excluir
          </button>
        </div>
      </Folha>
    )
  }

  const vazia = n === 0
  return (
    <Folha titulo={`Excluir “${categoria.name}”`} onFechar={onFechar}>
      {!vazia && (
        <p className="aviso-laranja">
          <FolderInput size={20} aria-hidden="true" />
          <span>
            Esta categoria tem <strong>{lancamentos(n)}</strong>. Para excluir, mova todos para outra categoria primeiro.
          </span>
        </p>
      )}
      <ol className="etapas">
        <li aria-current={vazia ? undefined : 'step'}>
          <span className="etapa-numero" aria-hidden="true">
            1
          </span>
          <span>Mover lançamentos</span>
        </li>
        <li aria-current={vazia ? 'step' : undefined}>
          <span className="etapa-numero" aria-hidden="true">
            2
          </span>
          <span>Excluir categoria</span>
        </li>
      </ol>

      {!vazia && alvo && (
        <>
          <fieldset className="campo">
            <legend className="campo-rotulo">Mover os {lancamentos(n)} para</legend>
            <div className="destinos">
              {outras.map((o) => (
                <label key={o.id} className="destino">
                  <Ladrilho cor={o.color} icone={o.icon} tamanho={40} />
                  <span className="destino-nome">{o.name}</span>
                  <input type="radio" name="destino" className="destino-radio" value={o.id} checked={alvo.id === o.id} onChange={() => setDestino(o.id)} />
                </label>
              ))}
            </div>
          </fieldset>
          <button type="button" className="botao-primario" onClick={mover} disabled={ocupado}>
            Mover {lancamentos(n)} para {alvo.name}
          </button>
        </>
      )}
      {!vazia && !alvo && <p className="campo-ajuda">Crie outra categoria para receber os lançamentos.</p>}
      {vazia && <output className="campo-ajuda">Pronto: “{categoria.name}” ficou vazia.</output>}
      {mensagemErro}

      {vazia ? (
        <button type="button" className="botao-perigo-cheio" onClick={excluir} disabled={ocupado}>
          Excluir categoria
        </button>
      ) : (
        <>
          <button type="button" className="botao-bloqueado" disabled>
            <Lock size={18} aria-hidden="true" />
            Excluir categoria
          </button>
          <p className="campo-ajuda centro">Libera quando ‘{categoria.name}’ ficar vazia.</p>
        </>
      )}
    </Folha>
  )
}
