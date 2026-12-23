# Confirmation automatique des numéros par WhatsApp

Le client envoie un message déjà écrit, qui contient le numéro de sa commande.
WhatsApp garantit le numéro de l'expéditeur : si c'est celui du client,
`/api/whatsapp` débloque ses commandes. Recevoir des messages est gratuit chez Meta.
Sans ces réglages, rien ne change : l'admin ou le livreur confirme à la main.

## Réglages

1. Un numéro algérien **qui n'est pas utilisé dans WhatsApp** (une autre puce).
   Un numéro déjà sur WhatsApp doit d'abord être supprimé de l'application.
2. Sur [developers.facebook.com](https://developers.facebook.com) : créer une app,
   ajouter WhatsApp, puis ajouter ce numéro (code reçu par SMS ou appel).
3. Dans Vercel, ajouter les variables puis redéployer :
   - `NEXT_PUBLIC_WHATSAPP_CONFIRM_NUMBER` : le numéro, au format `213…`
   - `WHATSAPP_APP_SECRET` : la clé secrète de l'app Meta
   - `WHATSAPP_VERIFY_TOKEN` : un mot de passe au choix
   - `SUPABASE_SERVICE_ROLE_KEY` : déjà nécessaire aux notifications
4. Dans l'app Meta, WhatsApp > Configuration : adresse
   `https://wassalli-dz.vercel.app/api/whatsapp`, le même mot de passe, et
   l'abonnement au champ `messages`.
5. Commander sans compte et envoyer le message : la page doit se débloquer seule.
   Remplir `NEXT_PUBLIC_WHATSAPP_CONFIRM_NUMBER` en dernier : dès qu'il est réglé,
   les clients écrivent à ce numéro et plus au contact de Wassalli.

## Cas où la confirmation reste manuelle

Le client écrit depuis un autre numéro, efface le numéro de commande du message, ou
cache son numéro derrière un nom d'utilisateur WhatsApp.
