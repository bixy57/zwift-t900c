#!/bin/bash
# Lance la version d'essai (tapis simulé) dans un émulateur, passe sur une autre appli pendant 5 minutes,
# puis vérifie que le tapis a toujours reçu ses messages. Usage : essai.sh <niveau d'API> <page figée : true|false>
set -euo pipefail
api=$1 fige=$2; mkdir -p essai
# Ce qui reste ouvert (émulateur, journal) empêcherait l'étape de se terminer
trap 'kill $(jobs -p) 2>/dev/null; adb kill-server >/dev/null 2>&1 || true' EXIT
exec > >(tee essai/sortie.txt) 2>&1; set -x
sudo chmod 666 /dev/kvm
export ANDROID_AVD_HOME="$HOME/.android/avd"; mkdir -p "$ANDROID_AVD_HOME"
export PATH="$ANDROID_HOME/emulator:$ANDROID_HOME/platform-tools:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"
img="system-images;android-$api;google_apis;x86_64"
yes | sdkmanager --install emulator platform-tools "$img" >/dev/null || true
echo no | avdmanager create avd -n t -k "$img" --force >/dev/null
emulator -avd t -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect -feature -Vulkan -memory 4096 >essai/emulateur.txt 2>&1 &
timeout 180 adb wait-for-device
timeout 300 bash -c 'until [ "$(adb shell getprop sys.boot_completed | tr -d "\r")" = 1 ]; do sleep 2; done'
sleep 10; adb shell input keyevent 82
P=io.github.bixy57.tapis.essai
adb install -r "$(find apk -name '*debug*.apk')"
if [ "$api" -ge 31 ]; then adb shell pm grant $P android.permission.BLUETOOTH_CONNECT; fi
if [ "$api" -ge 33 ]; then adb shell pm grant $P android.permission.POST_NOTIFICATIONS; fi
# Le décor 3D fait tomber l'émulateur récent, qui n'a pas de carte graphique : il est essayé à part, sur ordinateur
if [ "$api" -ge 33 ]; then adb shell 'echo "_ --disable-gpu --disable-3d-apis" > /data/local/tmp/webview-command-line'; fi
adb logcat -c; adb logcat >essai/journal.txt 2>&1 &
adb shell am start -n $P/io.github.bixy57.tapis.MainActivity --ez simu true --ez fige $fige
sleep 50; adb exec-out screencap -p >essai/1-appli.png
adb shell am start -a android.settings.SETTINGS; sleep 5; adb exec-out screencap -p >essai/2-autre-appli.png
sleep 295
adb shell dumpsys activity services $P >essai/services.txt
adb shell cmd statusbar expand-notifications; sleep 3; adb exec-out screencap -p >essai/3-notification.png; adb shell cmd statusbar collapse
grep -h "TapisEssai" essai/journal.txt >essai/resume.txt || true
sed -n '1,3p;$p' essai/resume.txt
last=$(tail -1 essai/resume.txt)
grep -q hidden <<<"$last"; grep -q 'run\\":true' <<<"$last"; grep -q "tapis=12.0km/h" <<<"$last"; grep -q "arrets=0" <<<"$last"; grep -q "service=true" <<<"$last"
! grep -q "FATAL EXCEPTION" essai/journal.txt
if [ "$fige" = true ]; then ! grep -q "secours=0" <<<"$last"; fi
echo "Réussi"
