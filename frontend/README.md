# SmartWatt — frontend

Interface React servie par Vite, stylée avec Tailwind CSS 4. Axios appelle le backend via le proxy Vite (`/api` vers `http://127.0.0.1:8000`).

## Démarrage

```powershell
npm install
npm run dev
```

Le serveur frontend écoute sur le port 5173. La page de test lit `GET /api/energy/live` et actualise les données toutes les deux secondes.
