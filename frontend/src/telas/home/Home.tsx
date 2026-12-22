import { useState } from 'react'
import FaixaOutro from './FaixaOutro'
import type { ResumoHome } from './resumo'
import SeletorHome from './SeletorHome'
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
  onMudou?: () => void // uma ação na lista mudou o saldo: a pílula (na Casca) recarrega
  onSelecionando?: (ativo: boolean) => void // o modo seleção de Contas a pagar (feature 22): a Casca esconde o "+"
  // a home aberta, guardada na Casca para a volta da tela de Despesas cair
  // nela (feature 23); sem elas, a Home a guarda sozinha
  pessoaId?: string
  onPessoa?: (id: string) => void
}

// Home (04-telas.md, Main): o card do topo e as contas a pagar. Separar,
// pagar, desfazer, editar ou excluir na lista mudam o A pagar: o card recarrega.
export default function Home({ mes, eu, users, today, versao, onNovo, onMudou, onSelecionando, pessoaId: deFora, onPessoa }: Props) {
  const [mudancas, setMudancas] = useState(0)
  const [resumo, setResumo] = useState<ResumoHome | null>(null)
  // a home aberta (feature 12): sempre começa na de quem está logado
  const [interna, setInterna] = useState(eu.id)
  const pessoaId = deFora ?? interna
  const setPessoaId = onPessoa ?? setInterna
  const pessoa = users.find((u) => u.id === pessoaId) ?? eu
  return (
    <>
      <SeletorHome eu={eu} users={users} pessoa={pessoa} onEscolher={(u) => setPessoaId(u.id)} />
      {pessoa.id !== eu.id && <FaixaOutro pessoa={pessoa} onVoltar={() => setPessoaId(eu.id)} />}
      <ResumoMes mes={mes} eu={eu} pessoa={pessoa} users={users} today={today} versao={versao + mudancas} onResumo={setResumo} />
      <ContasAPagar
        mes={mes}
        eu={eu}
        pessoa={pessoa}
        users={users}
        today={today}
        rodape={resumo}
        versao={versao}
        onNovo={onNovo}
        onSelecionando={onSelecionando}
        onMudou={() => {
          setMudancas((n) => n + 1)
          onMudou?.()
        }}
      />
    </>
  )
}
