#!/usr/bin/env bash
# Lancé par le workflow « Application Android » une fois l'émulateur prêt.
# L'app de test ouvre http://localhost:3200 : le téléphone passe par adb reverse.
set -euo pipefail
cd "$(dirname "$0")/../.."
OUT="${ESSAI_OUT:-essai-android}"
mkdir -p "$OUT"

node e2e/stack/auth-mock.mjs > "$OUT/supabase.log" 2>&1 &
bash e2e/stack/postgrest.sh > "$OUT/postgrest.log" 2>&1 &
npx next start -p 3200 > "$OUT/next.log" 2>&1 &
for url in http://localhost:54321/health http://localhost:3001/ http://localhost:3200/login; do
  curl -fsS --retry 30 --retry-delay 1 --retry-all-errors -o /dev/null "$url"
done

adb reverse tcp:3200 tcp:3200
adb reverse tcp:54321 tcp:54321
adb install -r mobile/android/app/build/outputs/apk/debug/app-debug.apk
for p in ACCESS_COARSE_LOCATION ACCESS_FINE_LOCATION POST_NOTIFICATIONS; do
  adb shell pm grant dz.wassalli.app "android.permission.$p"
done
adb shell settings put secure location_mode 3
adb logcat -c

code=0
node e2e/android/essai.mjs "$OUT" || code=$?
adb logcat -d > "$OUT/logcat.txt" || true

# Sans réseau : l'app doit afficher sa page « Pas de connexion »
adb reverse --remove tcp:3200
adb shell input keyevent KEYCODE_WAKEUP
adb shell am force-stop dz.wassalli.app
adb shell am start -W -n dz.wassalli.app/.MainActivity
sleep 6
adb exec-out screencap -p > "$OUT/6-hors-connexion.png"
exit "$code"
