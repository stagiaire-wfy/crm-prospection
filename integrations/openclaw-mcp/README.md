# CRM multi-marques MCP pour OpenClaw

Ce serveur MCP local traduit les demandes d'OpenClaw en appels structurés vers
l'API métier du CRM. Il n'accède jamais directement à PostgreSQL et ne doit jamais
recevoir la clé Supabase `service_role`. Chaque clé est verrouillée côté serveur sur une marque.

## Installation

```bash
cd integrations/openclaw-mcp
npm install
npm run build
```

Générez ensuite une clé dans **CRM > Administration > Intégrations**, puis configurez
OpenClaw :

```bash
openclaw mcp add webfityou-crm \
  --command node \
  --arg /CHEMIN/ABSOLU/crm-prospection/integrations/openclaw-mcp/dist/index.js \
  --env CRM_API_URL=https://PROJECT.supabase.co/functions/v1/crm-api \
  --env CRM_API_KEY=crm_VOTRE_CLE_WEBFITYOU \
  --env CRM_BRAND_NAME=WebFitYou

openclaw mcp doctor webfityou-crm --probe
openclaw mcp tools webfityou-crm
```

Recommencez après avoir basculé le CRM sur Epiderme AI et généré une seconde clé :

```bash
openclaw mcp add epiderme-ai-crm \
  --command node \
  --arg /CHEMIN/ABSOLU/crm-prospection/integrations/openclaw-mcp/dist/index.js \
  --env CRM_API_URL=https://PROJECT.supabase.co/functions/v1/crm-api \
  --env CRM_API_KEY=crm_VOTRE_CLE_EPIDERME \
  --env "CRM_BRAND_NAME=Epiderme AI"
```

Les deux clés sont distinctes : une erreur de sélection par OpenClaw ne peut donc pas contaminer l'autre espace.

## Accès complet aux données

Les outils `crm_list_tables`, `crm_describe_table`, `crm_list_records`, `crm_get_record`,
`crm_create_record`, `crm_update_record` et `crm_delete_record` donnent accès en lecture,
écriture et suppression aux données métier de la marque liée à la clé (permissions
`data:read`, `data:write`, `data:delete`), y compris les accès clients (`client_credentials`).

Restent exclus : clés API, journaux, profils et droits, marques, expéditeurs email et
`app_settings`. Les fichiers du stockage ne sont pas transférés (seules les fiches le sont).

Les clés créées avant cette version n'ont pas ces permissions : il faut en générer de nouvelles.

## Sheets, SEO, publicité et actualisations (version 1.4)

| Outil | Rôle | Permission |
|---|---|---|
| `crm_list_sheets` | Fichiers Google Sheets et leur client | `data:read` |
| `crm_list_seo_snapshots`, `crm_get_seo_report` | Historique SEO et IA générative de Google | `data:read` |
| `crm_get_ads_stats` | ChatGPT Ads et Google Ads par jour, heure, campagne, annonce… | `data:read` |
| `crm_sync_inbound`, `crm_sync_seo`, `crm_sync_ads` | Actualiser les données, sans envoi ni dépense | `sync:run` |

La boîte mail n'est pas accessible aux agents. Après une mise à jour : `npm run build`, puis redémarrer l'agent.

## Règle Epiderme / Epiderm

Dans l'espace CRM Epiderme AI, chaque contact doit avoir l'un de ces deux pays :

- `France` utilise **Epiderme AI** (avec le `e` final) et `contact@epiderme-ai.com`.
- `Israël` utilise **Epiderm AI** (sans le `e` final) et `contact@epiderm-ai.com`.

OpenClaw ne choisit jamais l'expéditeur lui-même. Il renseigne correctement le pays ;
le serveur sélectionne ensuite automatiquement la bonne identité et la bonne clé Resend.
Un pays absent ou invalide bloque l'envoi automatique au lieu de risquer un mélange.

Les outils `crm_create_contact`, `crm_update_contact` et `crm_record_followup`
acceptent les champs `instagram`, `facebook`, `linkedin` et `twitter` (X).

La clé n'est affichée qu'une seule fois. Conservez-la dans le gestionnaire de secrets
d'OpenClaw, jamais dans Git ou dans un fichier partagé.
