import axios from 'axios'

const client = axios.create({
  baseURL: '/api',
  timeout: 30000,
})

export const api = {
  async live() {
    const response = await client.get('/energy/live')
    return response.data
  },
}
