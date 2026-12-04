# SmartWatt — frontend

Interface React servie par Vite, stylée avec Tailwind CSS 4. Axios appelle le backend via le proxy Vite (`/api` vers `http://127.0.0.1:8000`).

## Déploiement Vercel

Dans les variables d'environnement du projet frontend, définir `VITE_API_BASE_URL` avec l'URL de l'API, suffixe `/api` inclus :

```text
VITE_API_BASE_URL=https://smart-watt-api-theta.vercel.app/api
```

Dans le projet Vercel du backend, définir `CORS_ORIGINS` avec l'origine du frontend (sans chemin ni slash final), par exemple :

```text
CORS_ORIGINS=https://smartwatt-nu.vercel.app
```

Redéployer les deux projets après avoir modifié leurs variables. Sans `VITE_API_BASE_URL`, le frontend conserve le proxy local `/api`.

## Démarrage

```powershell
npm install
npm run dev
```

Le serveur frontend écoute sur le port 5173. La page de test lit `GET /api/energy/live` et actualise les données toutes les deux secondes.
