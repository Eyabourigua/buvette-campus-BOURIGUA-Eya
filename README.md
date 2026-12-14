# BuvetteCampus

Application de la cafétéria du campus, utilisée pour l'examen du module Qualité logicielle et tests automatisés. La spécification est dans `SPECIFICATION.md`.

## Démarrer

```bash
docker compose up -d db     # la base PostgreSQL
npm install
npm start                   # http://localhost:3000
```

## Commandes

| Commande | Rôle |
| --- | --- |
| `npm test` | tests unitaires et d'intégration (Jest) |
| `npm run test:coverage` | idem, avec la couverture |
| `npm run lint` | analyse statique (ESLint) |
| `npm run e2e` | tests de bout en bout dans le navigateur (Playwright) |

## Dossiers

- `src/domain` : calcul du total et texte du reçu
- `src/cafeteria` : le service (règles de gestion) et l'accès à la base
- `public` : la page web
- `tests/unit`, `tests/integration`, `tests/e2e` : vos tests

À chaque démarrage, l'application recrée la base avec le menu de départ : les données ne sont pas conservées d'un `npm start` à l'autre.
