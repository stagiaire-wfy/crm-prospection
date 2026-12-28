# Gestion financière et suivi client

## Organisation

L’espace Clients regroupe les fiches, les sites, le SEO, le GEO, le calendrier éditorial, les campagnes, les emails récurrents et les rapports mensuels. La fiche client conserve les coordonnées et le suivi de prestation. Les documents financiers se trouvent dans Gestion.

Gestion commence par Finances & TVA. Les factures, devis, contrats, abonnements et dépenses portent une entité juridique. Les listes proposent WebFitYou, Digital IA et une vue consolidée. Les nouveaux devis, contrats, abonnements et dépenses proposent Digital IA par défaut, conformément à l’évolution de la facturation souhaitée. L’historique est rattaché à WebFitYou et peut être vérifié avant utilisation.

Les entités juridiques restent distinctes des espaces de marque. Un client peut être facturé par les deux entreprises. Les identifiants externes et numéros de documents sont isolés par entreprise.

## Qonto

Le site Netlify est `crm-prospection-wfy`. Le projet Supabase est `CRM-Prospection`, référence `yibkdhmamtatyzsrqhia`.

Dans Supabase, ouvrir le projet, puis **Edge Functions → Secrets**.

| Entreprise | Identifiant | Clé secrète |
| --- | --- | --- |
| WebFitYou, configuration existante | `QONTO_LOGIN` | `QONTO_SECRET_KEY` |
| Digital IA, à renseigner | `QONTO_DIGITAL_IA_LOGIN` | `QONTO_DIGITAL_IA_SECRET_KEY` |

Ces quatre valeurs appartiennent à Supabase. Ne pas les mettre dans une variable `VITE_`, le dépôt Git ou le code du navigateur. Les variables publiques Supabase déjà configurées sur Netlify restent utilisées par le front.

L’import Qonto est en lecture seule côté banque. Chaque synchronisation porte sur une entreprise et importe les clients, factures, devis accessibles, avoirs accessibles et opérations finalisées. L’import en base est transactionnel. Une erreur empêche la validation de cet import. Les classements locaux sont conservés lors des imports suivants.

Les virements internes sont exclus des flux consolidés lorsqu’ils sont classés comme tels. Classer les deux côtés du transfert. Les dépenses prévisionnelles et les paiements bancaires sont présentés séparément pour éviter un double comptage.

## Franchise TVA de WebFitYou

Les crédits bancaires ne sont pas automatiquement considérés comme du chiffre d’affaires. Chaque entrée peut recevoir un montant de CA HT retenu, y compris zéro pour les mouvements hors CA. Une valeur vide reste à qualifier. Les opérations Digital IA sont exclues de ce suivi.

Les paramètres sont enregistrés par année. Renseigner les seuils de base et majoré applicables, le CA de l’année précédente, ainsi que tout ajustement justifié pour les encaissements historiques hors import. Aucun montant de seuil n’est prérempli. Le suivi indique la marge disponible, les dépassements et les entrées restant à qualifier. Il reste indicatif et ne détermine pas automatiquement la date légale d’assujettissement. Il faut vérifier les règles applicables à l’activité, l’année de création, la période et le CA antérieur avant de s’appuyer sur ces alertes.

## Rapports

Dans Clients → Rapports mensuels, sélectionner un client et un mois, puis **Générer le PDF**. Le document est archivé dans le bucket privé `documents` et dans `client_reports`, puis téléchargé. Plusieurs versions peuvent être conservées pour un même mois.

Le PDF utilise le logo WebFitYou embarqué, une palette bleu indigo et des polices intégrées. Il rassemble les données enregistrées dans le CRM pour la période choisie.

- Dernier relevé de performance de chaque site dans le mois.
- Dernier relevé SEO du mois, comparé au dernier relevé du mois précédent provenant de la même source.
- Relevés GEO manuels du mois et leurs requêtes.
- Contenus dont la date de publication prévue est dans le mois.
- Priorités calculées à partir des mesures disponibles.

L’export ne déclenche pas d’audit externe. Il n’invente pas de mesures absentes, n’additionne pas les relevés SEO et n’inclut aucun montant financier, mot de passe ou clé d’accès. Les sites et statuts reflètent l’état du CRM au jour de génération. Le rapport indique les limites de ses données. Les erreurs de lecture bloquent l’export pour éviter de présenter une panne comme une absence de données.

## Emails récurrents

Créer un suivi mensuel, trimestriel ou annuel avec client, objet, texte et prochaine date. Un aperçu permet de valider le destinataire et le contenu avant envoi. L’envoi réussi avance l’échéance. Pause, reprise et modification sont disponibles. Aucun email n’est envoyé automatiquement par un cron.

## Déploiement

1. Appliquer la migration `20261227223817_gestion_entites_rapports.sql`.
2. Déployer la fonction `qonto-sync` mise à jour.
3. Publier le front Netlify.
4. Ajouter les secrets Digital IA lorsque disponibles, puis synchroniser chaque compte séparément.

Respecter cet ordre. Le nouveau front consulte l’état de configuration auprès de la nouvelle fonction Qonto. L’ancienne fonction ne prend pas en charge cette interrogation. Ne pas utiliser le nouveau front avec l’ancienne fonction.

L’ancien import `qonto_import(jsonb, uuid)` reste disponible pour la compatibilité. Les tables existantes conservent leurs données. Le retour à un ancien front nécessite de vérifier ses requêtes de synchronisation après l’ajout du deuxième compte.

## Vérification

`npm run test` vérifie les calculs, les dates de récurrence, la migration dans PostgreSQL embarqué, l’isolation des deux entreprises, l’idempotence, la conservation des classements et l’annulation atomique d’un import erroné.

`npm run test:ui` utilise des données fictives et un serveur local. Il vérifie les filtres financiers, le mobile, la génération, l’archivage et le téléchargement d’un PDF sans mesures, ainsi que l’absence d’envoi lors de la seule création d’un suivi email. Chromium est attendu à `/usr/bin/chromium` dans cet environnement.

`npm run typecheck` et `npm run build` vérifient le front. Le dépôt comporte déjà des erreurs ESLint dans du code historique annoté `@ts-nocheck`.
