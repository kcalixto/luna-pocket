import type { ReactNode } from 'react'

type Props = {
  titulo?: string
  children?: ReactNode // à direita: pílula do saldo (12) ou avatares (Gestão)
}

// Lua + "Luna" (Fraunces) + "· Título" opcional.
export default function BarraSuperior({ titulo, children }: Props) {
  return (
    <header className="barra-superior">
      <h1 className="barra-superior-marca">
        <img src="/lua.svg" alt="" width="22" height="22" />
        <span className="barra-superior-nome">Luna</span>
        {titulo && <span className="barra-superior-titulo"> · {titulo}</span>}
      </h1>
      {children && <div className="barra-superior-direita">{children}</div>}
    </header>
  )
}
