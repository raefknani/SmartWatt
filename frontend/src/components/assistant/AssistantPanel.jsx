import { Minus, RotateCcw, Sparkles, X } from 'lucide-react'
import { useEffect, useId, useRef } from 'react'
import { useChat } from '../../hooks/useChat'
import ChatInput from '../chat/ChatInput'
import ChatWindow from '../chat/ChatWindow'
import SuggestionChips from '../chat/SuggestionChips'
import { Button } from '../ui'
import { PANEL_ID } from './AssistantLauncher'
import { suggestionsFor } from './pageSuggestions'

const DEFAULT_SUGGESTIONS = suggestionsFor('dashboard')

function Welcome({ suggestions, onPick }) {
  return (
    <div className="flex flex-col items-center px-2 py-6 text-center">
      <span className="grid size-12 place-items-center rounded-full bg-brand text-accent">
        <Sparkles className="size-6" aria-hidden="true" />
      </span>
      <p className="mt-3 font-semibold text-ink">Bonjour ! Que voulez-vous savoir ?</p>
      <p className="mt-1 text-sm text-ink-3">
        Je réponds uniquement à partir des données de votre maison simulée, sans chiffre inventé.
      </p>
      <div className="mt-2 -mx-3 w-full">
        <SuggestionChips suggestions={suggestions} onPick={onPick} />
      </div>
    </div>
  )
}

/**
 * Panneau de discussion. Toujours monté (masqué par `hidden` quand fermé) :
 * le défilement et le brouillon en cours sont conservés entre deux ouvertures.
 * Mobile (< 640 px) : plein écran ; sinon 380 × 560 px au-dessus du bouton.
 */
/** `suggestions` : questions d'accueil propres à la page affichée (voir pageSuggestions.js). */
export function AssistantPanel({ suggestions = DEFAULT_SUGGESTIONS }) {
  const { messages, isOpen, isLoading, error, sendMessage, retry, reset, close, launcherRef } = useChat()
  const titleId = useId()
  const inputRef = useRef(null)
  const wasOpen = useRef(isOpen)

  // Focus : dans le champ à l'ouverture, retour au bouton flottant à la fermeture.
  useEffect(() => {
    if (isOpen) requestAnimationFrame(() => inputRef.current?.focus())
    else if (wasOpen.current) launcherRef.current?.focus()
    wasOpen.current = isOpen
  }, [isOpen, launcherRef])

  const lastAssistant = [...messages].reverse().find((message) => message.role === 'assistant')
  const followUps = lastAssistant?.response?.suggestions

  return (
    <section
      id={PANEL_ID}
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
      hidden={!isOpen}
      onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation(); close() } }}
      className="fixed inset-0 z-[45] flex h-[100dvh] animate-assistant-in flex-col bg-surface sm:inset-auto sm:right-6 sm:bottom-24 sm:h-[560px] sm:max-h-[calc(100dvh-8rem)] sm:w-[380px] sm:origin-bottom-right sm:rounded-card sm:border sm:border-line sm:shadow-pop"
      style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <header className="flex items-start gap-2 border-b border-line py-3 pl-4 pr-2">
        <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-brand text-accent">
          <Sparkles className="size-4" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="text-sm font-bold text-ink">Assistant SmartWatt</h2>
          <p className="text-xs text-ink-3">Répond à partir de vos données simulées</p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          iconOnly
          icon={RotateCcw}
          aria-label="Nouvelle conversation"
          title="Nouvelle conversation"
          onClick={reset}
          disabled={isLoading || messages.length === 0}
        />
        <Button variant="ghost" size="sm" iconOnly icon={Minus} aria-label="Réduire l’assistant" title="Réduire" onClick={close} className="max-sm:hidden" />
        <Button variant="secondary" size="sm" icon={X} onClick={close} className="sm:hidden">Fermer</Button>
      </header>

      <ChatWindow
        messages={messages}
        loading={isLoading}
        error={error}
        onRetry={retry}
        emptyState={<Welcome suggestions={suggestions} onPick={(text) => sendMessage(text)} />}
      />
      {messages.length > 0 && !isLoading && !error && (
        <SuggestionChips suggestions={followUps} onPick={(text) => sendMessage(text)} />
      )}
      {/* Question au micro : envoyée telle quelle, et la réponse est lue à voix haute. */}
      <ChatInput
        inputRef={inputRef}
        onSend={(text) => sendMessage(text)}
        onVoice={(text) => sendMessage(text, { spoken: true })}
        disabled={isLoading}
      />
    </section>
  )
}
