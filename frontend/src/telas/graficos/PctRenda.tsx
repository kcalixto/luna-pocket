import type { CSSProperties } from 'react'
import type { User } from '../../api/auth'
import type { Mes } from '../../api/mes'
import Avatar from '../../componentes/Avatar'
import { formatarReais } from '../../dinheiro'
import { formatarPct, resumoHome } from '../home/resumo'

type Props = { mes: Mes; users: User[]; doPeriodo?: boolean }

// "% da renda" (Graficos.png): A pagar ÷ A receber de cada um, como na Home
// (dominio.mjs pctRenda). Não depende dos filtros do gráfico; com período
// (feature 19), chega só com o que tem data nele.
export default function PctRenda({ mes, users, doPeriodo = false }: Props) {
  return (
    <section className="cartao-grafico" aria-labelledby="pct-renda-titulo">
      <h2 id="pct-renda-titulo" className="cartao-grafico-titulo">
        % da renda
      </h2>
      <p className="cartao-grafico-texto">Quanto as despesas de cada um (pela pessoa efetiva) consomem da receita {doPeriodo ? 'do período' : 'do mês'}.</p>
      <ul className="pct-renda">
        {users.map((u) => {
          const r = resumoHome(mes, u.id)
          const pct = formatarPct(r.pct)
          return (
            <li key={u.id} className="pct-renda-linha">
              <span className="pct-renda-topo">
                <Avatar nome={u.name} cor={u.color} tamanho={40} decorativo />
                <span className="pct-renda-texto">
                  <strong>{u.name}</strong>
                  <span className="pct-renda-conta">{`${formatarReais(r.aPagar)} de ${formatarReais(r.aReceber)}`}</span>
                </span>
                <span className="pct-renda-valor">{pct}</span>
              </span>
              <progress
                className="barra-renda"
                aria-label={`${u.name}: ${pct} da renda`}
                value={r.pct === null ? 0 : Math.min(r.aPagar, r.aReceber)}
                max={Math.max(r.aReceber, 1)}
                style={{ '--cor-pessoa': u.color } as CSSProperties}
              />
            </li>
          )
        })}
      </ul>
    </section>
  )
}
