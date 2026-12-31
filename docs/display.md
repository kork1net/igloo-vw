# Display and fullscreen

Admins have a `רקע בלבד` button above VANISH. It locally hides the HUD, site
navigation, chat, players, residents, the snowman, names/status markers and
temporary quest pickups, while keeping scenery and weather. F8 toggles it;
Escape or a double click/tap on the map also restores the UI. Scene input cannot
interact with the hidden world. Camera filters preserve each object's original
visibility, alpha and vanish state, including peers joining during the view.
Notifications wait until the view closes. Room shutdown restores the page and
removes the capture listeners. No server permissions or other players' view are
changed. Check: `--account-management --background-view`.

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

Phone browsers and the installed app both support registration, login and saved
sessions. Authentication stays upright in portrait; entering a room in portrait
shows the landscape prompt. Once rotated, the world fills the visual viewport
edge to edge using cover scaling. Only scenery is cropped, and the camera follows
the player within room edges. Browser chrome reduces the available viewport;
resize and visualViewport events refit the game as that available area changes.

The app's phone adaptations also apply to browser gameplay: corner HUD anchors,
larger chat/buttons, separate UI/world cameras, full-screen modal backdrops and
screen-sized HTML dialogs/minigames with touch controls. The chat keyboard keeps
the last unobstructed world geometry; tapping outside dismisses it. Phone page
pinch zoom is disabled. Desktop gameplay, sizing and F11 remain unchanged.
The site navigation starts expanded on the entry page and collapsed during
gameplay; its arrow tab hides/shows it.

Verification:
- `node tests/production-browser.cjs --mobile-display`: portrait three-stage
  registration, landscape prompt and browser gameplay without Capacitor.
- `node tests/production-browser.cjs --account-management --phone-browser`:
  phone browser login/profile completion, HUD, chat, modal sizes, both touch
  minigames, multiple viewport sizes and automatic deployment refresh.
- `node tests/production-browser.cjs --account-management`: desktop login,
  profile completion, settings and inventory/player management remain usable.
- `node tests/mobile-display.cjs`: retained experimental mobile layout math.
- `node tests/fullscreen.cjs`: desktop fullscreen behavior.

### Local phone testing

Connect the phone and development computer to the same local network. In two
PowerShell terminals in the project directory, run `npm start` (game server, port
3001) and `npm run dev-lan` (Vite, port 8080, LAN binding). Open
`http://<computer-LAN-IPv4>:8080` in the phone browser, using the computer's IPv4
from `ipconfig`, not localhost. The development client automatically connects to
that same hostname on port 3001 unless `VITE_SERVER_URL` explicitly overrides it.
If Windows prompts for Node network access, allow it on the private home network.
Local testing uses local accounts and makes no deployment or production changes.
