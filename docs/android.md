# Application Android Wassalli

Une seule application (`dz.wassalli.app`) pour tout le monde. Elle ouvre
https://wassalli-dz.vercel.app ; après la connexion, chacun arrive dans son
espace : client, boutique ou livreur. Les changements du site apparaissent
donc dans l'app sans la réinstaller. Un nouvel APK n'est nécessaire que si
`mobile/` change.

## Publier sur le site

Le bouton « Télécharger l'application » de `/decouvrir` sert
`public/decouvrir/wassalli.apk`. Pour une nouvelle version : remplacer ce fichier
par l'APK **signé**, puis mettre à jour la version dans `site/textes.mjs`
(`application.fiche`, en français et en arabe).

## Installer

1. Copier l'APK sur le téléphone (Android 8 ou plus récent) et l'ouvrir.
2. Accepter « installer des applications inconnues » quand Android le demande.
3. **Livreur** : autoriser la position « Lorsque vous utilisez l'appli » en
   mode **exact**, et les notifications. Sur Samsung, Xiaomi, Oppo, Realme :
   Réglages → Applications → Wassalli → Batterie → **Sans restriction**, sinon le
   téléphone peut couper le suivi.

## Ce que l'app ajoute au site

- **GPS écran éteint** : en ligne ou pendant une course, Android affiche une
  notification permanente et la position continue d'être envoyée
  (`lib/geo/position-source.ts`, `lib/geo/native-heartbeat.ts`). Le livreur doit
  laisser l'app ouverte en arrière-plan : s'il la ferme en la balayant, le suivi
  s'arrête.
- **Alertes du téléphone** pour le livreur en ligne. Une app fermée ne reçoit
  rien : il faudra Firebase Cloud Messaging (compte Google à créer) pour les
  clients, les boutiques et les livreurs hors ligne.
- **Impression** du ticket de commande (`PrintPlugin.java`).

## Construire l'APK

Le workflow « Application Android » le construit et l'essaie sur un émulateur ;
le fichier est dans ses artefacts (`wassalli-apk`). Sur un PC avec Android
Studio et Node 24 :

```bash
cd mobile
npm ci
npm run apk   # android/app/build/outputs/apk/debug/app-debug.apk
```

## Clé de signature

Android refuse une mise à jour signée avec une autre clé. La clé n'est jamais
dans le dépôt : elle est gardée dans les fichiers du projet Claude
(`android/wassalli.jks`). **À copier en lieu sûr** : sans elle, plus de mise à
jour possible.

Pour que GitHub signe l'APK tout seul, ajouter deux secrets au dépôt
(Settings → Secrets and variables → Actions) : `WASSALLI_KEYSTORE_BASE64` (le
fichier encodé en base64) et `WASSALLI_KEYSTORE_PASSWORD`. Sans eux, le workflow
produit un APK non signé, à signer avec `apksigner` avant de l'installer.

## Play Store, plus tard

Compte développeur Google Play, politique de confidentialité, déclaration du
service de localisation au premier plan, et un fichier `.aab`
(`./gradlew bundleRelease`).
