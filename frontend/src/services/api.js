import axios from 'axios'

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL
  || (import.meta.env.PROD
    ? 'https://smart-watt-api-theta.vercel.app/api'
    : '/api')

const client = axios.create({
  baseURL: apiBaseUrl,
  timeout: 30000,
})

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
  setScenario: (scenario) =>
    client.post('/simulation/scenario', { scenario }).then((response) => response.data),
}
