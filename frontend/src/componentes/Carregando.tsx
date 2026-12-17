// Esqueleto discreto enquanto o app descobre quem está dentro. O brilho
// para com prefers-reduced-motion (app.css).
export default function Carregando() {
  return (
    <main className="app-coluna carregando" aria-busy="true">
      <output className="esqueletos" aria-label="Carregando">
        <span className="esqueleto esqueleto-barra" />
        <span className="esqueleto esqueleto-mes" />
        <span className="esqueleto esqueleto-cartao" />
      </output>
    </main>
  )
}
