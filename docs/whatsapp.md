# Confirmation automatique des numéros par WhatsApp

Le client envoie un message déjà écrit, qui contient le numéro de sa commande.
WhatsApp garantit le numéro de l'expéditeur : si c'est celui du client,
`/api/whatsapp` débloque ses commandes. Recevoir des messages est gratuit chez Meta.
Sans ces réglages, rien ne change : l'admin ou le livreur confirme à la main.

## Réglages

1. Un numéro algérien **qui n'est pas utilisé dans WhatsApp** : aujourd'hui le contact
   de Wassalli, 0671 77 71 34.
   Un numéro déjà sur WhatsApp doit d'abord être supprimé de l'application.
2. Sur [developers.facebook.com](https://developers.facebook.com) : créer une app,
   ajouter WhatsApp, puis ajouter ce numéro (code reçu par SMS ou appel).
3. Dans Vercel, ajouter les variables puis redéployer :
   - `NEXT_PUBLIC_WHATSAPP_CONFIRM_NUMBER` : le numéro, au format `213…`
   - `WHATSAPP_APP_SECRET` : la clé secrète de l'app Meta
   - `WHATSAPP_VERIFY_TOKEN` : un mot de passe au choix
   - `WHATSAPP_ACCESS_TOKEN` : token permanent d'un utilisateur système Meta, avec
     `whatsapp_business_messaging` (voir « Numéro caché »)
   - `SUPABASE_SERVICE_ROLE_KEY` : déjà nécessaire aux notifications
4. Dans l'app Meta, WhatsApp > Configuration : adresse
   `https://wassalli-dz.vercel.app/api/whatsapp`, le même mot de passe, et
   l'abonnement au champ `messages`.
5. Commander sans compte et envoyer le message : la page doit se débloquer seule.
   Remplir `NEXT_PUBLIC_WHATSAPP_CONFIRM_NUMBER` en dernier : dès qu'il est réglé,
   les clients écrivent à ce numéro et plus au contact de Wassalli.

## Messages des clients

Le numéro relié à Meta ne s'ouvre plus dans l'application WhatsApp. Les messages
envoyés au contact de Wassalli (`lib/contact.json`) arrivent sur `/admin/messages` et
les admins reçoivent une notification. Les confirmations réussies y sont déjà rangées
dans « Traités ». Tout est effacé après 90 jours.

`metaId`, dans `lib/contact.json`, est l'identifiant de ce numéro chez Meta : le changer
avec le numéro. Chaque appel de Meta laisse une ligne `[whatsapp]` dans les journaux de
Vercel, sans le texte ni le numéro du client.

L'admin répond dans la page, depuis le numéro de Wassalli (`WHATSAPP_ACCESS_TOKEN`) :
1 000 réponses gratuites par mois, et seulement dans les 24 h après le dernier message
du client. Au-delà, il faut l'appeler.

## Mot de passe oublié

Un message qui parle de « mot de passe » (ou « كلمة المرور ») reçoit un lien vers
`/nouveau-mot-de-passe`, envoyé au numéro WhatsApp qui écrit, si un compte actif a ce
numéro. Trois demandes par jour et par numéro, jamais pour un admin : dans les autres cas
le message attend l'admin. Il faut `WHATSAPP_ACCESS_TOKEN`. Pas d'e-mail : le service
d'e-mail inclus dans Supabase n'écrit qu'aux membres de l'équipe.

## Suivi de commande

Un client qui nous a écrit il y a moins de 24 h reçoit sur WhatsApp : acceptée, en route,
livrée, et une annulation ou un échec (`lib/whatsapp-tracking.ts`). Pour une livraison
libre, aussi le moment où un livreur la prend. Le bouton « Suivre ma commande sur
WhatsApp » ouvre ces 24 h ; Wassalli répond aussitôt avec l'étape en cours, dix fois par
jour et par numéro. Rien ne part si le numéro WhatsApp n'est pas celui du compte. Chaque
étape compte dans les 1 000 réponses gratuites du mois.

## Numéro caché

WhatsApp peut cacher le numéro d'un client qui a un nom d'utilisateur. S'il cite une
commande à confirmer, Wassalli lui répond avec le bouton de Meta « partager mon numéro »
(`lib/whatsapp-send.ts`). Seul un numéro partagé par ce bouton (`origin: contact_request`)
confirme la commande, et seulement si c'est celui de la commande. Ces réponses comptent
dans les 1 000 gratuites ; sans moyen de paiement chez Meta, rien n'est facturé.

## Cas où la confirmation reste manuelle

Le client écrit depuis un autre numéro, efface le numéro de commande du message, ou
refuse de partager son numéro caché.
