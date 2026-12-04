# SmartWatt — frontend

Interface React servie par Vite, stylée avec Tailwind CSS 4. Axios appelle le backend via le proxy Vite (`/api` vers `http://127.0.0.1:8000`).

## Déploiement Vercel

Dans les variables d'environnement du projet frontend, définir `VITE_API_BASE_URL` avec l'URL de l'API, suffixe `/api` inclus :

```text
VITE_API_BASE_URL=https://smart-watt-api-theta.vercel.app/api
```

Le backend autorise `https://smartwatt-nu.vercel.app` par défaut. Pour autoriser d'autres origines (par exemple une URL de preview Vercel), définir `CORS_ORIGINS` dans le projet backend, avec des origines séparées par des virgules (sans chemin ni slash final) :

```text
CORS_ORIGINS=https://votre-preview.vercel.app
```

Redéployer les deux projets après avoir modifié leurs variables. Sans `VITE_API_BASE_URL`, le frontend conserve le proxy local `/api`.

## Démarrage

```powershell
npm install
npm run dev
```

Le serveur frontend écoute sur le port 5173. La page de test lit `GET /api/energy/live` et actualise les données toutes les deux secondes.
