# Settings

The `settings-button.png` control in the bottom chat bar opens the shared framed
settings dialog. Two styled toggle buttons separately enable or mute background
music and sound effects. There is no volume slider. Muting music keeps its
playback position; effects remain independent, including new sounds and room changes.

Preferences are stored under `vw.audio` in browser local storage and restored when the
game starts, including on the login screen. An old `vw.volume` value of zero migrates
to both categories muted. Preferences persist across rooms and logins
on that browser. Settings uses the shared modal input lock and closes with X,
Escape or a click on the backdrop.

The dialog also shows the signed-in account's recovery email. An account without
an email may save one once. The server validates the address and the shared
three-account-per-email cap, persists it privately, and refuses replacement or
removal after it is set. Existing addresses are read-only; changing one requires
contacting the Igloo administration. Email addresses are never added to public
player snapshots. Endpoints `account:recoveryEmail` and
`account:setRecoveryEmail` always derive the account from the socket token.
The profile-completion endpoint also preserves an already saved email.
Tests: `node tests/settings-email.cjs`.

Players can change their character gender using the male/female buttons in
settings. `account:setGender` validates the selection and derives the account
from the authenticated socket token. The saved choice persists across logins.
The local avatar, remote avatars and open player cards update without a reload;
eyelashes and blinking are rebuilt together so switching back removes them.
The update uses the existing presence broadcast and preserves admin vanish.
Tests: `node tests/settings-gender.cjs`.

`AudioSettings.js` installs once per sound manager and applies category mute before
playback, preserving each sound's configured volume. Keys containing `music` belong
to background music; other keys belong to effects. Tests: `node tests/audio-settings.cjs`.
