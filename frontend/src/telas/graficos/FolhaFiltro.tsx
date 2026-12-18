import Folha from '../../componentes/Folha'

export type Opcao = { valor: string; nome: string }

type Props = { titulo: string; opcoes: Opcao[]; atual: string; onEscolher: (valor: string) => void; onFechar: () => void }

// A folha de um chip de filtro (decisão do dono, 2026-12-18): as opções com o
// visual do rádio grande dos diálogos de alcance; escolher aplica e fecha.
// São botões (aria-pressed), não rádios: tocar na marcada também fecha, e as
// setas do teclado não aplicam uma opção a cada passo.
export default function FolhaFiltro({ titulo, opcoes, atual, onEscolher, onFechar }: Props) {
  return (
    <Folha titulo={titulo} onFechar={onFechar}>
      <div className="opcoes-alcance">
        {opcoes.map((o) => (
          <button key={o.valor} type="button" className="opcao-alcance opcao-filtro" aria-pressed={atual === o.valor} onClick={() => onEscolher(o.valor)}>
            <span className="opcao-alcance-marca" aria-hidden="true" />
            <span className="opcao-alcance-texto opcao-filtro-nome">{o.nome}</span>
          </button>
        ))}
      </div>
    </Folha>
  )
}
