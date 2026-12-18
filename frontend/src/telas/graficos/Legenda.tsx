import type { Categoria } from '../../api/categorias'
import Ladrilho from '../../componentes/Ladrilho'
import { formatarReais } from '../../dinheiro'
import { formatarPct } from '../home/resumo'
import type { Fatia } from './agrupar'

type Props = { fatias: Fatia[]; categoria: (id: string) => Categoria | undefined }

// Legenda do anel: ladrilho, nome, valor, a barra e o % do total
export default function Legenda({ fatias, categoria }: Props) {
  const total = fatias.reduce((s, f) => s + f.valor, 0)
  return (
    <ul className="legenda" aria-label="Por categoria">
      {fatias.map((f) => {
        const c = categoria(f.categoriaId)
        const cor = c?.color ?? '#8790AD'
        const parte = total > 0 ? f.valor / total : 0
        return (
          <li key={f.categoriaId} className="legenda-linha">
            <Ladrilho cor={cor} icone={c?.icon ?? 'ellipsis'} />
            <span className="legenda-corpo">
              <span className="legenda-topo">
                <strong className="legenda-nome">{c?.name ?? 'Sem categoria'}</strong>
                <span className="legenda-valor">{formatarReais(f.valor)}</span>
              </span>
              <span className="legenda-baixo">
                <span className="legenda-barra" aria-hidden="true">
                  <span style={{ width: `${parte * 100}%`, background: cor }} />
                </span>
                <span className="legenda-pct">{formatarPct(parte)}</span>
              </span>
            </span>
          </li>
        )
      })}
    </ul>
  )
}
