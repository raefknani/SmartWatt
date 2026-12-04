import { useState } from 'react'
import { MicButton } from '../assistant/VoiceButtons'

const MAX_LENGTH = 500 // même limite que le backend (sinon 422)

/**
 * `disabled` bloque l'envoi mais pas la saisie : le champ garde le focus
 * pendant que l'assistant répond. `inputRef` permet au panneau d'y placer le focus.
 */
export default function ChatInput({ onSend, disabled, inputRef, onVoice }) {
  const [value, setValue] = useState('')

  const submit = (event) => {
    event.preventDefault()
    const text = value.trim()
    if (!text || disabled) return
    onSend(text)
    setValue('')
  }

  return (
    <form onSubmit={submit} className="flex items-end gap-2 border-t border-line p-3">
      <label htmlFor="chat-input" className="sr-only">Votre question</label>
      <textarea
        id="chat-input"
        ref={inputRef}
        rows={1}
        maxLength={MAX_LENGTH}
        value={value}
        placeholder="Posez votre question…"
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          // Entrée envoie, Maj+Entrée ajoute une ligne.
          if (event.key === 'Enter' && !event.shiftKey) submit(event)
        }}
        className="max-h-32 min-h-10 flex-1 resize-none rounded-control border border-line-strong bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-3 "
      />
      {onVoice && <MicButton onTranscript={onVoice} disabled={disabled} />}
      <button
        type="submit"
        disabled={disabled || !value.trim()}
        className="h-10 shrink-0 rounded-control bg-brand px-4 text-sm font-semibold text-white transition-colors duration-150 hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50"
      >
        Envoyer
      </button>
    </form>
  )
}
