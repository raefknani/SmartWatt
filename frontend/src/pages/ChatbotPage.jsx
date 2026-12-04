import { useEffect, useState } from 'react'
import ChatInput from '../components/chat/ChatInput'
import ChatWindow from '../components/chat/ChatWindow'
import SuggestionChips from '../components/chat/SuggestionChips'
import { useChat } from '../hooks/useChat'
import { fetchChatSuggestions } from '../services/api'

const FALLBACK_SUGGESTIONS = [
  "Qu'est-ce qui se passe maintenant ?",
  "Quel appareil consomme le plus aujourd'hui ?",
  'Comment réduire ma facture ?',
]

export default function ChatbotPage() {
  // L'état vit désormais dans ChatContext : il survit aux changements de page.
  const { messages, isLoading: loading, error, sendMessage: ask, retry, reset } = useChat()
  const [starters, setStarters] = useState(FALLBACK_SUGGESTIONS)

  useEffect(() => {
    fetchChatSuggestions()
      .then((data) => data.suggestions?.length && setStarters(data.suggestions))
      .catch(() => {})
  }, [])

  const lastAssistant = [...messages].reverse().find((message) => message.role === 'assistant')
  const suggestions = messages.length === 0 ? starters : lastAssistant?.response?.suggestions

  return (
    <section className="flex h-[calc(100dvh-12rem)] min-h-[28rem] flex-col rounded-card border border-line bg-surface shadow-card">
      <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold">Assistant SmartWatt</h2>
          <p className="text-xs text-ink-3">Réponses calculées à partir des données de la maison, sans chiffre inventé.</p>
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={reset}
            disabled={loading}
            className="rounded-control border border-line-strong bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:bg-subtle"
          >
            Nouvelle conversation
          </button>
        )}
      </header>
      <ChatWindow
        messages={messages}
        loading={loading}
        error={error}
        onRetry={retry}
      />
      {!loading && !error && (
        <SuggestionChips suggestions={suggestions} onPick={(text) => ask(text)} disabled={loading} />
      )}
      <ChatInput onSend={(text) => ask(text)} disabled={loading} />
    </section>
  )
}
