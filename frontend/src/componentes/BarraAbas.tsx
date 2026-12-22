import { ChartPie, House, Plus, Settings, Wallet } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { NavLink } from 'react-router'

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

function Item({ para, nome, Icone }: Aba) {
  return (
    // a Home só na raiz; as outras também nas telas de dentro (Gestão → Histórico, 18)
    <NavLink to={para} end={para === '/'} className="aba">
      {({ isActive }) => (
        <>
          <Icone size={22} strokeWidth={isActive ? 2.2 : 1.8} aria-hidden="true" />
          <span>{nome}</span>
        </>
      )}
    </NavLink>
  )
}

// 4 abas com o "+" no meio (design system, "Barra de abas"). O NavLink põe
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
