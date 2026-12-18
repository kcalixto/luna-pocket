import { formatarReais } from '../../dinheiro'

type Props = { fatias: { cor: string; valor: number }[]; rotulo: string }

const R = 80
const VOLTA = 2 * Math.PI * R

// Anel por categoria (Graficos.png): uma fatia por categoria na cor dela, em
// SVG (sem biblioteca), e no centro o total e o rótulo. O desenho é
// decorativo: quem informa é a legenda.
export default function Anel({ fatias, rotulo }: Props) {
  const total = fatias.reduce((s, f) => s + f.valor, 0)
  // um respiro entre as fatias (sem ele, com uma só)
  const folga = fatias.length > 1 ? 2.5 : 0
  // onde cada fatia começa: a soma das anteriores
  const comprimentos = fatias.map((f) => (f.valor / total) * VOLTA)
  const inicios = comprimentos.map((_, i) => comprimentos.slice(0, i).reduce((s, c) => s + c, 0))
  return (
    <div className="anel">
      <svg viewBox="0 0 200 200" className="anel-svg" aria-hidden="true">
        <circle cx="100" cy="100" r={R} className="anel-fundo" />
        {fatias.map((f, i) => (
          <circle
            // as fatias não mudam de ordem dentro de um desenho
            key={i}
            cx="100"
            cy="100"
            r={R}
            className="anel-fatia"
            style={{ stroke: f.cor }}
            strokeDasharray={`${Math.max(comprimentos[i]! - folga, 0.5)} ${VOLTA}`}
            strokeDashoffset={-inicios[i]!}
          />
        ))}
      </svg>
      <div className="anel-centro">
        <strong className="anel-total" data-testid="total">
          {formatarReais(total)}
        </strong>
        <span className="anel-rotulo" data-testid="rotulo">
          {rotulo}
        </span>
      </div>
    </div>
  )
}
