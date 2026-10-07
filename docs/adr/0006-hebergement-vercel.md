# 0006 — Hébergement sur Vercel

**Statut** : Acceptée

## Contexte

L'ancienne version était hébergée sur Netlify. La nouvelle app est un projet Next.js, et le kit
du projet branche déjà la CI sur un Deployment Check Vercel. Il faut une adresse stable en HTTPS,
condition d'installation d'une PWA.

## Décision

Héberger sur **Vercel**, sans fichier de configuration Netlify. Le projet est importé depuis le
dépôt GitHub : chaque PR a un déploiement Preview, et `main` est déployé en production. La CI
rapporte son statut à Vercel comme Deployment Check nommé `Vercel - workout-manager: ci`, qui bloque
la promotion en production tant qu'elle est rouge.

Le domaine de production est le sous-domaine **`workout.brunoschvartz.dev`**, relié à Vercel par un
enregistrement DNS (CNAME). Il est configuré et répond en HTTPS.

## Conséquences

Le déploiement suit le dépôt sans étape manuelle, et la production ne reçoit que du code dont la CI
est verte. Le nom du check est partagé avec un réglage Vercel qui vit hors du dépôt : le renommer
dans la CI sans le mettre à jour dans Vercel casse la protection. Le DNS dépend du registrar de
`brunoschvartz.dev`. Rester sur Vercel lie le projet à ses limites de plan, mais Next.js ne
l'impose pas : un autre hébergeur de Node ou de statique resterait possible.
