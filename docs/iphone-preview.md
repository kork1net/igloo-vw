# iPhone personal preview from Windows

This is an experimental Capacitor 8 iOS app using the existing Phaser client and
Socket.IO server. An earlier bundled preview was installed by the user with
Sideloadly; the hosted preview described here still needs an iPhone test.
The website remains separate: phone browsers still cannot register, log in or
enter the game, while the installed Capacitor app can. Desktop access is unchanged.

## Free personal-test route

1. Edit the project on Windows.
2. Use Codemagic's **personal free allowance** to build on its Mac mini M2 worker.
   As checked on 2026-12-24, the published allowance is 250 minutes/month.
   Do not enable billing or select paid machines. This workflow is manual and
   capped at 30 minutes per build; check the remaining allowance before each run.
3. Download `Igloo-preview-unsigned.ipa`. This is an **unsigned arm64 device app**,
   not a simulator app, and cannot be installed by simply opening it on an iPhone.
4. Sign/install from Windows with **Sideloadly** and the user's own Apple Account,
   as used for the first working preview. Import only this project's IPA. Free
   sideloaded apps still need signing refresh within seven days; hosted game
   updates do not extend that validity period.

AltStore's installation on the user's iPhone 15 / stated iOS 26.6.1 has **not been
verified**. Establish that AltStore itself installs and opens before relying on
this route. Free personal testing is not App Store publication or TestFlight.
The standard Codemagic automatic signing / App Store workflow requires a paid
Apple Developer membership; this preview instead leaves signing to the local tool.
If personal signing is unsupported on this iOS version, stop and reassess; do not
enable paid services automatically. Never commit Apple passwords, keys, device
profiles or signing certificates, and do not send Apple credentials in chat.

Official references:
- https://codemagic.io/pricing/
- https://faq.altstore.io/altstore-classic/how-to-install-altstore-windows
- https://faq.altstore.io/altstore-classic/your-altstore
- https://developer.apple.com/help/account/basics/about-your-developer-account/
- https://capacitorjs.com/docs/v8/getting-started/environment-setup

## Project preparation (already added locally)

- `capacitor.config.json`: hosted preview at `https://igloo-world.co.il`, local
  fallback assets in `dist-native`, app ID `il.co.iglooworld.game`.
- `ios/`: generated Xcode / Swift Package Manager project; landscape orientations.
- `vite/config.native.mjs`: app bundle defaults to `https://igloo-world.co.il`.
- `codemagic.yaml`: manual `ios-personal-preview` workflow; no publishing/signing.
- `scripts/build-ios-preview.sh`: unsigned iOS **device** build and IPA packaging.

The icons/splash currently use the generated Capacitor placeholders. Branding,
native keyboard/device behavior and lifecycle testing need a later device pass.
Internet is required. The existing server/accounts are reused; data is not copied
into the app. The WebView loads the deployed website with the Capacitor runtime,
preserving native phone UI and allowing native login even though phone browsers
remain restricted. Normal website deployments therefore update the phone game.
The version checker also runs on the hosted native client: after confirming a new
version twice, it shows the existing notice and reloads. It checks again on
foreground/online events and does not reload just because the server is offline.

This uses Capacitor's `server.url`, intended for development/live reload, for the
personal preview only: https://capacitorjs.com/docs/config . Reassess a supported
Live Updates/distribution approach before an App Store release.

`server.errorPath` points to the local `native-offline.html` page. Navigation
failures show a retry link to the fixed HTTPS game origin. This is a connection
fallback, not an offline playable game or a handler for every HTTP error page.
No wildcard navigation, cleartext traffic or relaxed API origin checks are added.

Windows preparation:

```powershell
npm ci
npm run build-native
npx cap sync ios
```

These steps prepare assets and the native project on Windows. They do **not**
compile Swift or create an IPA on Windows. `npm run native:ios` opens Xcode only
on a compatible Mac. Cloud builds run the Xcode step.

