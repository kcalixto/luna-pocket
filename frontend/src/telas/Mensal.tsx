import type { ReactNode } from 'react'
import BarraSuperior from '../componentes/BarraSuperior'
import SeletorMes from '../componentes/SeletorMes'

export type PropsMes = { mes: string; mesAtual: string; onMudarMes: (mes: string) => void }

type Props = PropsMes & { titulo?: string; direita?: ReactNode }

// Home, Gestão e Gráficos: barra superior + seletor de mês. O conteúdo de
// cada uma chega na sua feature (07/12, 13, 14).
export default function Mensal({ titulo, direita, mes, mesAtual, onMudarMes }: Props) {
  return (
    <>
      <BarraSuperior titulo={titulo}>{direita}</BarraSuperior>
      <SeletorMes mes={mes} mesAtual={mesAtual} onMudar={onMudarMes} />
      <p className="em-construcao">Em construção.</p>
    </>
  )
}
