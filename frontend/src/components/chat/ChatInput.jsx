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
    <form onSubmit={submit} className="flex items-end gap-2 border-t border-blue-100 p-3">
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
        className="max-h-32 min-h-10 flex-1 resize-none rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-50"
      />
      <button
        type="submit"
        disabled={disabled || !value.trim()}
        className="h-10 shrink-0 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
      >
        Envoyer
      </button>
    </form>
  )
}
