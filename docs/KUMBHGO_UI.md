# KumbhGo UI refresh

Branch: `KumbhGO-UI`, based on `kumbh-mitra-main` at `0a22d9b`.
Applies to both React Native CLI apps: `KumbhGo` and `KumbhGoPartner`.

## Appearance

The supplied KumbhGo JPEG is included unchanged in each app, on the welcome screen, in the signed-in header and in the Android launcher icon. Its SHA-256 is `311133aefe97ee4441edd1ae454c80715ffabe148152ca554bba71845b21f05d`.

The interface uses the image's saffron, deep orange, gold and cream colors. Light mode uses a warm cream background and dark text; dark mode uses warm dark surfaces with lighter orange controls. Text/button color pairs have automated WCAG 4.5:1 contrast checks. Plus Jakarta Sans Regular, SemiBold and Bold are bundled locally, including their license; fonts do not require a network request. Platform font fallback handles glyphs outside the font's coverage.

Appearance is available before login and from the customer Account / partner Profile screen:

- **Default (system):** follows the phone's current appearance and reacts to changes.
- **Light:** keeps light appearance regardless of the phone setting.
- **Dark:** keeps dark appearance regardless of the phone setting.

The preference is stored on the device. Navigation, status/navigation-bar icons, inputs, native dialogs and map controls follow the selected appearance. A storage failure leaves the selected appearance usable and displays a retry message. Stored preference restoration finishes before the app's main content is shown.

## Android layout

The shared Page component reads live top, bottom, left and right safe-area insets. Standalone screens apply bottom padding inside scrollable content. Tab screens let the bottom tab bar consume that inset once. Appearance modals have their own safe-area provider. Edge-to-edge rendering remains enabled. Forms use explicit keyboard-avoiding padding because `adjustResize` alone left Android edge-to-edge content behind the keyboard during emulator review. Padding also avoids retaining a stale initial form height after rotation. Three-button navigation has native contrast protection enabled.

Tab height responds to the bottom inset and font scaling. Buttons have minimum touch heights, text can wrap, service tiles flex across the available width, and long screens remain scrollable. Content is centered with a maximum width on large screens. These measures support Android configurations without a device-name list; they do not constitute proof on every OEM/device.

## Package compatibility review

- Retained React Native **0.87.1** and React **19.2.3**, matching the installed native renderer.
- Updated Prettier to **3.9.9** and pinned safe-area-context **5.10.1** explicitly.
- Added **@zoontek/react-native-navigation-bar 2.0.2** for edge-to-edge navigation-button contrast.
- Removed unused `@react-native/new-app-screen` from both apps and the one-time `react-native-asset` CLI from customer development dependencies after linking partner fonts.
- Set Node minimum to **22.13.0** and retained the compatible ESLint **8.57.1**, Jest **29**, Babel **7** and TypeScript **6** toolchain. The React Native ESLint preset's Flow plugin fails under ESLint 9; its installed 2.0.3 plugin is explicitly declared for reproducible resolution. Major version numbers alone are not a compatibility guarantee.

The npm audits still report **48 high affected dependency nodes in customer / 49 in partner**, rooted in the upstream [braces stack-exhaustion advisory](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm) affecting `braces <=3.0.3`. There are no moderate or critical findings in these audited lockfiles. npm does not offer a compatible patched dependency path; `audit fix --force` proposes an incompatible React Native downgrade to 0.72.17 and was not used. This upstream issue remains a production-release follow-up. This branch is not represented as vulnerability-free.

## Verification

Local and CI checks:

- Both apps: TypeScript and ESLint passed with zero warnings/errors.
- Customer: **17 Jest tests passed** across four suites.
- Partner: **25 Jest tests passed** across five suites.
- New tests cover theme restoration/persistence, system changes, late reads, storage failure, contrast, gesture/three-button/landscape insets and avoiding double bottom padding under tabs.
- Original and copied logo hashes match. Native font paths and licenses were reviewed. All project `.env` files remain ignored; `.env.example` files remain tracked.

The API also passed **65 local SQLite tests**. Local Flask health and readiness returned HTTP 200.

