# Contrat API SmartWatt

Toutes les routes sont préfixées par `/api`.
Les champs JSON utilisent `snake_case`. Les unités figurent dans les noms :
`_w`, `_kwh`, `_pct`.

## Santé

- `GET /health` → `{status, sim_time}`

## Pièces

- `GET /rooms` → `[{id,name}]`
- `POST /rooms {name}` → `201`
  - `409` si le nom existe déjà

## Appareils

- `GET /devices?room_id=&category=` → `[Device]`
- `GET /devices/{id}` → `Device`
- `POST /devices DeviceIn` → `201`
  - `plug_id` est généré s'il est absent
  - `409` si la prise est déjà prise
  - `400` si la pièce est inconnue
- `PUT /devices/{id} DeviceIn` → `Device`
- `DELETE /devices/{id}` → `204`
  - supprime aussi les mesures
- `POST /devices/{id}/toggle` → `Device`
- `POST /devices/{id}/inject-anomaly?minutes=120` → résultat de l'injection
- `GET /devices/{id}/history?period=day|week`
  - `{device_id,name,period,points:[{ts,power_w}],daily:[{date,energy_kwh}]}`
  - `day` : points bruts sur 24 h
  - `week` : moyennes horaires
  - `daily` : 7 derniers jours

## Énergie

- `GET /energy/live` → `LiveState`
- `GET /stream` → `text/event-stream`
  - chaque nouveau état : `data: <LiveState JSON>\n\n`
  - en-têtes `Cache-Control: no-cache` et `X-Accel-Buffering: no`
- `GET /energy/history?period=day|week|month`
  - `{period,points:[{ts,pv_w,load_w,battery_w,grid_import_w,grid_export_w,soc_pct}]}`
  - `day` : pas de 5 minutes
  - `week` : moyennes horaires
  - `month` : moyennes journalières
- `GET /energy/summary?period=today|yesterday|week|month`
  - `{period,start,end,...Totals,devices:[{device_id,name,energy_kwh}]}`

## Seuils

- `GET /thresholds` → `{house_max_power_w}`
- `PUT /thresholds {house_max_power_w}` → `{house_max_power_w}`

## Alertes

- `GET /alerts?active_only=&limit=50` → `[Alert]`
- `POST /alerts/{id}/ack` → `Alert`
- `POST /alerts/ack-all` → résultat de l'accusé de réception
- `POST /alerts/simulate-overload` → `{live: LiveState,alert: Alert}`

## Simulation

- `GET /simulation/state`
  - `{sim_time,scenario,weather,tick_seconds,sim_minutes_per_tick,soc_pct}`
- `POST /simulation/scenario {scenario}`
  - renvoie le même état
  - scénarios : `normal`, `sunny`, `cloudy`, `night`, `battery_low`,
    `battery_full`, `surplus`, `high_load`

## Intelligence artificielle

- `POST /ai/train` → `metrics`
- `GET /ai/forecast` → `forecast`
- `GET /ai/anomalies` → `anomalies`
- `GET /ai/optimization` → `optimization`
- `GET /ai/advice` → `advice`

## Chatbot

- `POST /chat {message}` → `{intent,answer,data,suggestions,sim_time}`
- `GET /chat/suggestions` → suggestions disponibles

## Schémas

### DeviceIn

```json
{
  "name": "string",
  "category": "string",
  "room_id": null,
  "plug_id": null,
  "nominal_power_w": 1,
  "profile": "string",
  "is_on": true,
  "shiftable": false,
  "max_power_w": null
}
```

`profile` est limité aux 11 profils utilisés par les jumeaux numériques.

### Device

`DeviceIn + {id, room_name, power_w, energy_today_kwh}`

### Alert

```json
{
  "id": 1,
  "ts": "ISO-8601",
  "type": "house_threshold",
  "severity": "critical",
  "message": "string",
  "device_id": null,
  "value_w": 0,
  "threshold_w": 0,
  "culprits": "string",
  "acknowledged": false
}
```

### Totals

```json
{
  "consumption_kwh": 0,
  "production_kwh": 0,
  "import_kwh": 0,
  "export_kwh": 0,
  "battery_charge_kwh": 0,
  "battery_discharge_kwh": 0,
  "self_consumption_pct": 0,
  "autonomy_pct": 0
}
```

### LiveState

```json
{
  "ts": "ISO-8601",
  "weather": "sunny",
  "scenario": "normal",
  "pv_w": 0,
  "load_w": 0,
  "battery_w": 0,
  "grid_import_w": 0,
  "grid_export_w": 0,
  "soc_pct": 0,
  "cloud_cover": 0,
  "self_consumption_pct": 0,
  "autonomy_pct": 0,
  "house_max_power_w": 6000,
  "overload": false,
  "has_active_alerts": false,
  "devices": [
    {
      "id": 1,
      "name": "string",
      "category": "string",
      "is_on": true,
      "power_w": 0,
      "running": false
    }
  ],
  "today": "Totals"
}
```

### Forecast

```json
{
  "generated_at": "ISO-8601",
  "weather_assumption": "string",
  "model": "RandomForestRegressor",
  "metrics": {
    "load_mae_w": 0,
    "load_baseline_mae_w": 0,
    "pv_mae_w": 0,
    "pv_baseline_mae_w": 0,
    "train_hours": 0,
    "test_hours": 24
  },
  "history": [{"ts": "ISO-8601", "load_w": 0, "pv_w": 0}],
  "points": [{"ts": "ISO-8601", "load_w": 0, "pv_w": 0, "surplus_w": 0}],
  "totals": {"load_kwh": 0, "pv_kwh": 0}
}
```

### Anomalies

```json
{
  "anomalies": [
    {
      "device_id": 1,
      "device_name": "string",
      "ts": "ISO-8601",
      "mean_power_w": 0,
      "usual_power_w": 0,
      "p95_power_w": 0,
      "ratio": 0,
      "score": 0,
      "severity": "string",
      "explanation": "string"
    }
  ],
  "model": "IsolationForest",
  "window_hours": 48
}
```

### Optimization

```json
{
  "generated_at": "ISO-8601",
  "recommendations": [
    {
      "device_id": 1,
      "device_name": "string",
      "cycle_duration_h": 0,
      "cycle_energy_kwh": 0,
      "best_start": "ISO-8601",
      "best_end": "ISO-8601",
      "solar_coverage_pct": 0,
      "coverage_if_now_pct": 0,
      "good_time_now": false,
      "estimated_saving": 0,
      "currency": "€"
    }
  ]
}
```

### Advice

```json
{
  "period_days": 7,
  "totals": "Totals",
  "currency": "€",
  "total_savings_money_month": 0,
  "tips": [
    {
      "id": "string",
      "category": "string",
      "priority": "high",
      "title": "string",
      "detail": "string",
      "savings_kwh_month": 0,
      "savings_money_month": 0
    }
  ]
}
```
