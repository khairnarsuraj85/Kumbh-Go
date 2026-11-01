# KumbhGo User App

KumbhGo is the React Native CLI app for visitors travelling around Nashik and Trimbakeshwar. It uses the shared KumbhGo API and keeps its existing feature-based structure.

## Local development

Requirements: Node.js 22.13 or later, Android Studio for Android, and Xcode plus CocoaPods for iOS.

Install JavaScript dependencies:

```powershell
npm ci
```

The development API defaults to `http://localhost:5000`. On a physical Android phone, connect the phone with USB debugging enabled and forward the API and Metro ports:

```powershell
adb reverse tcp:5000 tcp:5000
adb reverse tcp:8081 tcp:8081
npm run configure
```

Start Metro in one terminal and run the app in another:

```powershell
npm start
npm run android
```

For an Android emulator, set the API URL to `http://10.0.2.2:5000` before `npm run configure`. For a physical phone, keep `http://localhost:5000` and use `adb reverse`.

For iOS, configure the API URL as needed, then install native dependencies and run:

```sh
bundle install
bundle exec pod install
npm start
npm run ios
```

Development HTTP exceptions are limited to Android debug builds. Android release builds reject non-HTTPS or localhost API URLs.

## Google Ghat Map

The Ghat Map uses native Google Maps on Android and iOS. Configure a platform-restricted Google Maps SDK key with `npm run configure:maps`, then rebuild/install the native app. Until a key is configured, the app keeps the published ghat list and external Google Maps directions available. See [Google Maps setup](../docs/GOOGLE_MAPS_SETUP.md) for the exact Android/iOS commands and key restrictions. The former OpenStreetMap tile setting is no longer used.

## Theme and language

On a fresh install, the app follows the device light or dark appearance. Users can choose system, light, or dark appearance later from their account settings. English, Hindi, and Marathi are available from the welcome flow; the selection is saved on the device.

## Production configuration

Set the API origin and production environment before generating the public build configuration. Production requires an explicit HTTPS URL; localhost is rejected.

```powershell
$env:APP_ENV = 'production'
$env:KUMBHGO_API_URL = 'https://api.example.com'
$env:APP_RELEASE = '1.0.0'
npm run configure
```

`scripts/validate-release-config.cjs` is run by Android release tasks and Xcode Release builds to prevent a development or localhost API URL from shipping.

### Android app signing

Create and store a dedicated release keystore outside the repository. Set these variables in the release environment; do not commit the keystore or passwords:

```powershell
$env:KUMBHGO_ANDROID_KEYSTORE_PATH = 'C:\secure\kumbhgo-release.keystore'
$env:KUMBHGO_ANDROID_KEYSTORE_PASSWORD = 'set-in-your-secret-store'
$env:KUMBHGO_ANDROID_KEY_ALIAS = 'kumbhgo-release'
$env:KUMBHGO_ANDROID_KEY_PASSWORD = 'set-in-your-secret-store'
Set-Location android
.\gradlew.bat app:bundleRelease
```

The iOS target uses bundle identifier `com.kumbhgo.user`; configure the matching Apple signing team and provisioning profile in Xcode before archiving.

## Checks

```powershell
npm run typecheck
npm run lint
npm test -- --runInBand
```
