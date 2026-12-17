#!/usr/bin/env bash
# 手动打包 WebView 外壳 APK（不依赖 Gradle）
set -e
cd "$(dirname "$0")"

SDK="${ANDROID_SDK_ROOT:-$LOCALAPPDATA/Android/Sdk}"
SDK="${SDK//\\//}"
BT="$SDK/build-tools/35.0.0"
AJ="$SDK/platforms/android-34/android.jar"
JAVA_HOME_DIR="${JAVA_HOME_DIR:-C:/Users/axiom/AppData/Local/Programs/STM32CubeMX/jre}"
JBIN="$JAVA_HOME_DIR/bin"
export PATH="$JBIN:$PATH"

echo "== aapt2 compile/link =="
rm -rf build && mkdir -p build/gen build/classes build/dex
"$BT/aapt2.exe" compile --dir res -o build/res.zip
"$BT/aapt2.exe" link -o build/base.apk -I "$AJ" --manifest AndroidManifest.xml -R build/res.zip --java build/gen --min-sdk-version 24 --target-sdk-version 34 --auto-add-overlay

echo "== javac =="
"$JBIN/javac.exe" -encoding UTF-8 -source 8 -target 8 -Xlint:-options -bootclasspath "$AJ" -d build/classes build/gen/com/aiqun/app/R.java src/com/aiqun/app/MainActivity.java

echo "== d8 =="
"$BT/d8.bat" --release --lib "$AJ" --min-api 24 --output build/dex build/classes/com/aiqun/app/*.class

echo "== 打包 classes.dex =="
cp build/base.apk build/unsigned.apk
"$JBIN/jar.exe" uf build/unsigned.apk -C build/dex classes.dex

echo "== zipalign =="
"$BT/zipalign.exe" -f -p 4 build/unsigned.apk build/aligned.apk

KS="$JAVA_HOME_DIR/../aiqun-debug.keystore"
if [ ! -f "$KS" ]; then
  echo "== 生成签名密钥 =="
  "$JBIN/keytool.exe" -genkeypair -keystore "$KS" -alias aiqun -storepass android -keypass android -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=AIQun, OU=Dev, O=AIQun, L=Local, ST=Local, C=CN" >/dev/null 2>&1
fi

echo "== apksigner =="
"$BT/apksigner.bat" sign --ks "$(cygpath -w "$KS")" --ks-key-alias aiqun --ks-pass pass:android --key-pass pass:android --out build/ai-qunliao.apk build/aligned.apk
"$BT/apksigner.bat" verify --print-certs build/ai-qunliao.apk | head -3

echo "== 产物 =="
ls -la build/ai-qunliao.apk
"$BT/aapt2.exe" dump badging build/ai-qunliao.apk | head -3
