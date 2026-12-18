import { useState } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import type { Me, User } from '../api/auth'
import type { Tipo } from '../api/despesas'
import { mesDe } from '../mes'
import Ajustes from '../telas/Ajustes'
import FormDespesa from '../telas/despesa/FormDespesa'
import ContasAPagar from '../telas/home/ContasAPagar'
import Mensal from '../telas/Mensal'
import Avatar from './Avatar'
import BarraAbas from './BarraAbas'
import NovoLancamento from './NovoLancamento'

type Props = { me: Me; onPerfilSalvo: (u: User) => void; onSair: () => void }

// O app depois do login: as abas com URL própria, o "+" e o mês escolhido,
// que é um só para Home, Gestão e Gráficos e sempre começa no mês atual.
export default function Casca({ me, onPerfilSalvo, onSair }: Props) {
  const mesAtual = mesDe(me.today)
  const [mes, setMes] = useState(mesAtual)
  const [novo, setNovo] = useState(false)
  // o formulário aberto pelo "+" (despesa ou receita; saque na feature 11)
  const [form, setForm] = useState<Tipo | null>(null)
  // sobe a cada lançamento salvo: as listas recarregam
  const [versao, setVersao] = useState(0)
  const propsMes = { mes, mesAtual, onMudarMes: setMes }

  return (
    <div className="casca">
      <main className="casca-conteudo">
        <Routes>
          <Route
            path="/"
            element={
              <Mensal {...propsMes}>
                <ContasAPagar mes={mes} eu={me.user} users={me.users} versao={versao} onNovo={() => setNovo(true)} />
              </Mensal>
            }
          />
          <Route
            path="/gestao"
            element={
              <Mensal
                {...propsMes}
                titulo="Gestão"
                direita={
                  <span className="avatares-sobrepostos">
                    {me.users.map((u) => (
                      <Avatar key={u.id} nome={u.name} cor={u.color} tamanho={32} />
                    ))}
                  </span>
                }
              />
            }
          />
          <Route path="/graficos" element={<Mensal {...propsMes} titulo="Gráficos" />} />
          <Route path="/ajustes" element={<Ajustes me={me} onPerfilSalvo={onPerfilSalvo} onSair={onSair} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <BarraAbas onNovo={() => setNovo(true)} />
      {novo && (
        <NovoLancamento
          onEscolher={(tipo) => {
            setNovo(false)
            if (tipo !== 'saque') setForm(tipo)
          }}
          onFechar={() => setNovo(false)}
        />
      )}
      {form && (
        <FormDespesa
          key={form}
          tipo={form}
          eu={me.user}
          users={me.users}
          today={me.today}
          onSalvo={() => {
            setForm(null)
            setVersao((v) => v + 1)
          }}
          onFechar={() => setForm(null)}
        />
      )}
    </div>
  )
}
