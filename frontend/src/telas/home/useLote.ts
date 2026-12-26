import { useState } from 'react'
import type { Conta } from '../../api/despesas'
import { type AcaoLote, acoesLote } from './lote'

// O caminho das ações em lote (feature 25), na Home e na tela de Despesas: a
// folha com as ações possíveis e, no lugar dela, a confirmação da escolhida.
// A escolhida guarda os itens daquele momento: a recarga depois de um 409 muda
// (ou zera) a seleção, mas não o que a pessoa está lendo no diálogo.
export function useLote(contas: Conta[] | null, marcadas: ReadonlySet<string>, eu: string) {
  const [etapa, setEtapa] = useState<'acoes' | AcaoLote | null>(null)
  const { acoes, fora } = acoesLote(contas ?? [], marcadas, eu)
  // a seleção zerou com a folha aberta: fecha de vez, sem reabrir na próxima
  if (etapa === 'acoes' && acoes.length === 0) setEtapa(null)
  return {
    acoes,
    fora,
    etapa,
    abrir: acoes.length > 0 ? () => setEtapa('acoes') : undefined,
    escolher: (a: AcaoLote) => setEtapa(a),
    fechar: () => setEtapa(null),
  }
}
