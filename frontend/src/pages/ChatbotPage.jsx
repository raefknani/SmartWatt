import { useEffect, useRef, useState } from 'react'
import ChatInput from '../components/chat/ChatInput'
import ChatWindow from '../components/chat/ChatWindow'
import SuggestionChips from '../components/chat/SuggestionChips'
import { fetchChatSuggestions, sendChatMessage } from '../services/api'

const FALLBACK_SUGGESTIONS = [
  "Qu'est-ce qui se passe maintenant ?",
  "Quel appareil consomme le plus aujourd'hui ?",
  'Comment réduire ma facture ?',
]

function errorMessage(error) {
  if (error.response?.status === 422) return 'Message invalide (vide ou plus de 500 caractères).'
  if (error.response?.status === 503) return "La simulation n'est pas encore prête. Réessayez dans un instant."
  if (error.response) return `Erreur du serveur (${error.response.status}).`
  return "Impossible de joindre l'assistant. Vérifiez votre connexion."
}

export default function ChatbotPage() {
  // L'historique vit uniquement ici (état React) : le serveur est sans état.
  const [messages, setMessages] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [starters, setStarters] = useState(FALLBACK_SUGGESTIONS)
  const failedText = useRef(null)
  const nextId = useRef(1)

  useEffect(() => {
    fetchChatSuggestions()
      .then((data) => data.suggestions?.length && setStarters(data.suggestions))
      .catch(() => {})
  }, [])

  const ask = async (text, { retry = false } = {}) => {
    // En cas de nouvel essai, la bulle utilisateur existe déjà : on ne la duplique pas.
    const previous = retry ? messages.slice(0, -1) : messages
    if (!retry) {
      setMessages((current) => [...current, { id: nextId.current++, role: 'user', content: text }])
    }
    setLoading(true)
    setError('')
    try {
      const response = await sendChatMessage(text, previous)
      failedText.current = null
      setMessages((current) => [
        ...current,
        { id: nextId.current++, role: 'assistant', content: response.answer, response },
      ])
    } catch (requestError) {
      failedText.current = text
      setError(errorMessage(requestError))
    } finally {
      setLoading(false)
    }
  }

  const lastAssistant = [...messages].reverse().find((message) => message.role === 'assistant')
  const suggestions = messages.length === 0 ? starters : lastAssistant?.response?.suggestions

  return (
    <section className="flex h-[calc(100vh-7rem)] min-h-[28rem] flex-col rounded-lg border border-blue-200 bg-tile shadow-sm">
      <header className="flex items-center justify-between gap-3 border-b border-blue-100 px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold">Assistant SmartWatt</h2>
          <p className="text-xs text-slate-500">Réponses calculées à partir des données de la maison, sans chiffre inventé.</p>
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={() => { setMessages([]); setError('') }}
            disabled={loading}
            className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs text-blue-700"
          >
            Nouvelle conversation
          </button>
        )}
      </header>
      <ChatWindow
        messages={messages}
        loading={loading}
        error={error}
        onRetry={() => failedText.current && ask(failedText.current, { retry: true })}
      />
      {!loading && !error && (
        <SuggestionChips suggestions={suggestions} onPick={(text) => ask(text)} disabled={loading} />
      )}
      <ChatInput onSend={(text) => ask(text)} disabled={loading} />
    </section>
  )
}
