import { WifiOff } from 'lucide-react'
import { useSyncExternalStore } from 'react'
import { estaOffline, ouvirConexao } from '../conexao'

// Sem conexão (feature 16): o app mostra o último estado salvo e as ações não
// funcionam (cada folha avisa o erro dela). O output fica sempre na página
// para o leitor de tela anunciar quando o texto entra.
export default function FaixaConexao() {
  const offline = useSyncExternalStore(ouvirConexao, estaOffline)
  return (
    <output className="faixa-conexao" aria-live="polite">
      {offline && (
        <>
          <WifiOff size={18} aria-hidden="true" />
          <span>Sem conexão · mostrando o último estado salvo.</span>
        </>
      )}
    </output>
  )
}
