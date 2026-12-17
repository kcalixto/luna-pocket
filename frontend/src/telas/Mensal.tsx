import type { ReactNode } from 'react'
import BarraSuperior from '../componentes/BarraSuperior'
import SeletorMes from '../componentes/SeletorMes'

export type PropsMes = { mes: string; mesAtual: string; onMudarMes: (mes: string) => void }

type Props = PropsMes & { titulo?: string; direita?: ReactNode; children?: ReactNode }

// Home, Gestão e Gráficos: barra superior + seletor de mês e o conteúdo de
// cada uma (Home: contas a pagar na 07; Gestão e Gráficos nas 13 e 14).
export default function Mensal({ titulo, direita, mes, mesAtual, onMudarMes, children }: Props) {
  return (
    <>
      <BarraSuperior titulo={titulo}>{direita}</BarraSuperior>
      <SeletorMes mes={mes} mesAtual={mesAtual} onMudar={onMudarMes} />
      {children ?? <p className="em-construcao">Em construção.</p>}
    </>
  )
}
