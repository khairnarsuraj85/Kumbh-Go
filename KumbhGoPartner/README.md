# KumbhGo Partner

React Native app for KumbhGo business and transport partners.

## Requirements

- Node.js 22.13 or newer
- Android Studio, Android SDK, and a JDK supported by the React Native Android toolchain
- Xcode and CocoaPods for iOS builds (macOS only)

Install dependencies from this directory:

```sh
npm ci
```

## Configure the API

The checked-in public configuration points to `http://localhost:5000` in development. The Android emulator automatically maps that default to `http://10.0.2.2:5000`. iOS Simulator uses `localhost`.

For a physical Android or iOS device, set the API URL to the computer's LAN IPv4 address and keep both devices on the same network. In PowerShell:

```powershell
$env:KUMBHGO_API_URL = "http://192.168.1.20:5000"
$env:APP_ENV = "development"
npm run configure
```

Replace the sample address with the IPv4 address shown by `ipconfig`. The Android debug build permits HTTP for local development; release builds block cleartext traffic. Do not use an HTTP API URL for a production build.

## Run Android

Start the API and Metro in separate terminals, then install the debug app:

```powershell
npm start
```

```powershell
npm run android
```

Debug signing uses Gradle's per-developer debug keystore. No keystore file needs to be committed to the repository.

## Run iOS

On macOS, install pods after cloning or changing native dependencies, then run Metro and the app:

```sh
cd ios && bundle exec pod install && cd ..
npm start
```

In another terminal:

```sh
npm run ios
```

The iOS bundle identifier is `com.kumbhgo.partner`. Change it in the Xcode project if your organization uses a different registered identifier.

## Build a signed Android release

Create and store the upload keystore securely outside the repository. Supply its path and passwords through your build environment; never commit the keystore or credentials. In PowerShell:

```powershell
$env:KUMBHGO_API_URL = "https://api.example.com"
$env:APP_ENV = "production"
$env:KUMBHGO_RELEASE_STORE_FILE = "C:\secure\kumbhgo-partner-upload.jks"
$env:KUMBHGO_RELEASE_STORE_PASSWORD = "<keystore-password>"
$env:KUMBHGO_RELEASE_KEY_ALIAS = "<key-alias>"
$env:KUMBHGO_RELEASE_KEY_PASSWORD = "<key-password>"
npm run configure
Push-Location android
.\gradlew.bat bundleRelease
Pop-Location
```

Release packaging fails when signing is missing or the keystore path is invalid. Keep production signing credentials in a secret manager in CI.

## Checks

```sh
npm run typecheck
npm test -- --runInBand
npm run lint
```
