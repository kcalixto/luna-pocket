import { Lock } from 'lucide-react'
import type { User } from '../../api/auth'
import type { Categoria } from '../../api/categorias'
import type { SaqueConta } from '../../api/despesas'
import Avatar from '../../componentes/Avatar'
import Folha from '../../componentes/Folha'
import Ladrilho from '../../componentes/Ladrilho'
import { dataCurta, formatarReais } from '../../dinheiro'

type Props = { saque: SaqueConta; categoria?: Categoria; responsavel?: User; onFechar: () => void }

// O saque da outra pessoa, só leitura (feature 18, resposta 22): os dados e as
// restituições, sem nenhuma ação. Só o responsável edita ou restitui, e a API
// recusa os outros.
export default function SaqueSoLeitura({ saque: s, categoria, responsavel, onFechar }: Props) {
  return (
    <Folha titulo={s.name} icone={<Ladrilho cor={categoria?.color ?? '#8790AD'} icone={categoria?.icon ?? 'ellipsis'} />} onFechar={onFechar}>
      <div className="saque-so-leitura">
        <strong className="detalhe-valor" data-testid="saque-valor">
          {formatarReais(s.amount)}
        </strong>
        <ul className="so-leitura-dados" aria-label="Dados do saque">
          {s.from_leftovers ? (
            // sem devolução (feature 20): saiu das sobras, nada a restituir
            <li>
              <span>Devolução</span>
              <strong>Sem devolução</strong>
            </li>
          ) : (
            <>
              <li>
                <span>Restituído</span>
                <strong>{formatarReais(s.repaid)}</strong>
              </li>
              <li>
                <span>Falta</span>
                <strong>{formatarReais(s.remaining)}</strong>
              </li>
            </>
          )}
          <li>
            <span>Data</span>
            <strong>{dataCurta(s.date)}</strong>
          </li>
          <li>
            <span>Categoria</span>
            <strong>{categoria?.name ?? '—'}</strong>
          </li>
          <li>
            <span>Responsável</span>
            <strong className="so-leitura-pessoa">
              {responsavel && <Avatar nome={responsavel.name} cor={responsavel.color} tamanho={22} decorativo />}
              {responsavel?.name ?? '—'}
            </strong>
          </li>
          {s.description && (
            <li>
              <span>Descrição</span>
              <strong>{s.description}</strong>
            </li>
          )}
        </ul>
        {s.repayments.length > 0 && (
          <ul className="so-leitura-dados" aria-label="Restituições">
            {s.repayments.map((r, n) => (
              <li key={`${r.date}-${n}`}>
                <span>Restituição</span>
                <strong>
                  {formatarReais(r.amount)} · {dataCurta(r.date)}
                </strong>
              </li>
            ))}
          </ul>
        )}
        <p className="folha-valor-nota">
          <Lock size={18} aria-hidden="true" />
          Só quem fez o saque edita ou restitui.
        </p>
      </div>
    </Folha>
  )
}