## Server prerequisite before the app can log in

The hosted preview uses the website's normal HTTPS origin for API traffic, so
the current production configuration already permits it. Older bundled previews
use `capacitor://localhost`; retain this entry in Render's `VW_ALLOWED_ORIGINS`
while those installations are still in use:

```text
capacitor://localhost
```

`VW_PUBLIC_URL` stays `https://igloo-world.co.il`. Do not use `*`, `null` or disable
origin checks. Do not put server secrets in `VITE_*` variables or the app bundle.
This turn has **not** deployed code or changed Render settings.

## Manual cloud build

After the changes are reviewed and pushed to GitHub:

1. Create/select a **personal** Codemagic account and connect only the intended repo.
2. Select its `codemagic.yaml` workflow `ios-personal-preview` and the correct branch.
3. Confirm the M2 free allowance and start one manual build. No Apple signing
   account, App Store Connect key, publishing step or automatic trigger is needed.
4. Download the unsigned IPA from build artifacts, then use the local personal
   signing/import process described above.

For another test server, update `server.url`, the workflow's public
`VITE_SERVER_URL`, and the retry link together to the same HTTPS origin. The
native build rejects mismatched origins. Never use the production player database for
automated fixtures or unattended registration tests.

## One-time switch, then ordinary updates

1. Push this change and let Render deploy it successfully first.
2. Build/install one new IPA with the same app ID. It now opens the hosted game.
3. Thereafter, deploy normal gameplay, graphics, UI and catalog changes through
   GitHub/Render. Reopening the app loads that version; an already open client
   uses the existing automatic update notice/reload.
4. Build another IPA only for native shell changes, plugins, entitlements,
   orientations or a different hosting URL. Signing refresh is still separate.

Accounts/progress remain on the same server. The local WebView origin changes
from `capacitor://localhost` to HTTPS, so a previous local login session may need
one fresh login; this does not delete the account.

## Verification and limits

In the native preview, site navigation starts collapsed at the top edge. Logout
and the exclusive store are anchored to the visible upper corners; compact staff
controls are anchored to the lower left. Their placement follows the visible
viewport independently of the cropped world camera. Room exit arrows belong to
the world camera. Canvas window backdrops cover the full visible map throughout
opening and closing animations.

The phone chat composer contains only the text field. Send with the keyboard's
Send/Enter key; dismiss by tapping outside or closing the keyboard. Drafts survive
dismissal. Hosted UI changes arrive through Render without another IPA.

Native world windows are enlarged to fit the available display. HTML dialogs live
outside the scaled map so viewport sizes are not scaled twice. Snow Catch keeps
its original aspect ratio and supports finger dragging with pointer capture;
coffee uses a landscape layout with four order slots and touch-sized ingredient
buttons. Touch devices do not apply mouse hover scaling to dialog buttons.
The world camera follows the character within room bounds; HUD and windows stay
fixed. The native browser check exercises real touch events, basket movement,
order completion and multiple landscape viewport sizes. It is still not a real
iPhone/WKWebView test.

The phone map covers the viewport edge to edge; the desktop decorative trim is
hidden during native gameplay. Camera synchronization runs once per rendered
frame, while HUD/window layout transforms are recalculated only when the viewport
changes or a window is created. This reduces repeated work; actual FPS still
needs measurement on the device. Modal windows lock the world chat and dismiss an
open phone keyboard composer until all such windows finish closing.

```powershell
node tests/native-preview.cjs
node tests/mobile-display.cjs
node tests/hosting.cjs
node tests/production-browser.cjs --mobile-display
node tests/production-browser.cjs --account-management --native-preview
```

The last check **simulates a Capacitor platform marker in Chrome**, verifying
native login/world UI independently of phone-browser restrictions. It does not
validate Swift compilation, iOS signing, AltStore compatibility or a real WKWebView.
Windows cannot validate the final Xcode/device step; record the first cloud build
and actual iPhone results before describing this preview as working on iOS.
