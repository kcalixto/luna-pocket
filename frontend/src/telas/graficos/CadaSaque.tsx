import type { User } from '../../api/auth'
import type { Categoria } from '../../api/categorias'
import type { SaqueConta } from '../../api/despesas'
import Avatar from '../../componentes/Avatar'
import Ladrilho from '../../componentes/Ladrilho'
import { formatarReais } from '../../dinheiro'

type Props = { saques: SaqueConta[]; categoria: (id: string) => Categoria | undefined; usuario: (id: string) => User | undefined }

// "Cada saque, dividido" (GraficosSaques.png): a parte restituída cheia e a
// pendente hachurada, com os dois valores embaixo. O sem devolução (feature
// 20) tem a barra cheia e só "Sem devolução" embaixo.
export default function CadaSaque({ saques, categoria, usuario }: Props) {
  return (
    <section className="cartao-grafico" aria-labelledby="cada-saque-titulo">
      <h2 id="cada-saque-titulo" className="cartao-grafico-titulo">
        Cada saque, dividido
      </h2>
      <p className="cartao-grafico-texto">Um saque de R$ 200 com R$ 150 devolvidos soma R$ 50 em Pendente e R$ 150 em Restituído.</p>
      {saques.length === 0 && <p className="graficos-vazio">Nenhum saque com esses filtros.</p>}
      <ul className="cada-saque">
        {saques.map((s) => {
          const c = categoria(s.category_id)
          const p = usuario(s.responsible_user_id)
          const cheia = s.from_leftovers ? 100 : s.amount > 0 ? (s.repaid / s.amount) * 100 : 0
          return (
            <li key={s.id} className="cada-saque-linha">
              <span className="cada-saque-topo">
                <span className="ladrilho-com-selo ladrilho-saque">
                  <Ladrilho cor={c?.color ?? '#8790AD'} icone={c?.icon ?? 'ellipsis'} borda="#5FD4C4" />
                  {p && <Avatar nome={p.name} cor={p.color} tamanho={20} rotulo={`Saque de ${p.name}`} className="selo-avatar" />}
                </span>
                <strong className="cada-saque-nome">{s.name}</strong>
                <span className="cada-saque-valor">{formatarReais(s.amount)}</span>
              </span>
              <span className="cada-saque-barra" aria-hidden="true">
                <span style={{ width: `${cheia}%` }} />
              </span>
              <span className="cada-saque-baixo">
                {s.from_leftovers ? (
                  <span className="cada-saque-restituido">Sem devolução</span>
                ) : (
                  <>
                    <span className="cada-saque-restituido">{`Restituído ${formatarReais(s.repaid)}`}</span>
                    <span className="cada-saque-pendente">{`Pendente ${formatarReais(s.remaining)}`}</span>
                  </>
                )}
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
