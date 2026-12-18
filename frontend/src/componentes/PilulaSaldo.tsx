import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { saldo } from '../api/despesas'
import { formatarReais } from '../dinheiro'

type Props = { versao: number } // sobe quando algo muda na Home: relê o saldo

type Lido = { versao: number; valor: number | null }

// Pílula do saldo na barra superior da Home (Main.png): lua, "SALDO" e o saldo
// acumulado até hoje (o mesmo em qualquer mês e em qualquer home). O toque
// abre a Gestão.
export default function PilulaSaldo({ versao }: Props) {
  const [lido, setLido] = useState<Lido | null>(null)

  useEffect(() => {
    let ativo = true
    void saldo().then((valor) => {
      if (ativo) setLido({ versao, valor })
    })
    return () => {
      ativo = false
    }
  }, [versao])

  // enquanto relê, mostra o último valor
  const texto = lido === null ? '' : lido.valor === null ? '—' : formatarReais(lido.valor)
  return (
    <Link to="/gestao" className="pilula-saldo" aria-label={`Saldo ${texto || '…'}`}>
      <img src="/lua.svg" alt="" width="22" height="22" />
      <span className="pilula-saldo-texto">
        <span className="pilula-saldo-rotulo">Saldo</span>
        <strong className="pilula-saldo-valor">{texto}</strong>
      </span>
    </Link>
  )
}
