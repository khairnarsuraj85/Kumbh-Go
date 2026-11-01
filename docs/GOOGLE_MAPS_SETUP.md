# Visitor Ghat Map: Google Maps

`KumbhGo/` now uses `react-native-maps` with `PROVIDER_GOOGLE` on Android and iOS. Ghat markers still come from the existing `GET /api/v1/places/nearby?category=ghat` endpoint. The map does not request GPS access. Invalid or missing coordinates remain in the place list but are not passed to the native SDK. Marker callouts and list entries open Google Maps directions.

## Provider setup

Use a Google Cloud project with billing enabled and enable **Maps SDK for Android** and, when building iOS, **Maps SDK for iOS**. Create separate restricted client keys:

- Android: restrict the key to the Maps SDK for Android, package `com.kumbhgo`, and the SHA-1 fingerprint for each signing certificate you use. Debug, your release key, and Google Play App Signing can have different fingerprints. From `KumbhGo/android/`, run `.\gradlew.bat :app:signingReport` to inspect the configured certificates.
- iOS: restrict the key to the Maps SDK for iOS and bundle identifier `com.kumbhgo.user`.

These SDK keys are embedded in the installed app and must be restricted; they are not backend secrets. Do not use a server credential or a Maps JavaScript API key. See Google's [Android setup](https://developers.google.com/maps/documentation/android-sdk/get-api-key), [iOS setup](https://developers.google.com/maps/documentation/ios-sdk/get-api-key), and [key restrictions](https://developers.google.com/maps/api-security-best-practices).

## Android

From `KumbhGo/`, after setting a real Android SDK key in your shell:

```powershell
npm ci
$env:KUMBHGO_GOOGLE_MAPS_ANDROID_KEY = '<restricted Android SDK key>'
npm run configure:maps
npm run android
```

`configure:maps` writes `android/google-maps.local.properties`, which is ignored by Git. Gradle reads that file into the manifest's `com.google.android.geo.API_KEY` metadata. The native activity passes a configuration flag to React. This flag reflects the installed APK, so a Metro reload cannot accidentally mount an unconfigured SDK. Release builds reject a missing key. Debug builds without a key show the location list and an external Google Maps action.

A native rebuild/install is required after adding this dependency or changing keys. Hot reload alone is insufficient. Start Metro with `npm start` as usual. Physical devices and emulators need Google Play services. Keep the existing API URL configuration separate: `npm run configure` still manages the backend origin and other public settings.

## iOS (macOS required)

From `KumbhGo/`:

```sh
export KUMBHGO_GOOGLE_MAPS_IOS_KEY='<restricted iOS SDK key>'
npm run configure:maps
bundle install
cd ios
bundle exec pod install
cd ..
npm run ios
```

The generated `ios/GoogleMaps.local.xcconfig` is ignored by Git. Project-level `GoogleMaps.xcconfig` supplies the key to `Info.plist` while preserving the target's CocoaPods configuration. `AppDelegate.swift` initializes Google Maps before React Native and passes the native configuration flag to the app. The Podfile explicitly includes the Google subspec. Install/update Pods on macOS; do not hand-edit `Podfile.lock`.

The configuration command updates only platforms whose environment variables are supplied, preserving the other platform's local key. An explicitly empty variable disables that platform on the next native build. `.env.example` documents the names; this command reads shell environment variables and does not automatically load `.env` files.

## Verification

Check light/dark appearance, pan/zoom, Google attribution, the API's marker coordinates, one-marker framing, marker-callout directions, list directions, an empty API response, a failed API request, and offline/invalid-key behavior. No location permission should be requested simply by opening this map. Native `onMapReady` is not proof that Google tiles loaded; a separate tile-load timeout exposes retry/external directions while keeping the place list available.

This integration does not add offline maps, live crowd telemetry, or current-location tracking. Live tile rendering requires a real enabled/restricted key; passing unit tests or assembling an APK does not verify provider authorization.

## Local verification — 2026-10-30

- Visitor tests: **31 passed across 10 suites**, including Google provider selection, coordinate validation, marker framing, directions, loading timeout, API-error recovery, and native key configuration. The existing app-render test still logs an asynchronous `act(...)` warning from the shared Page animation. A missing Razorpay native mock in Jest was added with a rejecting checkout stub; payment application behavior was not changed.
- `npm run typecheck`: passed. ESLint on the changed map/configuration components, their tests, `App.tsx`, and Jest setup: passed. `git diff --check`: passed.
- Android: `.\gradlew.bat :app:assembleDebug -PreactNativeArchitectures=arm64-v8a --console=plain` passed. APK: `KumbhGo/android/app/build/outputs/apk/debug/app-debug.apk`. Installed with `adb install -r` on a connected Redmi 8, preserving app data.
- Device: navigated through the existing development login to Ghat Map. The no-key fallback displayed correctly in Marathi/dark mode and **Open Google Maps** launched `com.google.android.apps.maps`. No location permission was requested. The initial Metro server on port 8081 stalled serving the bundle; a temporary server on 8083 successfully bundled the app for this check. The temporary server was stopped and the original ADB port forwarding restored afterward; restart the original Metro server before the next development reload.
- Remaining: live in-app Google tiles and API-backed markers require a configured SDK key and reachable API. No real key was available during verification. iOS native integration and Pods require a macOS build; only `Info.plist` parsing was checked on Windows.
