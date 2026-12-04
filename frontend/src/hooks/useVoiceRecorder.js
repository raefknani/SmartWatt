import { useCallback, useEffect, useRef, useState } from 'react'
import { transcribeSpeech } from '../services/api'

const MIME_TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']
const MAX_CHARS = 500 // limite de POST /api/chat

export const recordingSupported = () =>
  typeof window !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia) && typeof window.MediaRecorder !== 'undefined'

function micError(error) {
  if (error?.name === 'NotAllowedError' || error?.name === 'SecurityError') return 'Accès au micro refusé : autorisez-le dans le navigateur.'
  if (error?.name === 'NotFoundError') return 'Aucun micro détecté.'
  return 'Impossible de démarrer le micro.'
}

/**
 * Question à la voix : enregistre le micro (MediaRecorder), envoie l'audio à
 * POST /api/voice/stt puis renvoie le texte via `onTranscript`.
 * États : idle -> recording -> transcribing -> idle. Arrêt automatique à `maxSeconds`.
 */
export function useVoiceRecorder({ onTranscript, onError, maxSeconds = 30 }) {
  const [state, setState] = useState('idle')
  const [elapsed, setElapsed] = useState(0)
  const recorderRef = useRef(null)
  const cancelledRef = useRef(false)
  const timersRef = useRef([])

  const clearTimers = () => {
    timersRef.current.forEach((id) => { clearTimeout(id); clearInterval(id) })
    timersRef.current = []
  }

  const stop = useCallback(() => {
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop()
  }, [])

  const cancel = useCallback(() => {
    cancelledRef.current = true
    stop()
  }, [stop])

  const start = useCallback(async () => {
    if (state !== 'idle') return
    let stream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
    } catch (error) {
      onError(micError(error))
      return
    }
    const mimeType = MIME_TYPES.find((type) => window.MediaRecorder.isTypeSupported?.(type))
    const recorder = new window.MediaRecorder(stream, mimeType ? { mimeType } : undefined)
    const chunks = []
    cancelledRef.current = false
    recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data) }
    recorder.onstop = async () => {
      clearTimers()
      stream.getTracks().forEach((track) => track.stop()) // éteint le voyant du micro
      recorderRef.current = null
      const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' })
      if (cancelledRef.current) { setState('idle'); return }
      if (blob.size < 1200) { setState('idle'); onError('Enregistrement trop court : maintenez la parole au moins une seconde.'); return }
      setState('transcribing')
      try {
        const { text } = await transcribeSpeech(blob)
        if (text?.trim()) onTranscript(text.trim().slice(0, MAX_CHARS))
        else onError('Je n’ai rien entendu. Réessayez plus près du micro.')
      } catch (error) {
        const status = error.response?.status
        onError(status === 503 ? 'La voix n’est pas configurée sur le serveur.' : status === 413 ? 'Enregistrement trop long.' : 'Transcription impossible pour le moment.')
      } finally {
        setState('idle')
      }
    }
    recorderRef.current = recorder
    recorder.start()
    setElapsed(0)
    setState('recording')
    timersRef.current.push(setInterval(() => setElapsed((value) => value + 1), 1000))
    timersRef.current.push(setTimeout(() => recorder.state === 'recording' && recorder.stop(), maxSeconds * 1000))
  }, [state, onError, onTranscript, maxSeconds])

  // Démontage : on coupe le micro sans transcrire.
  useEffect(() => () => {
    cancelledRef.current = true
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop()
    clearTimers()
  }, [])

  return { state, elapsed, start, stop, cancel }
}
