import { BatteryMedium, House, Sun, UtilityPole } from 'lucide-react'
import { FLOW, NEUTRAL, STRONG } from '../../styles/colors'
import { formatPercent, formatPower } from '../../utils/format'
import { computeFlows, isActive } from './flows'

// Géométrie (viewBox 400 × 330) : 4 nœuds autour d'un bus central.
const HUB = { x: 200, y: 165 }
const NODE_R = 30
const NODES = {
  solar: { x: 200, y: 44, name: 'Soleil', icon: Sun, color: 'solar' },
  grid: { x: 52, y: 165, name: 'Réseau', icon: UtilityPole, color: 'grid' },
  house: { x: 348, y: 165, name: 'Maison', icon: House, color: 'load' },
  battery: { x: 200, y: 286, name: 'Batterie', icon: BatteryMedium, color: 'battery' },
}
const SOFT = { solar: '#fef6e4', grid: '#f2edfe', load: '#eaf1fe', battery: '#e7f8f1' }

/** Segment entre le bord du nœud et le bus, orienté dans le sens du flux. */
function segment(node, direction) {
  const dx = HUB.x - node.x
  const dy = HUB.y - node.y
  const length = Math.hypot(dx, dy)
  const ux = dx / length
  const uy = dy / length
  const edge = { x: node.x + ux * (NODE_R + 4), y: node.y + uy * (NODE_R + 4) }
  const hub = { x: HUB.x - ux * 10, y: HUB.y - uy * 10 }
  const [from, to] = direction === 'in' ? [edge, hub] : [hub, edge]
  return { d: `M ${from.x} ${from.y} L ${to.x} ${to.y}`, mid: { x: (edge.x + hub.x) / 2, y: (edge.y + hub.y) / 2 }, vertical: Math.abs(dx) < 1 }
}

function Branch({ id, flow, scaleW }) {
  const node = NODES[id]
  const active = isActive(flow.power)
  const ratio = Math.min(1, flow.power / scaleW)
  // Épaisseur proportionnelle à la puissance (avec un minimum lisible).
  const width = active ? 2 + 10 * ratio : 2
  const { d, mid, vertical } = segment(node, flow.direction)
  const color = FLOW[node.color]
  const label = formatPower(flow.power)
  return (
    <g>
      <path d={d} stroke={active ? color : NEUTRAL.idle} strokeOpacity={active ? 0.25 : 1} strokeWidth={width} strokeLinecap="round" fill="none" />
      {active && (
        <path
          d={d}
          stroke={color}
          strokeWidth={Math.max(2, width * 0.55)}
          strokeLinecap="round"
          strokeDasharray="2 10"
          fill="none"
          className="animate-flow"
          style={{ animationDuration: `${(2.2 - 1.5 * ratio).toFixed(2)}s` }}
        />
      )}
      <text
        x={vertical ? mid.x + 12 + width / 2 : mid.x}
        y={vertical ? mid.y + 4 : mid.y - 10 - width / 2}
        textAnchor={vertical ? 'start' : 'middle'}
        className="num"
        fontSize="13"
        fontWeight="700"
        fill={active ? STRONG[node.color] : NEUTRAL.ink3}
        stroke="#fff"
        strokeWidth="4"
        paintOrder="stroke"
      >
        {label}
      </text>
    </g>
  )
}

function Node({ id, caption }) {
  const node = NODES[id]
  const Icon = node.icon
  const below = id === 'grid' || id === 'house'
  return (
    <g>
      <circle cx={node.x} cy={node.y} r={NODE_R} fill={SOFT[node.color]} stroke={FLOW[node.color]} strokeWidth="2" />
      <Icon x={node.x - 12} y={node.y - 12} size={24} color={STRONG[node.color]} strokeWidth={2} aria-hidden="true" />
      <text
        x={below ? node.x : node.x + NODE_R + 10}
        y={below ? node.y + NODE_R + 18 : node.y - 2}
        textAnchor={below ? 'middle' : 'start'}
        fontSize="12"
        fontWeight="700"
        fill={NEUTRAL.ink}
      >
        {node.name}
      </text>
      {caption && (
        <text
          x={below ? node.x : node.x + NODE_R + 10}
          y={below ? node.y + NODE_R + 33 : node.y + 13}
          textAnchor={below ? 'middle' : 'start'}
          fontSize="11"
          fill={NEUTRAL.ink3}
        >
          {caption}
        </text>
      )}
    </g>
  )
}

/**
 * Diagramme de flux énergétique en SVG pur. Les « particules » sont un tiret
 * animé (stroke-dasharray) qui avance dans le sens du flux ; l'animation est
 * coupée par la règle prefers-reduced-motion de index.css.
 */
export function EnergyFlow({ live }) {
  const flows = computeFlows(live)
  const scaleW = Math.max(live.house_max_power_w || 0, 6000)
  const batteryState = !isActive(flows.battery.power) ? 'au repos' : flows.battery.label.toLowerCase()
  const gridState = !isActive(flows.grid.power) ? 'aucun échange' : flows.grid.label.toLowerCase()
  const summary = `Production solaire ${formatPower(live.pv_w)}, consommation ${formatPower(live.load_w)}, `
    + `batterie ${formatPercent(live.soc_pct)} (${batteryState}${isActive(flows.battery.power) ? ` ${formatPower(flows.battery.power)}` : ''}), `
    + `réseau : ${gridState}${isActive(flows.grid.power) ? ` ${formatPower(flows.grid.power)}` : ''}.`

  return (
    <svg viewBox="0 0 400 340" className="mx-auto h-auto w-full max-w-md" role="img" aria-labelledby="flow-title flow-desc">
      <title id="flow-title">Flux d’énergie en temps réel</title>
      <desc id="flow-desc">{summary}</desc>
      {Object.entries(flows).map(([id, flow]) => <Branch key={id} id={id} flow={flow} scaleW={scaleW} />)}
      <circle cx={HUB.x} cy={HUB.y} r="9" fill={NEUTRAL.ink} />
      <circle cx={HUB.x} cy={HUB.y} r="4" fill="#fff" />
      <Node id="solar" caption={isActive(live.pv_w) ? 'Production' : 'Pas de production'} />
      <Node id="grid" caption={isActive(flows.grid.power) ? flows.grid.label : 'Aucun échange'} />
      <Node id="house" caption="Consommation" />
      <Node id="battery" caption={`${formatPercent(live.soc_pct)} · ${batteryState}`} />
    </svg>
  )
}
