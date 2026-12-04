import { useEffect, useRef } from 'react'
import ChatMessage from './ChatMessage'

export default function ChatWindow({ messages, loading, error, onRetry }) {
  const bottomRef = useRef(null)

  // Défilement automatique vers le dernier message.
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages.length, loading, error])

  return (
    <div className="flex-1 space-y-3 overflow-y-auto p-3" role="log" aria-live="polite">
      {messages.length === 0 && (
        <p className="py-8 text-center text-sm text-slate-500">
          Posez une question sur votre consommation, votre production solaire, votre batterie ou votre facture.
          <br />
          Les réponses s'appuient uniquement sur les données de la maison simulée.
        </p>
      )}
      {messages.map((message) => (
        <ChatMessage key={message.id} message={message} />
      ))}
      {loading && (
        <div className="flex justify-start">
          <div className="rounded-2xl rounded-bl-sm border border-blue-100 bg-white px-4 py-2.5 text-sm text-slate-500 shadow-sm" aria-label="L'assistant écrit">
            <span className="animate-pulse">…</span>
          </div>
        </div>
      )}
      {error && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-critical/40 bg-critical/10 px-3 py-2 text-sm" role="alert">
          <span>{error}</span>
          <button type="button" onClick={onRetry} className="shrink-0 rounded-lg border border-critical/40 bg-white px-3 py-1 text-critical">
            Réessayer
          </button>
        </div>
      )}
      <div ref={bottomRef} />
    </div>
  )
}
