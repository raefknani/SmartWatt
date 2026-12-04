import { useEffect, useRef } from 'react'
import ChatMessage from './ChatMessage'

export default function ChatWindow({ messages, loading, error, onRetry, emptyState }) {
  const bottomRef = useRef(null)

  // Défilement automatique vers le dernier message.
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages.length, loading, error])

  return (
    <div className="flex-1 space-y-3 overflow-y-auto p-3" role="log" aria-live="polite">
      {messages.length === 0 && emptyState}
      {messages.length === 0 && !emptyState && (
        <p className="py-8 text-center text-sm text-ink-3">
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
          <div className="rounded-2xl rounded-bl-sm border border-line bg-surface px-4 py-2.5 text-sm text-ink-3 shadow-card" aria-label="L'assistant écrit">
            <span className="animate-pulse">…</span>
          </div>
        </div>
      )}
      {error && (
        <div className="flex items-center justify-between gap-3 rounded-control border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-danger-strong" role="alert">
          <span>{error}</span>
          <button type="button" onClick={onRetry} className="shrink-0 rounded-control border border-danger/40 bg-surface px-3 py-1 font-semibold text-danger-strong">
            Réessayer
          </button>
        </div>
      )}
      <div ref={bottomRef} />
    </div>
  )
}
