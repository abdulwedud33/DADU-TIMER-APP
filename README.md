# ZERO

**TIME. WITHOUT DISTRACTION.**

A distraction-free countdown timer. Three large numbers, stacked on pure black: hours, minutes, seconds. No labels, no colons, nothing else.

Around that sit presets, one-tap recents, repeat timers with breaks, focus sessions, history and a few monochrome display settings. Everything is stored on the device. There are no accounts, ads or analytics.

## Features

- Fullscreen countdown from 1 second to 99:59:59
- On Android, a running countdown is locked: no buttons, and the app is pinned to the screen. Volume up, up, down stops it and closes the app
- Presets with their own sound, vibration and icon
- One-tap recent timers and quick durations
- Repeat timers (2 to 20 rounds) with optional breaks
- Focus sessions with a break afterwards and a daily count
- History, with restart and delete
- Soft ticks for the last 10 seconds, while the app is open
- Six completion sounds that ring for about 12 seconds or until you tap
- Adjustable number size and spacing
- App icon shortcuts, and an Android widget that starts the last timer

## Technology

- Expo SDK 58, React Native, TypeScript and Expo Router
- AsyncStorage for saved data
- `expo-notifications` for alerts while the app is closed or the phone is locked
- `expo-quick-actions` for app icon shortcuts, `expo-widgets` for the Android widget
- A small native module, `modules/app-lock`, for app pinning and the volume keys

## Getting started

You need Node.js 22.18 or later.

```sh
npm install
npx expo start
```

Press `w` for the browser, or scan the QR code with Expo Go. Shortcuts and the widget only work in an installed build, not in Expo Go.

## Project layout

| Path | Contents |
| --- | --- |
| `app/` | Screens. Each file is a route. |
| `src/context/TimerContext.tsx` | The running countdown: start, pause, repeat, restore |
| `src/context/LibraryContext.tsx` | Presets, history and recents |
| `src/utils/` | Pure logic: durations, sessions, validation of saved data |
| `src/services/` | Notifications, sound, haptics, storage, shortcuts, widget |
| `modules/app-lock/` | Android native code: pins the app and reads the volume keys |
| `scripts/sounds/` | Original recordings. `scripts/make-sounds.py` turns them into `assets/sounds/`. |
| `src/services/entitlements.ts` | The one place for plan limits. Nothing is limited today. |
| `store/` | Google Play text, images and the device test checklist |

## How timing works

A countdown is stored as the moment it will end, never as a decreasing counter.

- **App open:** the time left is recalculated from the clock once per second. If the phone's clock is changed, the end time moves with it.
- **App in the background or closed:** nothing runs. The correct state, including any repeats that passed, is worked out when the app opens again.
- **Alerts while not in the app:** one system alarm is scheduled for each interval. Android and iOS deliver these, so they depend on notification permission, and some phone makers delay or block them to save battery. A clock change made while the app is closed is only corrected once the app is opened.

## How the lock works

While a countdown runs on Android, the app pins itself with Android's own app pinning, which blocks Home, Recents and notifications. Android shows a confirmation each time, and an app from Google Play can't skip it. Nor can the app block Android's own unpin gesture or a restart. If the app is left that way, the countdown keeps running, and the app locks again when it is opened.

The volume keys don't change the volume while locked, and they only work with the screen on. iOS and the browser have no way to read them, so the normal pause and reset controls are shown there.

## App size

- The preview APK contains code for 64-bit ARM phones only (`eas.json`). For a very old 32-bit phone, change the value there to `armeabi-v7a`. Google Play builds contain both, and Play sends each phone only its own.
- Emulators with an Intel processor image can't run either one. Add `x86_64` to `buildArchs` in `app.json` if you need that.
- Code and resource shrinking are on. A new notification sound must also be added to `modules/app-lock/android/src/main/res/raw/zero_keep.xml`, or it will be removed from release builds.
- Import icons as `@expo/vector-icons/Feather`. Importing from `@expo/vector-icons` adds every icon font.
- Gesture Handler and Reanimated come with Expo Router but aren't used, so `package.json` leaves them out of the Android build. Remove them from that list before using drawers or gestures.

## Tests

```sh
npm run typecheck
npm run lint
npm test                # logic
npm run test:browser    # full app in headless Chrome; needs `npx expo start` running
npx expo-doctor         # project health
```

Anything involving a locked phone, sound, vibration, shortcuts or the widget must be tested on a phone: see [store/device-tests.md](store/device-tests.md).

## Building

Builds run on Expo's servers. There are no `android/` or `ios/` folders; native settings live in `app.json`.

```sh
npx eas-cli@latest build -p android --profile preview      # APK to install directly
npx eas-cli@latest build -p android --profile production   # signed AAB for Google Play
```

The signing key is kept in the Expo account. The production profile raises the Android version code by itself. For a new release, change `version` in `app.json`.

An iOS build needs an `ios.bundleIdentifier` in `app.json` and a paid Apple Developer account. iOS has not been built or tested yet, and its notification sounds need a format other than MP3.

## Releasing to Google Play

1. Finish the checklist in [store/device-tests.md](store/device-tests.md).
2. Host [PRIVACY.md](PRIVACY.md) at a public URL.
3. Make a production build and download the AAB.
4. In the Play Console, create the app and upload the AAB to **Internal testing**.
5. Complete the store listing and declarations using [store/listing.md](store/listing.md).
6. Move to closed testing, then production.

## Internal names

The app was first called DADU Timer. These identifiers keep the old name on purpose: users never see them, and changing them would break links or saved data.

| Identifier | Value |
| --- | --- |
| Link scheme | `dadutimer://` |
| Storage keys | `@dadu_timer/…` |

The Android package is `com.abduyam.zero`. It can still be changed before the first Google Play upload, but never after it.

## Known limitations

- Alerts on a locked phone depend on Android and the phone maker's battery settings.
- The widget shows the last timer but doesn't count down live.
- Focus sessions don't block other apps.
- The last 10 seconds only tick while the app is open, not on a locked phone.
- In-app sounds follow the media volume; locked-phone alerts follow the notification volume.
- iOS is not configured, built or tested, and has no widget.

## License

See [LICENSE](LICENSE).
