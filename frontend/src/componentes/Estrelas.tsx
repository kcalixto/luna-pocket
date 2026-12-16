// Céu de fundo do Login: decorativo, some para leitor de tela. O brilho
// para com prefers-reduced-motion (app.css).
const ESTRELAS: Array<[x: number, y: number, r: number, atraso: number]> = [
  [34, 58, 1.2, 0], [92, 120, 0.8, 1.6], [150, 40, 1, 3.1], [228, 96, 1.4, 0.7],
  [300, 52, 0.9, 2.4], [356, 132, 1.1, 4.2], [60, 210, 0.7, 2.9], [188, 176, 0.9, 1.1],
  [330, 236, 1.2, 3.6], [20, 330, 0.8, 0.4], [262, 300, 0.7, 2.0], [372, 360, 0.9, 4.8],
  [120, 290, 1, 3.3], [210, 380, 0.8, 1.9], [70, 420, 1.1, 0.9], [318, 430, 0.7, 2.7],
]

export default function Estrelas() {
  return (
    <svg className="estrelas" viewBox="0 0 390 460" preserveAspectRatio="xMidYMin slice" aria-hidden="true" focusable="false">
      {ESTRELAS.map(([x, y, r, atraso]) => (
        <circle key={`${x}-${y}`} className="estrela" cx={x} cy={y} r={r} style={{ animationDelay: `${atraso}s` }} />
      ))}
    </svg>
  )
}
