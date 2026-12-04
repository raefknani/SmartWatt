import { createRoot } from 'react-dom/client'
import { StrictMode } from 'react'
import '@fontsource-variable/manrope'
import './index.css'
import App from './App'
import { ToastProvider } from './components/ui'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ToastProvider>
      <App />
    </ToastProvider>
  </StrictMode>,
)
