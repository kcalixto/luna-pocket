import { useId } from 'react'
import type { Categoria } from '../../api/categorias'
import Ladrilho from '../../componentes/Ladrilho'
import { formatarReais } from '../../dinheiro'
import { formatarPct } from '../home/resumo'
import type { Fatia } from './agrupar'

type Props = {
  fatias: Fatia[]
  categoria: (id: string) => Categoria | undefined
  onAbrir: (categoriaId: string) => void // a folha com os lançamentos da categoria (feature 21)
}

// Legenda do anel: ladrilho, nome, valor, a barra e o % do total. A linha
// inteira é um botão que abre os lançamentos da categoria (feature 21).
export default function Legenda({ fatias, categoria, onAbrir }: Props) {
  // o nome do botão é "Ver lançamentos de X": o valor e o % entram como descrição
  const base = useId()
  const total = fatias.reduce((s, f) => s + f.valor, 0)
  return (
    <ul className="legenda" aria-label="Por categoria">
      {fatias.map((f, i) => {
        const c = categoria(f.categoriaId)
        const cor = c?.color ?? '#8790AD'
        const parte = total > 0 ? f.valor / total : 0
        const nome = c?.name ?? 'Sem categoria'
        return (
          <li key={f.categoriaId} className="legenda-item">
            <button
              type="button"
              className="legenda-linha"
              aria-label={`Ver lançamentos de ${nome}`}
              aria-describedby={`${base}-v${i} ${base}-p${i}`}
              onClick={() => onAbrir(f.categoriaId)}
            >
              <Ladrilho cor={cor} icone={c?.icon ?? 'ellipsis'} />
              <span className="legenda-corpo">
                <span className="legenda-topo">
                  <strong className="legenda-nome">{nome}</strong>
                  <span id={`${base}-v${i}`} className="legenda-valor">
                    {formatarReais(f.valor)}
                  </span>
                </span>
                <span className="legenda-baixo">
                  <span className="legenda-barra" aria-hidden="true">
                    <span style={{ width: `${parte * 100}%`, background: cor }} />
                  </span>
                  <span id={`${base}-p${i}`} className="legenda-pct">
                    {formatarPct(parte)}
                  </span>
                </span>
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
