export default function SuggestionChips({ suggestions, onPick, disabled }) {
  if (!suggestions?.length) return null
  return (
    <div className="flex flex-wrap gap-2 px-3 pt-3" aria-label="Suggestions de questions">
      {suggestions.map((suggestion) => (
        <button
          key={suggestion}
          type="button"
          disabled={disabled}
          onClick={() => onPick(suggestion)}
          className="rounded-full border border-line-strong bg-surface px-3 py-1.5 text-left text-xs font-medium text-ink-2 transition-colors duration-150 hover:border-ink-3 hover:text-ink disabled:opacity-50"
        >
          {suggestion}
        </button>
      ))}
    </div>
  )
}
