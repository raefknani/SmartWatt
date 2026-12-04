import axios from 'axios'
import { mockChatResponse, MOCK_SUGGESTIONS } from './chatMock'

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL
  || (import.meta.env.PROD
    ? 'https://smart-watt-api-theta.vercel.app/api'
    : '/api')

const client = axios.create({
  baseURL: apiBaseUrl,
  timeout: 30000,
})

// VITE_CHAT_MOCK=true : réponses simulées conformes au contrat (sans backend).
const useChatMock = import.meta.env.VITE_CHAT_MOCK === 'true'
export const CHAT_HISTORY_LIMIT = 6

/**
 * Envoie une question au chatbot (POST /api/chat).
 * Le serveur est sans état : on renvoie les 6 derniers messages pour qu'il
 * puisse comprendre les relances (« et hier ? », « et lui ? »).
 */
export async function sendChatMessage(message, history = []) {
  const recent = history.slice(-CHAT_HISTORY_LIMIT).map(({ role, content }) => ({ role, content }))
  if (useChatMock) return mockChatResponse(message)
  const response = await client.post('/chat', { message, history: recent })
  return response.data
}

export async function fetchChatSuggestions() {
  if (useChatMock) return { suggestions: MOCK_SUGGESTIONS }
  const response = await client.get('/chat/suggestions')
  return response.data
}

/* ---- Voix (ElevenLabs via le backend : la clé ne vient jamais dans le navigateur) ---- */
export async function fetchVoiceStatus() {
  const response = await client.get('/voice/status')
  return response.data
}

/** Texte -> MP3 (Blob). */
export async function synthesizeSpeech(text) {
  const response = await client.post('/voice/tts', { text }, { responseType: 'blob' })
  return response.data
}

/** Enregistrement micro (Blob) -> { text }. */
export async function transcribeSpeech(blob) {
  const extension = blob.type.includes('mp4') ? 'm4a' : blob.type.includes('ogg') ? 'ogg' : 'webm'
  const form = new FormData()
  form.append('audio', blob, `question.${extension}`)
  const response = await client.post('/voice/stt', form)
  return response.data
}

export const api = {
  async live() {
    const response = await client.get('/energy/live')
    return response.data
  },
  async stream() {
    return `${client.defaults.baseURL}/stream`
  },
  rooms: () => client.get('/rooms').then((response) => response.data),
  devices: (params) => client.get('/devices', { params }).then((response) => response.data),
  createRoom: (name) => client.post('/rooms', { name }).then((response) => response.data),
  createDevice: (data) => client.post('/devices', data).then((response) => response.data),
  updateDevice: (id, data) => client.put(`/devices/${id}`, data).then((response) => response.data),
  deleteDevice: (id) => client.delete(`/devices/${id}`).then((response) => response.data),
  toggleDevice: (id) => client.post(`/devices/${id}/toggle`).then((response) => response.data),
  injectAnomaly: (id, minutes = 120) =>
    client.post(`/devices/${id}/inject-anomaly`, null, { params: { minutes } }).then((response) => response.data),
  deviceHistory: (id, period = 'day') =>
    client.get(`/devices/${id}/history`, { params: { period } }).then((response) => response.data),
  energyHistory: (period = 'day') =>
    client.get('/energy/history', { params: { period } }).then((response) => response.data),
  energySummary: (period = 'today') =>
    client.get('/energy/summary', { params: { period } }).then((response) => response.data),
  thresholds: () => client.get('/thresholds').then((response) => response.data),
  updateThresholds: (house_max_power_w) =>
    client.put('/thresholds', { house_max_power_w }).then((response) => response.data),
  alerts: (activeOnly = false, limit = 50) =>
    client.get('/alerts', { params: { active_only: activeOnly, limit } }).then((response) => response.data),
  acknowledgeAlert: (id) =>
    client.post(`/alerts/${id}/ack`).then((response) => response.data),
  acknowledgeAllAlerts: () =>
    client.post('/alerts/ack-all').then((response) => response.data),
  simulateOverload: () =>
    client.post('/alerts/simulate-overload').then((response) => response.data),
  simulationState: () =>
    client.get('/simulation/state').then((response) => response.data),
  settings: () => client.get('/settings').then((response) => response.data),
  updateSettings: (data) => client.put('/settings', data).then((response) => response.data),
  sendChatMessage,
  chatSuggestions: fetchChatSuggestions,
  setScenario: (scenario) =>
    client.post('/simulation/scenario', { scenario }).then((response) => response.data),
}
