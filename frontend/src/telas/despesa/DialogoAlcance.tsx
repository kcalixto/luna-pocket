import { useId, useState } from 'react'
import type { Alcance } from '../../api/despesas'
import Folha from '../../componentes/Folha'

export type OpcaoAlcance = { valor: Alcance; nome: string; explicacao?: string }

type Props = {
  titulo: string
  subtitulo: string
  // sem opções: confirmação simples (lançamento único)
  opcoes?: OpcaoAlcance[]
  nota?: string
  rotulo: string // "Salvar" ou "Excluir"
  perigo?: boolean
  // devolve a mensagem de erro a mostrar aqui, ou null (quem chamou fecha)
  enviar: (alcance: Alcance | undefined) => Promise<string | null>
  onFechar: () => void
}

// Diálogo de alcance (Alcance.png): cartão no meio da tela com as opções
// como rádio (a 1ª vem marcada: é a que muda menos) e Cancelar | ação.
export default function DialogoAlcance({ titulo, subtitulo, opcoes, nota, rotulo, perigo = false, enviar, onFechar }: Props) {
  const [alcance, setAlcance] = useState<Alcance | undefined>(opcoes?.[0]?.valor)
  const [erro, setErro] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const nome = useId()

  async function confirmar() {
    setEnviando(true)
    setErro(null)
    const msg = await enviar(alcance)
    setEnviando(false)
    if (msg) setErro(msg)
  }

  return (
    <Folha titulo={titulo} subtitulo={subtitulo} centro onFechar={onFechar}>
      <div className="dialogo-alcance">
        {opcoes && (
          <fieldset className="opcoes-alcance">
            <legend className="visualmente-oculto">{titulo}</legend>
            {opcoes.map((o) => (
              <label key={o.valor} className="opcao-alcance">
                <input type="radio" name={nome} className="visualmente-oculto" checked={alcance === o.valor} onChange={() => setAlcance(o.valor)} />
                <span className="opcao-alcance-marca" aria-hidden="true" />
                <span className="opcao-alcance-texto">
                  <strong>{o.nome}</strong>
                  {o.explicacao && <span className="opcao-alcance-explicacao">{o.explicacao}</span>}
                </span>
              </label>
            ))}
          </fieldset>
        )}
        {nota && <p className="dialogo-alcance-nota">{nota}</p>}
        {erro && (
          <p className="campo-erro centro" role="alert">
            {erro}
          </p>
        )}
        <div className="dialogo-botoes">
          {/* enquanto envia, o pedido já foi: cancelar não desfaria nada */}
          <button type="button" className="botao-secundario" disabled={enviando} onClick={onFechar}>
            Cancelar
          </button>
          <button type="button" className={perigo ? 'botao-perigo' : 'botao-primario'} disabled={enviando} onClick={() => void confirmar()}>
            {rotulo}
          </button>
        </div>
      </div>
    </Folha>
  )
}
