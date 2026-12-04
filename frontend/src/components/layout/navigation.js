import { Bell, Bot, ChartColumn, LayoutDashboard, Plug, Settings } from 'lucide-react'

// Une entrée = une page. title/subtitle alimentent l'en-tête de page.
export const NAV_ITEMS = [
  { key: 'dashboard', label: 'Tableau de bord', icon: LayoutDashboard, subtitle: 'Flux d’énergie de la maison en temps réel' },
  { key: 'devices', label: 'Appareils', icon: Plug, subtitle: 'Prises connectées, état et consommation par pièce' },
  { key: 'history', label: 'Historique', icon: ChartColumn, subtitle: 'Bilan énergétique, coût et émissions par période' },
  { key: 'alerts', label: 'Alertes', icon: Bell, subtitle: 'Surcharges, seuils d’appareils et batterie faible' },
  { key: 'assistant', label: 'Assistant', icon: Bot, subtitle: 'Questions en langage naturel sur vos données' },
  { key: 'settings', label: 'Paramètres', icon: Settings, subtitle: 'Seuil de puissance, tarifs et scénarios de simulation' },
]
