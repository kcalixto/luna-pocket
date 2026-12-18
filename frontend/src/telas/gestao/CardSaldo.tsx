import type { User } from '../../api/auth'
import type { SaldoComposto } from '../../api/mes'
import Avatar from '../../componentes/Avatar'
import MarcadorEstado from '../../componentes/MarcadorEstado'
import { formatarReais } from '../../dinheiro'
import { sempreComSinal } from '../home/sinal'

type Props = { saldo: SaldoComposto; users: User[] }

// Card do saldo da Gestão (Gestao.png): o saldo acumulado (D1) e as três
// parcelas que o somam, com o separado aguardando por pessoa. Tudo vem
// pronto do /api/month; aqui só se formata.
export default function CardSaldo({ saldo: s, users }: Props) {
  return (
    <section className="card-saldo" aria-labelledby="card-saldo-titulo">
      <h2 id="card-saldo-titulo" className="card-saldo-rotulo">
        <img src="/lua.svg" alt="" width="22" height="22" />
        Saldo reservado · conta conjunta
      </h2>
      <p className="card-saldo-valor" data-testid="saldo">
        {formatarReais(s.saldo)}
      </p>
      <p className="card-saldo-nota">Dinheiro separado para as contas. Receitas não entram aqui.</p>
      <ul className="composicao" aria-label="De onde vem o saldo">
        <li>
          <span className="composicao-linha">
            <span className="composicao-marcador" aria-hidden="true">
              <MarcadorEstado estado="reserved" />
            </span>
            <span className="composicao-rotulo">Separado, aguardando pagamento</span>
            <span className="composicao-valor">{sempreComSinal(s.separadoAguardando)}</span>
          </span>
          <span className="composicao-chips">
            {users.map((u) => (
              <span key={u.id} className="chip-pessoa">
                <Avatar nome={u.name} cor={u.color} tamanho={20} decorativo />
                <span>{u.name}</span>
                <strong>{formatarReais(s.porPessoa[u.id] ?? 0)}</strong>
              </span>
            ))}
          </span>
        </li>
        <li>
          <span className="composicao-linha">
            <span className="composicao-marcador" aria-hidden="true">
              <MarcadorEstado estado="withdrawal" />
            </span>
            <span className="composicao-rotulo">Saques a restituir</span>
            <span className="composicao-valor">−{formatarReais(s.saquesARestituir)}</span>
          </span>
        </li>
        <li>
          <span className="composicao-linha">
            <span className="composicao-marcador" aria-hidden="true">
              <img src="/lua.svg" alt="" width="16" height="16" />
            </span>
            <span className="composicao-rotulo">Sobras de contas pagas</span>
            <span className="composicao-valor">{sempreComSinal(s.sobras)}</span>
          </span>
        </li>
      </ul>
    </section>
  )
}
