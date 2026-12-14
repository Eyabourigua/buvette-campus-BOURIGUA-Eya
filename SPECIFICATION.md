# BuvetteCampus : spécification

BuvetteCampus est l'application de la cafétéria du campus. Les étudiants rechargent leur carte, puis commandent des plats et des boissons qui sont payés avec le solde de la carte. Ce document est la référence : une application est correcte quand elle fait ce qui est écrit ici. Quand le code et ce document se contredisent, c'est le code qui a tort.

## Le menu

Tous les prix sont des multiples de 0,50 TND.

| id | Nom | Type | Prix | Stock de départ |
| --- | --- | --- | --- | --- |
| 1 | Sandwich thon | plat | 4,00 TND | 20 |
| 2 | Pizza | plat | 6,50 TND | 10 |
| 3 | Salade | plat | 5,00 TND | 8 |
| 4 | Café | boisson | 1,50 TND | 50 |

## Les cartes

Une carte appartient à un étudiant, identifié par son e-mail. Elle a un solde en TND. Une carte est créée au premier rechargement, avec un solde de 0. Elle garde en plus une information : le code promo a-t-il déjà été utilisé ou non.

## Règles de gestion

**RG-01 E-mail.** L'e-mail contient un `@`. Il est mis en minuscules : `Sara@Test.tn` et `sara@test.tn` désignent la même carte. Consulter une carte qui n'existe pas est refusé (404).

**RG-02 Recharge.** Le montant est un nombre entier de TND, de 5 à 20 inclus. Le solde ne peut jamais dépasser 50 TND : une recharge qui le dépasserait est refusée (409). Exactement 50 est accepté. Le montant est ajouté au solde.

**RG-03 Commande.** Une commande contient 1 à 5 articles au total, en additionnant les quantités. Chaque quantité est un entier d'au moins 1. Un plat n'apparaît qu'une seule fois dans la commande. La carte de l'étudiant doit exister (404 sinon).

**RG-04 Stock.** La quantité demandée d'un plat ne peut pas dépasser son stock (409). Exactement le stock est accepté. Un plat inconnu est refusé (404).

**RG-05 Formule café.** Si la commande contient au moins un plat (sandwich, pizza ou salade) et au moins un café, le premier café est offert. Les autres cafés sont payés.

**RG-06 Code promo.** Le code `ETU10` donne 10 % de réduction sur le total. La réduction s'applique après la formule café. Le code ne peut être utilisé qu'une seule fois par carte, même si la commande est ensuite annulée. Un code inconnu ou déjà utilisé refuse la commande (400).

**RG-07 Paiement.** Le total à payer est débité du solde de la carte. Si le solde est insuffisant, la commande est refusée (409) et rien n'est débité. Un solde exactement égal au total est accepté.

**RG-08 Reçu.** Après l'enregistrement de la commande, un e-mail est envoyé avec le sujet `Commande <id> confirmée`. Son texte contient le total payé avec 2 décimales (par exemple `Total payé : 5.85 TND`) et le solde restant. Si le solde restant est strictement inférieur à 5 TND, le texte contient aussi la mention « Solde faible ». Si l'envoi échoue, la commande reste valide et la réponse indique `emailSent: false`.

**RG-09 Statut.** Une commande est créée avec le statut `preparing` (en préparation). Le personnel peut la passer à `served` (servie). Une commande servie ou annulée ne peut plus changer de statut (409).

**RG-10 Annulation.** Une commande `preparing` peut être annulée : le montant payé est rendu sur la carte et le stock des plats est remis. Une commande servie ou déjà annulée ne peut pas être annulée (409). Une commande inconnue est refusée (404).

**RG-11 Historique.** L'historique d'une carte liste les commandes de cette carte seulement, de la plus récente à la plus ancienne.

## L'API

Un refus renvoie `{ "error": "message" }`. Les montants sont en TND, avec au plus 2 décimales.

| Appel | Réponse en cas de succès | Refus possibles |
| --- | --- | --- |
| `GET /menu` | 200, la liste `{ id, name, type, price, stock }` | |
| `GET /cards/:email` | 200, `{ email, balance }` | 400 (e-mail), 404 carte inconnue |
| `POST /cards/:email/topups` avec `{ amount }` | 200, `{ email, balance }` | 400 (e-mail, montant), 409 plafond du solde |
| `POST /orders` avec `{ email, items: [{ dishId, quantity }], promoCode }` | 201, `{ id, email, total, status, emailSent }` | 400, 404, 409 |
| `PATCH /orders/:id/serve` | 200, `{ id, status: "served" }` | 404, 409 |
| `DELETE /orders/:id` | 200, `{ id, status: "cancelled", refund }` | 404, 409 |
| `GET /cards/:email/orders` | 200, la liste `{ id, total, status }`, la plus récente d'abord | 400, 404 carte inconnue |

`promoCode` est facultatif.

Quand plusieurs règles sont violées par une commande, l'ordre des contrôles est : e-mail, carte, commande vide, quantités, nombre d'articles, plat en double, plat inconnu, stock, code promo, solde.

## La page web

La page d'accueil (`/`) permet de saisir son e-mail et de voir son solde, de recharger sa carte, de choisir des quantités dans le menu, de saisir un code promo et de commander. Le message sous les formulaires annonce la confirmation de la commande (avec son total) ou l'erreur renvoyée par l'API. Après une recharge ou une commande, le solde affiché est à jour sans recharger la page.
