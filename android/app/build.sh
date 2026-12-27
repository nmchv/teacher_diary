#!/usr/bin/env bash
# Сборка самостоятельного APK: дневник из этого репозитория кладётся внутрь приложения.
# Нужны: aapt2, javac, dx (dalvik-exchange или d8), zipalign, apksigner и android.jar.
#   KEYSTORE=путь/к/ключу.jks KEYSTORE_PASSWORD=... bash android/app/build.sh
# Ключ и пароль в репозиторий не кладём. Без того же ключа обновление не установится поверх старого.
set -euo pipefail
APP="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$APP/../.." && pwd)"
: "${KEYSTORE:?укажите KEYSTORE}" "${KEYSTORE_PASSWORD:?укажите KEYSTORE_PASSWORD}"
export KEYSTORE_PASSWORD
ANDROID_JAR="${ANDROID_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}"
VERSION="$(sed -n "s/^const APP_VERSION='\([^']*\)'.*/\1/p" "$ROOT/js/01-constants.js")"
VERSION_CODE="${VERSION_CODE:-2}"
OUT="${OUT:-$ROOT/dist/TeacherDiary-A$VERSION.apk}"
W="$(mktemp -d)"
trap 'rm -rf "$W"' EXIT
mkdir -p "$W/assets/www" "$W/classes" "$(dirname "$OUT")"

(cd "$ROOT" && cp -r css js m assets public docs demo-data.json favicon.svg manifest.webmanifest nmchv-footer.js index.html "$W/assets/www/")
cp "$APP/bridge.js" "$W/assets/www/__android.js"
for f in "$W/assets/www/index.html" "$W/assets/www/m/index.html"; do
  sed -i 's|<meta charset="utf-8">|&<script src="/__android.js"></script>|' "$f"
  grep -q '__android.js' "$f"
done

aapt2 compile --dir "$APP/res" -o "$W/res.zip"
aapt2 link -o "$W/unsigned.apk" -I "$ANDROID_JAR" --manifest "$APP/AndroidManifest.xml" "$W/res.zip" -A "$W/assets" \
  --min-sdk-version 24 --target-sdk-version 34 --version-code "$VERSION_CODE" --version-name "A$VERSION"
javac -nowarn -encoding UTF-8 -source 8 -target 8 -bootclasspath "$ANDROID_JAR" -d "$W/classes" \
  "$APP"/src/com/teacherdiary/mobile/*.java
dalvik-exchange --dex --min-sdk-version=24 --output="$W/classes.dex" "$W/classes"
(cd "$W" && zip -q unsigned.apk classes.dex)
zipalign -f 4 "$W/unsigned.apk" "$W/aligned.apk"
apksigner sign --ks "$KEYSTORE" --ks-pass env:KEYSTORE_PASSWORD --out "$OUT" "$W/aligned.apk"
rm -f "$OUT.idsig"
apksigner verify "$OUT"
echo "Готово: $OUT"
