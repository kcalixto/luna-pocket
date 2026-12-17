import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import './styles/fonts.css'
import './styles/tokens.css'
import './styles/app.css'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import { haFolhaAberta } from './componentes/Folha'
import { registrarAtualizacoes } from './pwa'

registrarAtualizacoes(registerSW, () => !haFolhaAberta())

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
)
