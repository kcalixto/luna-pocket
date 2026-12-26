import { useEffect, useRef, useState } from 'react'
import type { Conta } from '../../api/despesas'
import { useVoltar } from '../../componentes/Folha'
import { chaveConta, podeMarcar, somaSelecao } from './selecao'

type Args = {
  lista: string // de que lista é a seleção: trocar de lista a zera (mês e home; na tela de Despesas, também os filtros)
  contas: Conta[] | null // a lista na tela (null: carregando ou com erro)
  erro: boolean // a recarga falhou: a seleção zera quando a falha chega (a tela de Despesas mantém a lista e deixa selecionar de novo)
  onSelecionando?: (ativo: boolean) => void // o modo abriu ou fechou (a Casca esconde o "+")
}

const NENHUMA: ReadonlySet<string> = new Set()

// O modo seleção (features 22 e 23): segurar uma conta marca; no modo, tocar
// marca ou desmarca. Cada lista nova poda as marcadas que saíram (uma conta
// que sai e volta não volta marcada). O voltar do Android e o Esc saem do modo
// (a mesma pilha das folhas), e o foco nunca fica no nada ao entrar pela
// pílula ou sair pelo x.
export function useSelecao({ lista, contas, erro, onSelecionando }: Args) {
  const [selecao, setSelecao] = useState<{ lista: string; marcadas: ReadonlySet<string> } | null>(null)
  // zera quando a falha chega, não enquanto ela dura: na tela de Despesas a
  // última leitura boa fica na tela com o aviso, e segurar tem de voltar a funcionar
  const [erroVisto, setErroVisto] = useState(erro)
  if (erro !== erroVisto) {
    setErroVisto(erro)
    if (erro) setSelecao(null)
  }
  if (selecao && selecao.lista !== lista) setSelecao(null)
  else if (selecao && contas) {
    const naLista = new Set(contas.filter(podeMarcar).map(chaveConta))
    const ficam = [...selecao.marcadas].filter((k) => naLista.has(k))
    if (ficam.length !== selecao.marcadas.size) setSelecao(ficam.length > 0 ? { lista: selecao.lista, marcadas: new Set(ficam) } : null)
  }
  const soma = selecao && contas ? somaSelecao(contas, selecao.marcadas) : null
  const selecionando = soma !== null && soma.quantidade > 0
  const marcar = (chave: string) => setSelecao((s) => ({ lista, marcadas: new Set(s?.lista === lista ? [...s.marcadas, chave] : [chave]) }))
  const alternarChave = (chave: string) =>
    setSelecao((s) => {
      const marcadas = new Set(s?.lista === lista ? s.marcadas : [])
      if (marcadas.has(chave)) marcadas.delete(chave)
      else marcadas.add(chave)
      return { lista, marcadas }
    })
  // o foco vai ao corpo da linha segurada, ou da primeira marcada
  const focar = useRef<string | null>(null)
  const listaRef = useRef<HTMLUListElement>(null)
  const primeiraMarcada = selecionando && contas ? (contas.map(chaveConta).find((k) => selecao?.marcadas.has(k)) ?? null) : null
  const sair = () => {
    focar.current = primeiraMarcada
    setSelecao(null)
  }
  useVoltar(selecionando, sair)
  const avisar = useRef(onSelecionando)
  useEffect(() => {
    avisar.current = onSelecionando
  }, [onSelecionando])
  // o modo abriu ou fechou: avisa a Casca e, se o foco ficou no nada, o devolve
  useEffect(() => {
    avisar.current?.(selecionando)
    const chave = focar.current
    focar.current = null
    const ativo = document.activeElement
    if (!chave || (ativo && ativo !== document.body && ativo.isConnected)) return
    const li = [...(listaRef.current?.children ?? [])].find((el) => (el as HTMLElement).dataset.chave === chave)
    li?.querySelector<HTMLElement>('.linha-despesa-corpo')?.focus()
  }, [selecionando])
  useEffect(() => () => avisar.current?.(false), [])

  return {
    selecionando,
    marcadas: selecionando && selecao ? selecao.marcadas : NENHUMA,
    quantidade: selecionando ? soma.quantidade : 0,
    total: soma?.total ?? 0,
    listaRef,
    sair,
    // definida = selecionando; a que não se marca fica sem marcador (travada)
    marcada: (c: Conta) => (selecionando && podeMarcar(c) ? (selecao?.marcadas.has(chaveConta(c)) ?? false) : undefined),
    travada: (c: Conta) => selecionando && !podeMarcar(c),
    segurar: (c: Conta) => {
      if (!podeMarcar(c)) return
      focar.current = chaveConta(c)
      marcar(chaveConta(c))
    },
    alternar: (c: Conta) => {
      if (podeMarcar(c)) alternarChave(chaveConta(c))
    },
  }
}
