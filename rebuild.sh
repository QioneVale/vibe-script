#!/usr/bin/env bash
# 改完 scripts/ 里的东西后，跑这个重新出 APK。
set -e
cd "$(dirname "$0")"

echo "① 拼接前端 → public/index.html"
node scripts/build.mjs

echo "② 同步到安卓工程"
npx cap sync android

echo "③ 编译 APK"
export ANDROID_HOME="${ANDROID_HOME:-$HOME/android-sdk}"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
echo "sdk.dir=$ANDROID_HOME" > android/local.properties
cd android
if ./gradlew --version >/dev/null 2>&1; then
  ./gradlew assembleDebug --no-daemon
else
  echo "wrapper 不可用，改用本机 gradle"
  gradle assembleDebug --no-daemon
fi

echo "④ 取出来"
cp app/build/outputs/apk/debug/app-debug.apk ../Vibe-v1.0.apk
echo
echo "完成：$(du -h ../Vibe-v1.0.apk | cut -f1)  →  $(cd .. && pwd)/Vibe-v1.0.apk"
