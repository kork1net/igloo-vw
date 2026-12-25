# Display and fullscreen

F11 toggles fullscreen for the entire game container, including HTML chat and
dialogs. F11 again or Escape exits fullscreen. Holding F11 does not toggle repeatedly.

The logical game, camera and input coordinates stay at 1280 × 720.
`src/game/ui/Fullscreen.js` uses the largest display scale that fits the container,
preserving the aspect ratio and leaving margins on screens with a different ratio.
For example, a 1920 × 1080 viewport enlarges the game to 1.5×, while 2560 × 1440
uses 2×. The canvas origin and HTML chat remain aligned to the same grid.

In fullscreen, `RenderDensity.js` increases only the backing canvas pixel count
to match the physical display density. WebGL viewports/scissors and Canvas drawing
transforms account for this, while world coordinates and offscreen textures stay
unchanged. This draws text at native detail instead of enlarging a low-resolution
finished frame. The adapter is scoped to this game instance, with GPU viewport
limits respected. Exiting fullscreen restores the original 1280 × 720 buffer.

`TextDensity.js` raises text texture resolution when needed and enables linear
sampling for text alone; pixel-art sprites keep nearest-neighbor sampling. New
text objects and nested labels receive the same treatment. The previous text
resolution and filter are restored when leaving fullscreen.

The existing sharp integer fitting behavior returns when leaving fullscreen.
Pixelated rendering remains enabled. Fractional fullscreen scales can produce
uneven source pixel widths, which is the tradeoff for filling a screen that cannot
fit a whole-number enlargement. Windows scaling and browser zoom affect this too.

Verification:

```
node tests/fullscreen.cjs
node tests/render-density.cjs
node tests/menu-browser.cjs --fullscreen
```

The browser check requires Chrome and the Vite development server on port 8080;
it starts an isolated multiplayer server and does not modify player accounts.

## Window input

Player usernames use a separate world layer (depth 85), above scenery and weather
but below controls/windows. Local and remote labels follow their avatar positions
and visibility/alpha, including VANISH; destroying the avatar removes its label
and follow listener. They do not intercept pointer input.

`PlayerBlink.js` adds short, independently timed eye blinks (140ms every 3-6s)
through `ClothingLayers`, for local/remote characters and live Phaser previews.
It caches transparent eye-patch sheets from the supplied 5x7 eye pixels, follows
the current body direction/walk frame/flip/tint, and leaves body texture keys
unchanged so clothing animation still matches. Patches stay below hair/glasses;
female eyelashes hide briefly during closure. The listener is removed with its
sprite. Verify with `node tests/production-browser.cjs --account-management --player-blink`.

`openHtmlWindow` isolates pointer, compatibility mouse/touch, wheel and keyboard
events inside HTML game windows, including their closing animation. Native form
controls retain their normal behavior. Nonmodal trade requests only intercept
events inside their card, leaving the rest of the map interactive.

Canvas windows and modal HTML windows also share a world-chat lock. The DOM input
is hidden/disabled, and an open phone composer is dismissed with its draft intact.
Stacked windows release the lock only after the last closing animation finishes.
The trade window's own chat remains separate; nonmodal trade requests do not lock
world chat. Verify with `node tests/chat-input-lock.cjs` and the native browser test.

Use `mountModal` for blocking HTML dialogs. Its per-scene stack restores input,
chat visibility and parent focus only when the relevant dialog layer is closed;
closing an underlying layer does not unlock the world beneath an active dialog.
Check stack restoration with `node tests/modal-input.cjs`.

## Phones

Phone gameplay, registration and login are temporarily unavailable. `MainMenu.js`
uses `isPhone()` to show a styled coming-soon page on arrival and from Play.
The page links to the game's TikTok and YouTube channels for updates. Login and
registration tabs/actions are removed on phones, auth form submissions are ignored,
and saved sessions do not resume. The blog and website shop remain available.
Desktop registration, recovery, login and gameplay are unchanged. This is a product
availability gate, not a server security boundary based on user-agent strings.

The experimental mobile world layout, crop/UI cameras, landscape prompt and
keyboard composer are retained for future mobile work but are not mounted by
normal phone entry. Desktop gameplay, sizing and F11 remain unchanged. Phone
website navigation starts expanded on page load; its arrow tab hides/shows it.

Verification:
- `node tests/production-browser.cjs --mobile-display`: Play coming-soon page,
  no phone login/registration/resume, working social links and blog/shop
  navigation, no account created from hidden forms and no runtime errors.
- `node tests/production-browser.cjs --account-management`: desktop login,
  profile completion, settings and inventory/player management remain usable.
- `node tests/mobile-display.cjs`: retained experimental mobile layout math.
- `node tests/fullscreen.cjs`: desktop fullscreen behavior.
