import { useState } from 'react'
import type { User } from '../../api/auth'
import ContasAPagar from './ContasAPagar'
import ResumoMes from './ResumoMes'

type Props = {
  mes: string
  eu: User
  users: User[]
  today: string
  versao: number // sobe quando um lançamento é salvo pelo "+": tudo recarrega
  onNovo: () => void
}

// Home (04-telas.md, Main): o card do topo e as contas a pagar. Separar,
// pagar, desfazer, editar ou excluir na lista mudam o A pagar: o card recarrega.
export default function Home({ mes, eu, users, today, versao, onNovo }: Props) {
  const [mudancas, setMudancas] = useState(0)
  return (
    <>
      <ResumoMes mes={mes} eu={eu} users={users} today={today} versao={versao + mudancas} />
      <ContasAPagar mes={mes} eu={eu} users={users} today={today} versao={versao} onNovo={onNovo} onMudou={() => setMudancas((n) => n + 1)} />
    </>
  )
}
