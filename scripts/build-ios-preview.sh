#!/usr/bin/env bash
set -euo pipefail

if [[ "$(uname -s)" != "Darwin" ]]; then
  echo "The iOS device build runs on a cloud Mac; edit/build the web app on Windows." >&2
  exit 1
fi

# No certificates, Apple credentials or distribution profiles are used here.
# This arm64 device app must be signed locally for personal testing before install.
xcodebuild \
  -project ios/App/App.xcodeproj \
  -scheme App \
  -configuration Release \
  -sdk iphoneos \
  -destination 'generic/platform=iOS' \
  -derivedDataPath build/ios \
  CODE_SIGNING_ALLOWED=NO \
  CODE_SIGNING_REQUIRED=NO \
  CODE_SIGN_IDENTITY='' \
  build

app="build/ios/Build/Products/Release-iphoneos/App.app"
if [[ ! -d "$app" ]]; then
  echo "The unsigned iOS device app was not produced." >&2
  exit 1
fi

mkdir -p build/preview/Payload build/artifacts
ditto "$app" build/preview/Payload/App.app
(
  cd build/preview
  # The .ipa is a device bundle, not a simulator app and not an App Store archive.
  /usr/bin/zip -qry ../artifacts/Igloo-preview-unsigned.ipa Payload
)
echo "Preview artifact: build/artifacts/Igloo-preview-unsigned.ipa (requires personal signing)."
