#!/bin/bash
# Teste la clé API Qonto puis l'enregistre dans Supabase uniquement si Qonto l'accepte.
# La clé n'est ni affichée, ni écrite sur le disque, ni gardée dans l'historique.
read -r -p "Identifiant Qonto : " QL
read -r -s -p "Clé secrète (invisible) : " QK; echo
# Retire les espaces et retours à la ligne ramassés au copier-coller.
QL=$(printf '%s' "$QL" | tr -d '[:space:]')
QK=$(printf '%s' "$QK" | tr -d '[:space:]')
echo "Identifiant : ${#QL} caractères · clé : ${#QK} caractères"

code=$(printf 'header = "Authorization: %s:%s"\n' "$QL" "$QK" |
  curl -s -o /dev/null -w '%{http_code}' -K - https://thirdparty.qonto.com/v2/organization)

if [ "$code" != "200" ]; then
  echo "Refusé par Qonto (erreur $code). Rien n'a été enregistré."
  exit 1
fi
echo "Clé acceptée par Qonto, enregistrement…"
supabase secrets set QONTO_LOGIN="$QL" QONTO_SECRET_KEY="$QK" --project-ref yibkdhmamtatyzsrqhia
