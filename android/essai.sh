#!/bin/bash
# Lance la version d'essai (tapis simulé) dans un émulateur, passe sur une autre appli pendant 5 minutes,
# puis vérifie que le tapis a toujours reçu ses messages. Usage : essai.sh <niveau d'API> <page figée : true|false>
set -euo pipefail
api=$1 fige=$2; mkdir -p essai
# Ce qui reste ouvert (émulateur, journal) empêcherait l'étape de se terminer
trap 'code=$?; set +e; pkill -f qemu-system; pkill -f "adb logcat"; kill $(jobs -p) 2>/dev/null; adb kill-server >/dev/null 2>&1; exit $code' EXIT
exec > >(tee essai/sortie.txt) 2>&1; set -x
sudo chmod 666 /dev/kvm
export ANDROID_AVD_HOME="$HOME/.android/avd"; mkdir -p "$ANDROID_AVD_HOME"
export PATH="$ANDROID_HOME/emulator:$ANDROID_HOME/platform-tools:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"
img="system-images;android-$api;google_apis;x86_64"
yes | sdkmanager --install emulator platform-tools "$img" >/dev/null || true
echo no | avdmanager create avd -n t -k "$img" --force >/dev/null
course() {
  emulator -avd t -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect -feature -Vulkan -memory 4096 >essai/emulateur.txt 2>&1 &
  timeout 180 adb wait-for-device
  timeout 300 bash -c 'until [ "$(adb shell getprop sys.boot_completed | tr -d "\r")" = 1 ]; do sleep 2; done'
  sleep 10; adb shell input keyevent 82
  P=io.github.bixy57.tapis.essai
  adb install -r "$(find apk -name '*debug*.apk')"
  if [ "$api" -ge 31 ]; then adb shell pm grant $P android.permission.BLUETOOTH_CONNECT; fi
  if [ "$api" -ge 33 ]; then adb shell pm grant $P android.permission.POST_NOTIFICATIONS; fi
  # Le décor 3D fait tomber l'émulateur récent, qui n'a pas de carte graphique : il est essayé à part, sur ordinateur
  if [ "$api" -ge 33 ]; then adb shell 'echo "_ --disable-3d-apis" > /data/local/tmp/webview-command-line'; fi
  adb logcat -c; adb logcat >essai/journal.txt 2>&1 &
  adb shell am start -n $P/io.github.bixy57.tapis.MainActivity --ez simu true --ez fige $fige
  sleep 50; adb exec-out screencap -p >essai/1-appli.png
  adb shell am start -a android.settings.SETTINGS; sleep 5; adb exec-out screencap -p >essai/2-autre-appli.png
  sleep 295
  adb shell dumpsys activity services $P >essai/services.txt
  adb shell cmd statusbar expand-notifications; sleep 3; adb exec-out screencap -p >essai/3-notification.png; adb shell cmd statusbar collapse
}

# L'émulateur d'Android 13 et 14 s'arrête parfois tout seul, sans carte graphique. Dans ce cas seulement
# (son processus a disparu), on recommence ; un échec de l'appli, lui, reste un échec.
for tour in 1 2 3; do
  set +e; ( set -e; course ); code=$?; set -e
  [ $code = 0 ] && break
  if pgrep -f 'qemu-system.*-avd t' >/dev/null; then echo "::error::Échec avec un émulateur en marche (code $code)"; exit 1; fi
  echo "::warning::Émulateur arrêté tout seul, tour $tour : $(dmesg 2>/dev/null | grep -iE 'qemu|oom' | tail -2 | tr '\n' ' ') $(tail -3 essai/emulateur.txt | tr '\n' ' ')"
  adb kill-server || true; sleep 5
  [ $tour = 3 ] && { echo "::error::Émulateur arrêté trois fois"; exit 1; }
done
grep -h "TapisEssai" essai/journal.txt >essai/resume.txt || true
sed -n '1,3p;$p' essai/resume.txt
last=$(tail -1 essai/resume.txt)
echo "::notice::Dernier état : $last"
grep -q hidden <<<"$last"; grep -q 'run\\":true' <<<"$last"; grep -q "tapis=12.0km/h" <<<"$last"; grep -q "arrets=0" <<<"$last"; grep -q "service=true" <<<"$last"
if grep -q "FATAL EXCEPTION" essai/journal.txt; then echo "::error::Plantage dans le journal"; exit 1; fi
if [ "$fige" = true ] && grep -q "secours=0" <<<"$last"; then echo "::error::Filet de sécurité muet"; exit 1; fi
echo "Réussi"
