import { useCallback, useEffect, useRef, useState } from 'react'
import { synthesizeSpeech } from '../services/api'

const SOURCE_LINE = /\n?\(Données simulées au [^)]*\)\s*$/

/** Texte lu à voix haute : sans la mention de source ni les puces. */
export function speakableText(answer) {
  return answer
    .replace(SOURCE_LINE, '')
    .replace(/^\s*•\s*/gm, '')
    .replace(/\n+/g, '. ')
    .replace(/\.\s*\./g, '.')
    .trim()
}

/**
 * Lecteur unique pour les réponses de l'assistant (une seule voix à la fois).
 * - cache par message : relire une réponse ne refait pas d'appel (ni de coût) ;
 * - `requestRef` : si l'utilisateur arrête ou lance une autre lecture pendant
 *   la synthèse, l'ancienne réponse audio est ignorée à son arrivée.
 */
export function useSpeechPlayer({ onError }) {
  const audioRef = useRef(null)
  const cache = useRef(new Map())
  const requestRef = useRef(0)
  const [speakingId, setSpeakingId] = useState(null)
  const [loadingId, setLoadingId] = useState(null)

  const stop = useCallback(() => {
    requestRef.current += 1
    audioRef.current?.pause()
    setSpeakingId(null)
    setLoadingId(null)
  }, [])

  const speak = useCallback(async (message) => {
    stop()
    const request = requestRef.current
    let url = cache.current.get(message.id)
    if (!url) {
      setLoadingId(message.id)
      try {
        const blob = await synthesizeSpeech(speakableText(message.content))
        url = URL.createObjectURL(blob)
        cache.current.set(message.id, url)
      } catch (error) {
        if (request === requestRef.current) {
          setLoadingId(null)
          const status = error.response?.status
          onError(status === 503 ? 'La voix n’est pas configurée sur le serveur.' : status === 429 ? 'Quota vocal atteint, réessayez plus tard.' : 'Lecture vocale impossible pour le moment.')
        }
        return
      }
    }
    if (request !== requestRef.current) return // annulé pendant la synthèse
    setLoadingId(null)
    const audio = audioRef.current ?? (audioRef.current = new Audio())
    audio.src = url
    audio.onended = () => setSpeakingId(null)
    try {
      await audio.play()
      if (request === requestRef.current) setSpeakingId(message.id)
    } catch {
      onError('Le navigateur a bloqué la lecture : cliquez sur le haut-parleur de la réponse.')
    }
  }, [stop, onError])

  const clearCache = useCallback(() => {
    stop()
    cache.current.forEach((url) => URL.revokeObjectURL(url))
    cache.current.clear()
  }, [stop])

  useEffect(() => () => {
    audioRef.current?.pause()
    cache.current.forEach((url) => URL.revokeObjectURL(url))
  }, [])

  return { speak, stop, clearCache, speakingId, loadingId }
}