In [the APK build run](https://github.com/khairnarsuraj85/Kumbh-Mitra/actions/runs/37124899275) at `820ba1f`, both mobile check jobs, PostgreSQL migration round-trip/65 tests, Docker startup/health/readiness/schema checks and Gitleaks passed. Its emulator checks exposed a rotation race in the test harness; those checks were rerun after fixing the harness, as described below. The first secret scan flagged the public AsyncStorage namespace `kumbhgo.appearance.v1`; `.gitleaks.toml` allows that exact expression only in the two theme-provider paths, with default secret rules retained. No credential was identified.

Both final Android release builds passed, including bundled-JavaScript and APK signature checks. The downloaded APKs passed ZIP integrity checks and contain ARM64/x86_64 libraries and all three Plus Jakarta Sans weights:

- [Customer preview APK](https://github.com/khairnarsuraj85/Kumbh-Mitra/actions/runs/37124899275/artifacts/11274616889): 53,046,777 bytes; SHA-256 `9b9945b624068a26bdbf39500297c264655e3d6d0179e0ee1429f0777cf34023`.
- [Partner preview APK](https://github.com/khairnarsuraj85/Kumbh-Mitra/actions/runs/37124899275/artifacts/11274871159): 52,090,612 bytes; SHA-256 `bd9e9a42e85ae3db29021d5c8544443b8eca4317be1fa0ae9b8bf362e94b722a`.

Both Android emulator jobs passed in [run 37126611176](https://github.com/khairnarsuraj85/Kumbh-Mitra/actions/runs/37126611176) at `0d1183d`. CI verified that both mobile source trees match the APK build at `820ba1f` before reusing those binaries. The repeated mobile, PostgreSQL, Docker and secret checks also passed.

On Android API 35 / Pixel 6, both apps passed Light/Dark selection, preference persistence after restart, Default following system changes, gesture/three-button navigation, a simulated cutout, landscape (2400 x 1080 capture), small-screen layout (720 x 1280) with 1.5x font scaling, keyboard resizing and signup against the disposable Flask API. Customer signup reached Home and account appearance settings; partner signup reached service onboarding. Runtime error logs were empty. The keyboard regression verifies that the form's scroll viewport ends above the keyboard, rather than remaining full-height behind it.

- [Customer UI screenshots and accessibility trees](https://github.com/khairnarsuraj85/Kumbh-Mitra/actions/runs/37126611176/artifacts/11275137320)
- [Partner UI screenshots and accessibility trees](https://github.com/khairnarsuraj85/Kumbh-Mitra/actions/runs/37126611176/artifacts/11274729169)

Visual review confirmed the logo, fonts, theme colors, landscape layout, large-text wrapping, keyboard viewport and customer tab spacing. [The follow-up diagnostic run](https://github.com/khairnarsuraj85/Kumbh-Mitra/actions/runs/37127275860) at `15d570f` also passed all checks and verified signed-in dark appearance after restarting the customer app. Its `dark-window.txt` and `dark-system-ui.txt` show the correct native light-icon request (`mNavigationLight=false`, `mHasLightNavigationBar=false`, navigation `mDarkIntensity=0.0`). However, the emulator still renders the three-button icons dark over the dark background, including after restart. This remains a visual limitation requiring physical-device/OEM verification; correct native flags alone do not prove correct rendered contrast. Gesture-mode dark captures show a visible light navigation handle. No workaround that forces light appearance or hides system navigation was added.

The emulator harness targets actual input controls, scrolls partially visible controls clear of system bars, restarts after font-size changes, and waits for the requested orientation and settled frames before capturing evidence. A manual CI option can reuse earlier APKs for test-only changes, but first rejects any difference in the two mobile source trees. No physical-device or iOS execution is claimed.

## Run and install

Use Node 22.13+ (CI uses Node 24), Java 17 and an Android SDK for local native builds. In either mobile app directory:

```powershell
npm.cmd ci
$env:KUMBHGO_API_URL = 'http://localhost:5000'
$env:APP_ENV = 'development'
npm.cmd run configure
npm.cmd start
# In a second terminal in the same app directory:
npm.cmd run android
```

Start the shared API as described in the root README (`python -m flask --app run db upgrade`, then `python run.py` from `KumbhGo API`). On a USB-connected Android phone run `adb reverse tcp:5000 tcp:5000`. A full native rebuild is required for the new fonts, launcher resources and navigation-bar package; refreshing Metro alone does not install native changes.

For the downloadable preview, extract its ZIP and run `adb install -r path/to/app-release.apk`. The APK includes JavaScript and does not require Metro. Each build uses a disposable development signing key; if an earlier preview has a different key, Android requires uninstalling it first, which clears that app's local data.

Preview APKs are development-signed and use localhost Flask over adb reverse. The deployed HTTPS backend URL has not been supplied, so these are not standalone production-connected/store releases. Required backend configuration includes `APP_ENV`, `SECRET_KEY`, `JWT_SECRET_KEY`, and `DATABASE_URL`; production also requires the configured CORS/rate-limit/storage/provider settings described in `.env.example` and the deployment docs. Never put backend secrets in mobile build variables.

## References

- [React Navigation safe areas](https://reactnavigation.org/docs/handling-safe-area/)
- [Safe Area Context](https://appandflow.github.io/react-native-safe-area-context/)
- [React Native 0.87](https://reactnative.dev/blog/2026/08/11/react-native-0.87)
- [Navigation-bar package and requirements](https://github.com/zoontek/react-native-navigation-bar)
- [Android emulator runner](https://github.com/ReactiveCircus/android-emulator-runner)

The earlier product/service gaps remain documented in [KUMBHGO_DELIVERY.md](KUMBHGO_DELIVERY.md). This UI refresh does not claim to complete payment, push, full localization or live-provider integration work.
