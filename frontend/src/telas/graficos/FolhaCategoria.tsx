import type { ReactNode } from 'react'
import type { User } from '../../api/auth'
import type { Categoria } from '../../api/categorias'
import Folha from '../../componentes/Folha'
import Ladrilho from '../../componentes/Ladrilho'
import LinhaDespesa from '../../componentes/LinhaDespesa'
import LinhaReceita from '../../componentes/LinhaReceita'
import LinhaSaque from '../../componentes/LinhaSaque'
import { formatarReais } from '../../dinheiro'
import type { Lancamento } from './agrupar'

type Props = {
  categoria?: Categoria
  subtitulo: string // "Despesas · 1 a 15 de dez."
  lancamentos: Lancamento[] // os que somam a fatia, já por data
  eu: User
  usuario: (id: string) => User | undefined
  aviso?: ReactNode // a recarga falhou: a lista é a de antes (o fundo está inerte, o aviso vem aqui)
  onAbrir: (l: Lancamento) => void // Detalhe, Editar saque (ou só leitura), Editar receita
  onAcao: (l: Lancamento) => void // a pílula: Separar, Pagar ou Restituir
  onFechar: () => void
}

// A folha da categoria dos Gráficos (feature 21): os lançamentos que formam o
// valor da legenda, com os filtros da tela, nas mesmas linhas da Home. O
// total é a soma do que entrou na fatia (no saque com estado, o que falta ou
// o que voltou).
export default function FolhaCategoria({ categoria, subtitulo, lancamentos, eu, usuario, aviso, onAbrir, onAcao, onFechar }: Props) {
  const total = lancamentos.reduce((s, l) => s + l.valor, 0)
  const n = lancamentos.length
  return (
    <Folha
      titulo={categoria?.name ?? 'Sem categoria'}
      subtitulo={subtitulo}
      icone={<Ladrilho cor={categoria?.color ?? '#8790AD'} icone={categoria?.icon ?? 'ellipsis'} />}
      onFechar={onFechar}
    >
      {aviso}
      {n === 0 ? (
        <p className="graficos-vazio">Nada mais com esses filtros.</p>
      ) : (
        <>
          <p className="folha-categoria-total" data-testid="total-categoria">
            {`${n} ${n === 1 ? 'lançamento' : 'lançamentos'} · ${formatarReais(total)}`}
          </p>
          <ul className="lista-contas folha-categoria-lista" aria-label="Lançamentos">
            {lancamentos.map((l) => (
              <li key={`${l.tipo}:${l.item.id}`}>{linha(l)}</li>
            ))}
          </ul>
        </>
      )}
    </Folha>
  )

  function linha(l: Lancamento) {
    if (l.tipo === 'despesa') {
      return (
        <LinhaDespesa despesa={l.item} categoria={categoria} pessoa={usuario(l.item.effective_user_id)} onAbrir={() => onAbrir(l)} onAcao={() => onAcao(l)} />
      )
    }
    if (l.tipo === 'saque') {
      const soLeitura = l.item.responsible_user_id !== eu.id
      return (
        <LinhaSaque
          saque={l.item}
          categoria={categoria}
          pessoa={usuario(l.item.responsible_user_id)}
          soLeitura={soLeitura}
          onAbrir={() => onAbrir(l)}
          onVer={soLeitura ? () => onAbrir(l) : undefined}
          onRestituir={() => onAcao(l)}
        />
      )
    }
    return <LinhaReceita receita={l.item} categoria={categoria} pessoa={usuario(l.item.responsible_user_id)} onAbrir={() => onAbrir(l)} />
  }
}
