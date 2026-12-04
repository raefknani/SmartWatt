import { Loader2, Mic, Square, Volume2 } from 'lucide-react'
import { useEffect } from 'react'
import { useChat } from '../../hooks/useChat'
import { recordingSupported, useVoiceRecorder } from '../../hooks/useVoiceRecorder'
import { cx, useToast } from '../ui'

const ROUND = 'inline-flex h-10 min-w-10 shrink-0 items-center justify-center rounded-control transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50'

/** Micro du champ de saisie : un clic pour parler, un clic pour envoyer. */
export function MicButton({ onTranscript, disabled }) {
  const { voiceEnabled, isOpen } = useChat()
  const notify = useToast()
  const recorder = useVoiceRecorder({ onTranscript, onError: (text) => notify(text, 'error') })
  const { state, elapsed, start, stop, cancel } = recorder

  // Panneau fermé (Échap, réduire) pendant l'enregistrement : on annule.
  useEffect(() => { if (!isOpen) cancel() }, [isOpen, cancel])

  if (!voiceEnabled || !recordingSupported()) return null
  const recording = state === 'recording'
  const busy = state === 'transcribing'
  const label = recording ? 'Arrêter et envoyer la question' : busy ? 'Transcription en cours' : 'Poser la question à voix haute'

  return (
    <>
      <button
        type="button"
        onClick={recording ? stop : start}
        disabled={busy || (disabled && !recording)}
        aria-label={label}
        title={label}
        aria-pressed={recording}
        className={cx(ROUND, recording ? 'w-auto gap-1.5 bg-danger px-3 text-white hover:bg-danger-strong' : 'border border-line-strong bg-surface text-ink-2 hover:bg-subtle hover:text-ink')}
      >
        {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
        {recording && <Square className="size-3.5 fill-current" aria-hidden="true" />}
        {recording && <span className="num text-xs font-semibold">0:{String(elapsed).padStart(2, '0')}</span>}
        {state === 'idle' && <Mic className="size-4" aria-hidden="true" />}
      </button>
      <span className="sr-only" aria-live="polite">
        {recording ? 'Enregistrement en cours, parlez.' : busy ? 'Transcription de votre question.' : ''}
      </span>
    </>
  )
}

/** Haut-parleur d'une réponse : lire / arrêter (synthèse via le backend). */
export function SpeakButton({ message }) {
  const { voiceEnabled, speak, stopSpeaking, speakingId, speechLoadingId } = useChat()
  if (!voiceEnabled) return null
  const playing = speakingId === message.id
  const loading = speechLoadingId === message.id
  const label = playing ? 'Arrêter la lecture' : 'Lire la réponse à voix haute'
  return (
    <button
      type="button"
      onClick={() => (playing || loading ? stopSpeaking() : speak(message))}
      aria-label={label}
      title={label}
      aria-pressed={playing}
      className={cx(
        'inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[11px] font-semibold transition-colors duration-150',
        playing ? 'bg-brand text-white' : 'text-ink-3 hover:bg-subtle hover:text-ink',
      )}
    >
      {loading ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
        : playing ? <Square className="size-3 fill-current" aria-hidden="true" />
          : <Volume2 className="size-3.5" aria-hidden="true" />}
      {playing ? 'Arrêter' : 'Écouter'}
    </button>
  )
}
