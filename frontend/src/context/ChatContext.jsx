import { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { sendChatMessage } from '../services/api'

// sessionStorage : survit au rafraîchissement, oublié à la fermeture de l'onglet.
const STORAGE_KEY = 'smartwatt.assistant.v1'

function readStorage() {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY)
    const saved = raw ? JSON.parse(raw) : null
    if (!saved || !Array.isArray(saved.messages)) return null
    return saved
  } catch {
    return null // stockage bloqué (navigation privée stricte…) ou JSON corrompu
  }
}

function writeStorage(state) {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Quota dépassé ou stockage bloqué : la conversation reste en mémoire.
  }
}

export function errorMessage(error) {
  if (error.response?.status === 422) return 'Message invalide (vide ou plus de 500 caractères).'
  if (error.response?.status === 503) return 'La simulation n’est pas encore prête. Réessayez dans un instant.'
  if (error.response) return `Erreur du serveur (${error.response.status}).`
  return 'Impossible de joindre l’assistant. Vérifiez votre connexion.'
}

export const ChatContext = createContext(null)

/**
 * État global de l'assistant, au niveau de l'application (et non d'une page) :
 * la conversation survit aux changements de page. Le serveur est sans état :
 * c'est ce contexte qui détient l'historique et en envoie les 6 derniers messages.
 */
export function ChatProvider({ children }) {
  const [saved] = useState(readStorage)
  const [messages, setMessages] = useState(saved?.messages ?? [])
  const [isOpen, setIsOpen] = useState(saved?.isOpen ?? false)
  const [unread, setUnread] = useState(saved?.unread ?? false)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')

  const failedText = useRef(null)
  // Bouton flottant : le panneau lui rend le focus à la fermeture.
  const launcherRef = useRef(null)
  // Identifiants uniques, y compris après restauration depuis sessionStorage.
  const nextId = useRef(Math.max(0, ...(saved?.messages ?? []).map((message) => message.id)) + 1)
  // Lu au retour de la requête : une réponse arrivée panneau fermé = « non lu ».
  const isOpenRef = useRef(isOpen)
  const messagesRef = useRef(messages)
  useEffect(() => { isOpenRef.current = isOpen }, [isOpen])
  useEffect(() => { messagesRef.current = messages }, [messages])

  useEffect(() => { writeStorage({ messages, isOpen, unread }) }, [messages, isOpen, unread])

  const sendMessage = useCallback(async (text, { retry = false } = {}) => {
    // Nouvel essai : la bulle utilisateur existe déjà, on ne la duplique pas.
    const current = messagesRef.current
    const previous = retry ? current.slice(0, -1) : current
    if (!retry) {
      setMessages((list) => [...list, { id: nextId.current++, role: 'user', content: text }])
    }
    setIsLoading(true)
    setError('')
    try {
      const response = await sendChatMessage(text, previous) // envoie les 6 derniers messages
      failedText.current = null
      setMessages((list) => [...list, { id: nextId.current++, role: 'assistant', content: response.answer, response }])
      if (!isOpenRef.current) setUnread(true)
    } catch (requestError) {
      failedText.current = text
      setError(errorMessage(requestError))
    } finally {
      setIsLoading(false)
    }
  }, [])

  const retry = useCallback(() => {
    if (failedText.current) sendMessage(failedText.current, { retry: true })
  }, [sendMessage])

  const reset = useCallback(() => {
    setMessages([])
    setError('')
    failedText.current = null
  }, [])

  const open = useCallback(() => { setIsOpen(true); setUnread(false) }, [])
  const close = useCallback(() => setIsOpen(false), [])
  const toggle = useCallback(() => {
    setIsOpen((value) => !value)
    setUnread(false)
  }, [])

  // Ancien lien vers la page Assistant (#assistant) : on redirige vers le
  // tableau de bord et on ouvre le widget, pour ne pas casser les favoris.
  useEffect(() => {
    const openFromLegacyLink = () => {
      if (window.location.hash !== '#assistant') return
      window.history.replaceState(null, '', '#dashboard')
      open()
    }
    openFromLegacyLink()
    window.addEventListener('hashchange', openFromLegacyLink)
    return () => window.removeEventListener('hashchange', openFromLegacyLink)
  }, [open])

  const value = useMemo(() => ({
    messages, isOpen, isLoading, error, unread, sendMessage, retry, reset, open, close, toggle, launcherRef,
  }), [messages, isOpen, isLoading, error, unread, sendMessage, retry, reset, open, close, toggle])

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>
}
