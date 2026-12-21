import { Calendar } from 'lucide-react'
import { useId, useState } from 'react'
import Folha from '../../componentes/Folha'
import { type Periodo, limitesDoMes } from './periodo'

type Props = { mes: string; atual: Periodo | null; onEscolher: (p: Periodo | null) => void; onFechar: () => void }

// A folha do chip "Período" (feature 19): De e Até presos ao mês do seletor.
// Aplicar o mês inteiro pelos campos vale como sem período (o chip apaga).
export default function FolhaPeriodo({ mes, atual, onEscolher, onFechar }: Props) {
  const mesInteiro = limitesDoMes(mes)
  const [de, setDe] = useState((atual ?? mesInteiro).de)
  const [ate, setAte] = useState((atual ?? mesInteiro).ate)
  const ids = { de: useId(), ate: useId(), erro: useId() }
  const dentro = (d: string) => d >= mesInteiro.de && d <= mesInteiro.ate
  const invertido = Boolean(de && ate) && de > ate
  const valido = dentro(de) && dentro(ate) && !invertido

  const aplicar = () => onEscolher(de === mesInteiro.de && ate === mesInteiro.ate ? null : { de, ate })

  return (
    <Folha titulo="Período" onFechar={onFechar}>
      <div className="folha-periodo">
        <div className="cartao-campos">
          <div className="linha-campo">
            <Calendar size={22} className="linha-campo-icone" aria-hidden="true" />
            <div className="linha-campo-corpo">
              <label className="linha-campo-rotulo" htmlFor={ids.de}>
                De
              </label>
              <input
                id={ids.de}
                type="date"
                className="linha-campo-entrada"
                min={mesInteiro.de}
                max={mesInteiro.ate}
                value={de}
                onChange={(e) => setDe(e.target.value)}
              />
            </div>
          </div>
          <div className="linha-campo">
            <Calendar size={22} className="linha-campo-icone" aria-hidden="true" />
            <div className="linha-campo-corpo">
              <label className="linha-campo-rotulo" htmlFor={ids.ate}>
                Até
              </label>
              <input
                id={ids.ate}
                type="date"
                className="linha-campo-entrada"
                min={mesInteiro.de}
                max={mesInteiro.ate}
                value={ate}
                aria-invalid={invertido}
                aria-describedby={invertido ? ids.erro : undefined}
                onChange={(e) => setAte(e.target.value)}
              />
              {invertido && (
                <p id={ids.erro} className="campo-erro" role="alert">
                  A data inicial vem depois da final.
                </p>
              )}
            </div>
          </div>
        </div>
        <button type="button" className="botao-primario" disabled={!valido} onClick={aplicar}>
          Aplicar
        </button>
        <button type="button" className="botao-contorno" onClick={() => onEscolher(null)}>
          Mês inteiro
        </button>
      </div>
    </Folha>
  )
}
