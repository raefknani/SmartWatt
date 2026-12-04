import { useState } from 'react'

const MAX_LENGTH = 500 // même limite que le backend (sinon 422)

export default function ChatInput({ onSend, disabled }) {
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
        rows={1}
        maxLength={MAX_LENGTH}
        value={value}
        disabled={disabled}
        placeholder="Posez une question sur votre énergie…"
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          // Entrée envoie, Maj+Entrée ajoute une ligne.
          if (event.key === 'Enter' && !event.shiftKey) submit(event)
        }}
        className="max-h-32 min-h-10 flex-1 resize-none rounded-control border border-line-strong bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-3 disabled:bg-subtle"
      />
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
