import { ChartPie, House, Plus, Settings, Wallet } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Link, useLocation } from 'react-router'

type Props = {
  onNovo: () => void
  semMais?: boolean // a barra da seleção da Home está aberta (feature 22): o "+" sai para não ficar por cima dela
}

type Aba = { para: string; nome: string; Icone: LucideIcon }

const ESQUERDA: Aba[] = [
  { para: '/', nome: 'Home', Icone: House },
  { para: '/gestao', nome: 'Gestão', Icone: Wallet },
]
const DIREITA: Aba[] = [
  { para: '/graficos', nome: 'Gráficos', Icone: ChartPie },
  { para: '/ajustes', nome: 'Ajustes', Icone: Settings },
]

// a Home na raiz e na tela de Despesas aberta por ela (feature 23); as outras
// também nas telas de dentro (Gestão → Histórico, 18, e → Despesas, 23)
function acesa(para: string, rota: string): boolean {
  if (para === '/') return rota === '/' || rota === '/despesas'
  return rota === para || rota.startsWith(`${para}/`)
}

function Item({ para, nome, Icone }: Aba) {
  const ativa = acesa(para, useLocation().pathname)
  return (
    <Link to={para} className="aba" aria-current={ativa ? 'page' : undefined}>
      <Icone size={22} strokeWidth={ativa ? 2.2 : 1.8} aria-hidden="true" />
      <span>{nome}</span>
    </Link>
  )
}

// 4 abas com o "+" no meio (design system, "Barra de abas"), com
// aria-current="page" na ativa.
export default function BarraAbas({ onNovo, semMais = false }: Props) {
  return (
    <nav className="barra-abas" aria-label="Abas">
      {ESQUERDA.map((a) => (
        <Item key={a.para} {...a} />
      ))}
      <div className="barra-abas-centro">
        {!semMais && (
          <button type="button" className="botao-mais" aria-label="Novo lançamento" onClick={onNovo}>
            <Plus size={28} strokeWidth={2.4} aria-hidden="true" />
          </button>
        )}
      </div>
      {DIREITA.map((a) => (
        <Item key={a.para} {...a} />
      ))}
    </nav>
  )
}
