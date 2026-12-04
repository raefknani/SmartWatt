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
          className="rounded-full border border-blue-200 bg-blue-50 px-3 py-1.5 text-left text-xs text-blue-700 hover:bg-blue-100 disabled:opacity-50"
        >
          {suggestion}
        </button>
      ))}
    </div>
  )
}
