import { createRoot } from 'react-dom/client'
import { StrictMode } from 'react'
import '@fontsource-variable/manrope'
import './index.css'
import App from './App'
import { ToastProvider } from './components/ui'
import { ChatProvider } from './context/ChatContext'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ToastProvider>
      <ChatProvider>
        <App />
      </ChatProvider>
    </ToastProvider>
  </StrictMode>,
)
