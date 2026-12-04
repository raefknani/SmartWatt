// Questions de départ adaptées à la page affichée. Chacune a été vérifiée
// contre le moteur d'intentions du backend (aucune ne tombe sur « inconnu »).
export const PAGE_SUGGESTIONS = {
  dashboard: ['Qu’est-ce qui se passe maintenant ?', 'Quel est l’état de ma batterie ?'],
  devices: ['Quel appareil consomme le plus aujourd’hui ?', 'Quels appareils consomment anormalement ?'],
  history: ['Combien ai-je consommé cette semaine ?', 'Combien mes panneaux ont-ils produit ?'],
  alerts: ['Pourquoi ai-je une alerte ?', 'Quels appareils ont causé la surcharge ?'],
  settings: ['Comment réduire ma facture ?', 'Est-ce le bon moment pour lancer la machine à laver ?'],
}

// Toujours proposée en plus : point d'entrée général.
const GENERAL = 'Que sais-tu faire ?'

export const suggestionsFor = (page) => [...(PAGE_SUGGESTIONS[page] || PAGE_SUGGESTIONS.dashboard), GENERAL]
