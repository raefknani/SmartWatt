import { useContext } from 'react'
import { ChatContext } from '../context/ChatContext'

/** Accès à l'état global de l'assistant (doit être utilisé sous <ChatProvider>). */
export function useChat() {
  const context = useContext(ChatContext)
  if (!context) throw new Error('useChat doit être utilisé à l’intérieur de <ChatProvider>.')
  return context
}
