import { dateTime, kwh, pct } from '../../utils/format'

// La ligne « (Données simulées au …) » est retirée de la bulle : la même
// information est affichée plus discrètement sous la bulle, depuis sources.sim_time.
const SOURCE_LINE = /\n?\(Données simulées au [^)]*\)\s*$/

function RankingTable({ ranking }) {
  return (
    <table className="mt-2 w-full text-left text-xs">
      <thead className="text-slate-500">
        <tr>
          <th className="py-1 pr-2 font-medium">Appareil</th>
          <th className="py-1 pr-2 text-right font-medium">Énergie</th>
          <th className="py-1 text-right font-medium">Part</th>
        </tr>
      </thead>
      <tbody>
        {ranking.map((row) => (
          <tr key={row.device_id} className="border-t border-blue-100">
            <td className="py-1 pr-2">{row.name}</td>
            <td className="py-1 pr-2 text-right tabular-nums">{kwh(row.energy_kwh)}</td>
            <td className="py-1 text-right tabular-nums">{pct(row.share_pct)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export default function ChatMessage({ message }) {
  const isUser = message.role === 'user'
  const response = message.response
  const text = isUser ? message.content : message.content.replace(SOURCE_LINE, '')
  const ranking = response?.data?.ranking
  const hasSource = response?.sources?.tools?.length > 0

  return (
    <div className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
      <div className={`max-w-[85%] sm:max-w-[75%] ${isUser ? 'items-end' : 'items-start'} flex flex-col`}>
        <div
          className={`whitespace-pre-line rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
            isUser
              ? 'rounded-br-sm bg-blue-600 text-white'
              : 'rounded-bl-sm border border-blue-100 bg-white text-slate-800 shadow-sm'
          }`}
        >
          {text}
          {ranking?.length > 0 && <RankingTable ranking={ranking} />}
        </div>
        {hasSource && (
          <span className="mt-1 px-1 text-[11px] text-slate-400">
            Données simulées · {dateTime(response.sources.sim_time)}
          </span>
        )}
      </div>
    </div>
  )
}
