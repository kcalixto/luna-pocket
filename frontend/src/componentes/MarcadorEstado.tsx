export type EstadoMarcador = 'pending' | 'reserved' | 'paid' | 'withdrawal'

type Props = {
  estado: EstadoMarcador
  // atrasada não é estado: é a cor de aviso (só pendente e separada atrasam)
  atrasada?: boolean
  tamanho?: number
}

const COR: Record<EstadoMarcador, string> = {
  pending: '#A9B2CC',
  reserved: '#7FB2FF',
  paid: '#8BE0A4',
  withdrawal: '#5FD4C4',
}
const LARANJA = '#FF9F5A'

const TEXTO: Record<EstadoMarcador, string> = {
  pending: 'Pendente',
  reserved: 'Separada',
  paid: 'Paga',
  withdrawal: 'Saque a restituir',
}

// O estado se lê pela forma (docs/handoff/assets/status/), não só pela cor:
// círculo vazio, meia-lua, círculo cheio com check, círculo tracejado.
export default function MarcadorEstado({ estado, atrasada = false, tamanho = 16 }: Props) {
  const atrasa = atrasada && (estado === 'pending' || estado === 'reserved')
  const cor = atrasa ? LARANJA : COR[estado]
  return (
    <svg
      className="marcador-estado"
      role="img"
      aria-label={atrasa ? `${TEXTO[estado]}, atrasada` : TEXTO[estado]}
      width={tamanho}
      height={tamanho}
      viewBox="0 0 16 16"
    >
      {estado === 'paid' ? (
        <>
          <circle cx="8" cy="8" r="6.5" fill={cor} />
          <path d="M5.2 8.2 L7.2 10.1 L10.9 6.2" fill="none" stroke="#0B1020" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : (
        <circle
          cx="8"
          cy="8"
          r="5.5"
          fill="none"
          stroke={cor}
          strokeWidth="2"
          strokeDasharray={estado === 'withdrawal' ? '2.6 2.2' : undefined}
        />
      )}
      {estado === 'reserved' && <path d="M8 2.5 A5.5 5.5 0 0 0 8 13.5 Z" fill={cor} />}
    </svg>
  )
}
