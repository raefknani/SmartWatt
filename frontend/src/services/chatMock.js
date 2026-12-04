// Réponses fictives conformes au contrat POST /api/chat (docs/api-contract.md).
// Utilisées uniquement si VITE_CHAT_MOCK=true, pour développer l'interface
// sans backend. Les chiffres ci-dessous sont FAUX et le disent.

export const MOCK_SUGGESTIONS = [
  "Qu'est-ce qui se passe maintenant ?",
  "Quel appareil consomme le plus aujourd'hui ?",
  'Est-ce le bon moment pour lancer le lave-linge ?',
  'Comment réduire ma facture ?',
]

const SIM_TIME = '2026-12-04T03:05:00'

export async function mockChatResponse(message) {
  await new Promise((resolve) => setTimeout(resolve, 600))
  if (/plus/i.test(message)) {
    return {
      answer: "[MOCK] Aujourd'hui, l'appareil qui consomme le plus est « Chauffe-eau » : 2,10 kWh (38 % du total).\n(Données simulées au 04/12 à 03:05)",
      intent: 'top_appareil',
      confidence: 0.86,
      entities: { period: 'today', device_id: null, device_name: null, room: null },
      data: {
        period: { key: 'today', label: "aujourd'hui", days: 1 },
        has_data: true,
        total_kwh: 5.5,
        ranking: [
          { device_id: 5, name: 'Chauffe-eau', energy_kwh: 2.1, share_pct: 38.0 },
          { device_id: 11, name: 'Borne de recharge VE', energy_kwh: 1.4, share_pct: 25.5 },
          { device_id: 1, name: 'Réfrigérateur', energy_kwh: 0.6, share_pct: 10.9 },
        ],
      },
      suggestions: ['Combien consomme « Chauffe-eau » maintenant ?', 'Comment réduire ma facture ?'],
      sources: { tools: ['get_device_ranking'], sim_time: SIM_TIME },
    }
  }
  return {
    answer: "[MOCK] Je n'ai pas compris votre question, et je préfère ne rien inventer.",
    intent: 'inconnu',
    confidence: 0,
    entities: { period: null, device_id: null, device_name: null, room: null },
    data: {},
    suggestions: MOCK_SUGGESTIONS.slice(0, 3),
    sources: { tools: [], sim_time: SIM_TIME },
  }
}
