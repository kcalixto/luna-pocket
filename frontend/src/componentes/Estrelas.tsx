// Céu de todas as telas (design system, "Estrelas do fundo"): decorativo,
// fixo atrás do conteúdo e escondido do leitor de tela. ~1 estrela a cada
// 5.200 px², mais densas no topo; ~35% piscam (3–7 s) e algumas viram brilho
// de 4 pontas. Gerado uma vez, com semente fixa: o céu é sempre o mesmo.
// O brilho para com prefers-reduced-motion (app.css).

const LARGURA = 390
const ALTURA = 844

type Estrela = { x: number; y: number; r: number; opacidade: number; pisca?: { duracao: number; atraso: number } }

function sorteador(semente: number) {
  let s = semente
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
}

function gerar(): { estrelas: Estrela[]; brilhos: Array<{ x: number; y: number; t: number }> } {
  const r = sorteador(20261216)
  const total = Math.round((LARGURA * ALTURA) / 5200)
  const estrelas: Estrela[] = []
  for (let i = 0; i < total; i++) {
    estrelas.push({
      x: r() * LARGURA,
      y: Math.pow(r(), 1.7) * ALTURA, // mais densas no topo
      r: 0.6 + r() * 1.0,
      opacidade: 0.25 + r() * 0.6,
      pisca: r() < 0.35 ? { duracao: 3 + r() * 4, atraso: r() * 6 } : undefined,
    })
  }
  const brilhos = Array.from({ length: 4 }, () => ({ x: r() * LARGURA, y: Math.pow(r(), 1.5) * ALTURA * 0.7, t: 3 + r() * 2 }))
  return { estrelas, brilhos }
}

const CEU = gerar()

function quatroPontas(x: number, y: number, t: number) {
  const f = t / 4
  return `M${x} ${y - t} L${x + f} ${y - f} L${x + t} ${y} L${x + f} ${y + f} L${x} ${y + t} L${x - f} ${y + f} L${x - t} ${y} L${x - f} ${y - f} Z`
}

export default function Estrelas() {
  return (
    <svg
      className="estrelas"
      viewBox={`0 0 ${LARGURA} ${ALTURA}`}
      preserveAspectRatio="xMidYMin slice"
      aria-hidden="true"
      focusable="false"
    >
      {CEU.estrelas.map((e, i) => (
        <circle
          key={i}
          className={e.pisca ? 'estrela estrela-pisca' : 'estrela'}
          cx={e.x.toFixed(1)}
          cy={e.y.toFixed(1)}
          r={e.r.toFixed(2)}
          style={{
            opacity: e.opacidade,
            ...(e.pisca && { animationDuration: `${e.pisca.duracao.toFixed(1)}s`, animationDelay: `${e.pisca.atraso.toFixed(1)}s` }),
          }}
        />
      ))}
      {CEU.brilhos.map((b, i) => (
        <path key={`b${i}`} className="estrela estrela-pisca" d={quatroPontas(b.x, b.y, b.t)} style={{ opacity: 0.7, animationDuration: '6s' }} />
      ))}
    </svg>
  )
}
