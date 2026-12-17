import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/fonts.css'
import './styles/tokens.css'
import './styles/app.css'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import { registrarAtualizacoes } from './pwa'

registrarAtualizacoes(registerSW)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
