import { useEffect, useState } from 'react'
import type { Categoria } from '../../api/categorias'
import { saldo } from '../../api/despesas'
import { type Saque, restituir } from '../../api/saques'
import CampoValor from '../../componentes/CampoValor'
import Folha from '../../componentes/Folha'
import PreviaSaldo from '../../componentes/PreviaSaldo'
import { formatarReais } from '../../dinheiro'
import { desatualizou, mensagemSaque, subtituloSaque } from './textos'

type Props = {
  saque: Saque
  categoria?: Categoria
  onFeito: (s: Saque) => void
  onFechar: () => void
  // 409/404 ou o que falta mudou: quem abriu recarrega o que mostra
  onDesatualizada?: () => void
}

// Restituir saque (Restituir.png): o devolvido com a barra, "Quanto devolver
// agora" (sugerido: o que falta; pode ser uma parte), o chip "Tudo" (decisão
// do dono: só ele), a prévia do saldo e Cancelar | Restituir R$ x.
export default function Restituir({ saque: s, categoria, onFeito, onFechar, onDesatualizada }: Props) {
  const [valor, setValor] = useState(s.remaining)
  const [atual, setAtual] = useState<number | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  useEffect(() => {
    let ativo = true
    void saldo().then((v) => {
      if (ativo) setAtual(v)
    })
    return () => {
      ativo = false
    }
  }, [])

  async function confirmar() {
    if (valor <= 0) {
      setErro('Digite o valor.')
      return
    }
    // a API recusa também; aqui só para o aviso chegar antes
    if (valor > s.remaining) {
      setErro(mensagemSaque('exceeds_remaining', 'restituir', s))
      return
    }
    setEnviando(true)
    setErro(null)
    const r = await restituir(s.id, valor)
    setEnviando(false)
    if (r.ok) {
      onFeito(r.saque)
      return
    }
    setErro(mensagemSaque(r.erro, 'restituir', s))
    if (desatualizou(r.erro)) onDesatualizada?.()
  }

  return (
    <Folha titulo="Restituir saque" subtitulo={subtituloSaque(s, categoria)} onFechar={onFechar}>
      <div className="folha-valor">
        <div className="quadro-devolvido" data-testid="devolvido">
          <p className="quadro-devolvido-linha">
            <span>Devolvido</span>
            <span>
              <strong className="texto-saque">{formatarReais(s.repaid)}</strong> de {formatarReais(s.amount)}
            </span>
          </p>
          <progress className="barra-devolvido" aria-label="Devolvido" value={s.repaid} max={s.amount} />
          <p className="quadro-devolvido-falta">
            Falta <strong>{formatarReais(s.remaining)}</strong>
          </p>
        </div>
        <CampoValor rotulo="Quanto devolver agora" valor={valor} onMudar={setValor} cor="var(--luna-saque)" />
        <p className="folha-valor-dica">Sugerido: o que falta. Pode devolver só uma parte.</p>
        <div className="chips-valor">
          <button
            type="button"
            className={valor === s.remaining ? 'chip-valor ativo' : 'chip-valor'}
            aria-pressed={valor === s.remaining}
            onClick={() => setValor(s.remaining)}
          >
            Tudo · {formatarReais(s.remaining)}
          </button>
        </div>
        <PreviaSaldo atual={atual} delta={valor} />
        {erro && (
          <p className="campo-erro centro" role="alert">
            {erro}
          </p>
        )}
        <div className="folha-valor-botoes">
          {/* enquanto envia, o pedido já foi: cancelar não desfaria nada */}
          <button type="button" className="botao-secundario" disabled={enviando} onClick={onFechar}>
            Cancelar
          </button>
          <button type="button" className="botao-restituir" disabled={enviando} onClick={() => void confirmar()}>
            {`Restituir ${formatarReais(valor)}`}
          </button>
        </div>
      </div>
    </Folha>
  )
}
