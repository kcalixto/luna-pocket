import { useId } from 'react'
import Folha from '../../componentes/Folha'

export type Opcao = { valor: string; nome: string }

type Props = { titulo: string; opcoes: Opcao[]; atual: string; onEscolher: (valor: string) => void; onFechar: () => void }

// A folha de um chip de filtro (decisão do dono, 2026-12-18): as opções em
// rádio grande, como nos diálogos de alcance; escolher aplica e fecha.
export default function FolhaFiltro({ titulo, opcoes, atual, onEscolher, onFechar }: Props) {
  const nome = useId()
  return (
    <Folha titulo={titulo} onFechar={onFechar}>
      <fieldset className="opcoes-alcance">
        <legend className="visualmente-oculto">{titulo}</legend>
        {opcoes.map((o) => (
          <label key={o.valor} className="opcao-alcance">
            <input type="radio" name={nome} className="visualmente-oculto" checked={atual === o.valor} onChange={() => onEscolher(o.valor)} />
            <span className="opcao-alcance-marca" aria-hidden="true" />
            <span className="opcao-alcance-texto opcao-filtro-nome">{o.nome}</span>
          </label>
        ))}
      </fieldset>
    </Folha>
  )
}
