# Adding clothing

## Sitting pose

The movement menu has a looping 1100ms jump using the same six dressed sprite
pieces as dancing. `PlayerJump.js` calculates anticipation, a 26-pixel airborne
arc, arm raises, bent legs, landing and recovery; `PlayerDance.js` animates the
joints without stretching the art. The held prop remains on the left arm, gloves
stay on their arms, and accessories stay whole on the head. The ground shadow
shrinks while airborne. World coordinates and collisions remain unchanged.
The authenticated `player:jump` request shares one stable timestamp across all
loops and room observers. Walking, sitting, dancing or clicking jump again stops
it and restores the remembered facing. Reduced motion uses a static pose.
Parameters live in `shared/player-motions.json`.
Browser check: `--account-management --jump`.

Movement icons use the original white sitting frame and fixed frames captured
from the real six-piece dance/jump animations (`MovementFrame.js`). The captures
preserve pixel size, are cached across rooms and release their temporary preview
avatars, limb textures and render listeners immediately. Rotated frame captures
render at four times their displayed resolution to preserve fine outlines. Only
these thumbnails use linear sampling; the authored world sheets remain unchanged.
Icons align to whole logical pixels, and hover scales their frames rather than
repeatedly resizing the icon artwork.

The movement menu also includes a simple dance. `PlayerDance.js` composites the
front-facing body and equipped clothing into six rigid pieces (head, torso, two
arms and two legs) and animates their joints. The entire held prop belongs to the
left arm; gloves follow each arm instead. Source art and ownership are unchanged.
Pieces rebuild only when equipment or gender changes, and their runtime textures
are removed with the avatar. Names, chat and status markers remain independent.
`player:dance` is authenticated and room-synchronized with a shared start time;
walking, sitting or clicking dance again stops it. Reduced motion uses a static
pose. Check with `node tests/sitting.cjs` and the production browser `--dance` flag.

`assets/characters/sit-tilemap.png` uses the normal 64 x 78 direction frames.
The movement menu makes sitting available to every player, using this authored pose without scaling
the body. `SeatedClothing.js` keeps the six-pixel head/arm offset and separately
projects each trouser leg and shoe for the seated direction. Side and forward
diagonal legs turn 90 degrees with perspective; rear feet are hidden, front
shoes show coloured soles with tread stripes. When barefoot, only a three-pixel
inner trouser patch shows between the front-facing knees, without a waistband
stripe. Rear
diagonal trousers cover both folded legs, with only a two-pixel shoe tip visible
at the outer edge. All sampling uses whole pixels.
The rear trouser hem is masked to the seated body's last pixels; the body itself
is never cropped. In side poses a separate near-arm layer covers the folded
trousers below the sleeve, and shoes cover the full projected foot.
Front and down-diagonal legs are redrawn above the shirt and jacket. A clipped
copy of their trousers and their shoes remain above the skin layer. The central
skin strip preserves the inner knee outlines and body colour when no trousers
are equipped; trouser pixels stay inside those outlines. Upper crotch pixels
stay behind the shirt. Both near and distant diagonal thighs cover the shirt.
Shirt and jacket textures are also clipped behind those legs. In side poses
shoes sit two pixels farther outward, mirrored for the left-facing direction.
Their upper edge rises one pixel to keep a compact upright shape, with the sole
on the original baseline.
Down-diagonal shoe projections use the same compact 11 x 10 leg projection on
both sides. Footwear uses a seven-pixel-wide cuff opening; when barefoot, that
opening reveals four skin columns to match the other foot's visible size.
Diagonal shoes fit their actual opaque source rows (six for gray shoes, eight
for sneakers) into seven-pixel-wide, eleven-pixel-high toe caps. Their upper
edge rises one pixel without changing trousers or the body's baseline.
Skin layers copy the authored sitting pixels
exactly, with no body scaling, reshaping or extension below the original feet.
Sole colours are sampled from the recoloured shoe upper, excluding laces and
outlines; tint and hue follow the original shoe. Side garment projections fill
transparent template cutouts with neighbouring garment pixels and follow the
body silhouette so hems and toes have no gaps.
Held objects keep their original size. Movement stands the
player up. The server validates `player:sit` pose changes and shares them with the
room. The menu's sitting icon is the untinted front frame of the original sheet.

Put a PNG sprite sheet in `public/assets/items/`. New hand-held items use the
expanded hand template described below. No JavaScript changes are needed.
Files directly in that directory are shirts, preserving `black-shirt.png`.
Use these subfolders for other layers (create them as needed):

| Folder | Slot / drawing order |
| --- | --- |
| `shoes/` | Shoes |
| `pants/` | Pants |
| `shirt/` | Shirt |
| `jacket/` | Jacket |
| `hair/` | Hair, below hats |
| `hat/` | Hat |
| `accessory/` | Accessory, drawn last |
| `hands/` | Hand-held items, above clothing |

Exception: an equipped item whose source PNG filename ends with `necklace.png`
(for example `gold-necklace.png`) is drawn immediately below hair, above shirts
and jackets. This also applies to its color variants and walking sheets, in both
local/remote characters and previews. Keep necklaces in `accessory/` as usual.

Accessories ending in `necklace.png` and `glasses.png` use independent equipped
slots (`necklace` and `glasses`) under the same accessories tab. One necklace and
one pair of glasses can be worn together; selecting another item of the same type
replaces only that type. Color variants keep the type of their source sheet.
Existing item IDs and ownership stay unchanged, and legacy saved `accessory`
equipment is automatically read into the appropriate slot. Glasses draw above
hair and eyelashes; necklaces stay below hair. Other accessories retain the
generic `accessory` slot.

For example, `public/assets/items/hat/red-cap.png` creates the item `hat/red-cap`.
Items use their relative paths as IDs; keep paths stable after adding them.
Admins automatically own all discovered items. Other players start with their chosen
registration body color and purchase additional items from the curated catalog inside Shop.
Ownership, currency and equipped items persist on the server; see `inventory.md`.

## Inventory categories and body colors

The inventory tabs are ordered: player color, hats, hair, accessories, shirts, pants,
then shoes and hand-held items. Jackets are included under shirts. Each category has its own pages;
empty categories remain visible with an empty-state message.

The eight UI sheet frames follow this same order, from left to right in the PNG.
Add expanded hand templates under `public/assets/items/hands/`. Existing hand-held sheets
keep their aligned 64x78 cells and optional walking sheets. They use an independent
`hands` slot: one hand-held item can be equipped alongside the rest of the outfit.
Ownership, trading, saved outfits and multiplayer use the same item system.
New items are not automatically added to shop catalogs.

The inventory places newly released items first within each category. The
versioned `shared/item-release-order.json` ledger is updated automatically by
catalog generation when assets or variants are added. Commit it with the assets
so the order remains identical locally and after deployment. Shop catalog sorting
is independent. Milkshakes and all coffee cups, including the original cup, share
the first release group; shake variants preserve the original red cherry and straw.

## Expanded hand templates

Milkshakes (`strawberry-shake` and its variants) and `croissant` use the existing
coffee cup's authored hand locations as their attachment reference. Their front
art keeps its exact pixels and size; the remaining direction frames follow the
cup's offsets, walking stability, visible layer and hidden straight-back pose.
The down-left pose overrides the old cup's far-hand position with a 32-pixel
shift onto the near arm. Milkshakes and the croissant cost 50 coins in the cafe;
coffee cups retain their 30-coin price.
Other expanded props retain their existing grips and layering. Browser check:
`--account-management --cafe-hands`.

From `hands/BlueWand.png` onward, new PNGs in `hands/` use the original character
sheet with exactly **20 extra pixels on the left and 23 extra pixels on top**.
These margins are added once to the whole canvas, not to each direction cell.
The original direction pitch stays **64x78**, including the original spacing.
For the current 505x80 character template the expanded PNG is **525x103**.
The shared constants are in `shared/hand-layout.json`.

Draw the prop only on the first, front-facing character at its intended position
and leave the other directions transparent. Export the prop layer on the full
expanded canvas without the character/reference layer. The first expanded region
is x=0..83, y=0..100; the front character's original cell starts at x=20,y=23.
Do not trim the PNG, move the grid, resize it or add padding between directions.

The front idle pose is copied pixel-for-pixel at the authored coordinates. The
renderer derives the other directions and walking poses from that hand-relative
position, without guessing a new grip or changing size. Back-facing props render
behind the body using layer order. Runtime frames add transparent space on the
right for mirroring; this is internal and does not change the source template.
Generated frames are cached and shared by local/remote avatars, inventory, player
cards, trades and blog portraits. This is a 2D attachment system, not reconstruction
of unseen sides of an object.

`BlueWand.json` adds red, green and purple gem palettes without changing the wooden
shaft. `handEffect` specifies a glow color and source gem-pixel colors; variants
inherit the pixel selection and remap it through their palette. `HandheldGlow.js`
locates the gem in each generated frame, caches that location, and attaches a
stepped halo and colored/white pixel sparks. Effects follow walking, mirroring,
avatar scale and layer order, and are cleaned up when the sprite is destroyed.
Reduced-motion preferences keep the effect static. The straight back-facing pose
uses its original attachment, as do the straight left/right views. Only diagonal
views move the prop six pixels inward horizontally and six pixels down for
downward diagonals or up for upward diagonals. These offsets scale with avatar
previews and also move the gem effect.
The down-left view uses a smaller three-pixel inward correction and no downward
offset, keeping the shaft aligned with that pose's visible left hand. Straight
side views mirror the prop's tilt before the avatar's left/right mirroring.

The four pre-existing assets `box-hold`, `coffee-cup`, `sofgania-choco` and
`sofgania-riba` remain original sheets, with unchanged IDs, ownership and outfits.
All other clothing categories keep their original format. To deliberately use an
old-style sheet for a future hand item, set `"handMode": "sheet"` in its metadata;
`"handMode": "expanded"` explicitly selects the new default. The former single-image
mode and its `handSize`/`handGrip` settings have been removed. Color variants inherit
the expanded layout. Walking sheets are only used in legacy sheet mode.

Admins receive new hand items through the usual inventory system; adding an item
to a shop still requires selecting it in that shop's catalog.

Checks: `node tests/expanded-hands.cjs` and, after a production build,
`node tests/production-browser.cjs --account-management --expanded-hands`.

## Hair and body color assets
Winter gloves explicitly use `handMode: "sheet"`: their authored 64x78 direction
cells stay aligned with the original player template. Red, blue, green and purple
versions are sold in the main shop for 35 coins each. Black and gray versions cost
55 coins each; palette swaps preserve pixels. All winter-glove colors render below
shirts and sweaters, while other hand items keep their usual layer order.

Add hair sheets under `public/assets/items/hair/`, for example `short-brown.png`.
They use the same 64x78 direction frames, optional walking sheets and color variants
as clothes. Hair is a separate equipped slot, so wearing a hat does not remove it.
Hair appears in inventory and catalog previews, player cards and multiplayer, and
is saved with the outfit. To sell a hairstyle, explicitly add its ID (for example
`hair/short-brown`) to `server/hair-catalog.json`; new assets are not sold automatically.

Body colors are defined in `public/assets/items/body-colors.json`, with entries
such as `{ "id": "blue", "name": "Blue", "tint": "#91ceff" }`. They require no
new images and use the `bodyColor` equipment slot, with IDs like `body-color/blue`.
The default is white, with four starter choices configured in `shared/registration.json`.
The chosen color applies only to the body, including walking
frames, local/remote players and preview cards; clothing keeps its own colors.
Body colors use tint because the original body is white, rather than hue rotation.

## Sheet format

Use a transparent PNG with 64 × 78 pixel cells aligned to the character's cells.
Clothing uses the same origin and horizontal offsets as the character.
The current character uses seven frames for eight directions:

| Frame | Direction |
| --- | --- |
| 0 | Down |
| 1 | Up |
| 2 | Down-left |
| 3 | Down-right |
| 4 | Up-right |
| 5 | Up-left |
| 6 | Right (mirrored for left) |

Frames are read left-to-right, then top-to-bottom. An eighth frame is allowed but
is not used by the current character. Padding at the sheet's right/bottom edges is
allowed, matching the existing assets. Sheets must contain at least seven cells.
Walking sheets are optional. Put them beside the base sheet with matching names:

```text
shoes/gray-shoes.png
shoes/gray-shoes-walk-1.png
shoes/gray-shoes-walk-2.png
```

Each walking sheet contains all directions and uses the base item's cell dimensions.
They match `player-walk-1` and `player-walk-2` respectively, including during running.
Walking sheets are grouped under the base item and never become inventory items.
If either sheet is missing, that pose uses the base sheet. Inventory and player-card
previews use the base sheet. Existing names with a trailing dot before `.png` are
also supported without changing the item's ID.

## Optional metadata

For `hat/red-cap.png`, optionally add `hat/red-cap.json`:

```json
{
  "name": "Red cap",
  "slot": "hat",
  "frameWidth": 64,
  "frameHeight": 78
}
```

All fields are optional. `slot` overrides the folder's category. Different cell
dimensions still need artwork positioned to match the body's bottom-center origin.
`name` is available in the catalog; IDs and textures do not depend on it.

## Color variants without extra PNGs

For exact pixel-art recoloring (including brighter blonde or neutral black hair), a
variant can use `palette`: an object mapping original `#rrggbb` colors to replacement
colors. For example, `"palette": { "#7d534c": "#e5c36c", "#663931": "#b88a42" }`.
Alpha and unmapped colors are preserved. Each recolored sheet is generated once and
cached for both renderers, inventory/catalog previews and local/remote characters.
All current clothing variants use exact palettes or tint. Prefer `palette` for
new pixel-art color variants: include each colored source shade, keep distinct
shades distinct, and leave neutral details unmapped when they should stay unchanged.
The legacy `hue` examples below remain supported for compatibility, but the live
catalog no longer uses color-matrix hue filters, which can soften small details.
The two hair metadata files demonstrate this; their six brown/blonde/black items
are explicitly listed in `server/hair-catalog.json` and sold from the hair stand.
The clothing rack uses `server/shop-catalog.json`. Catalog category buttons only
appear when their catalog contains items in that category; inventory tabs remain unchanged.

Add `variants` to the base item's metadata file. For example, `pants/blue-jeans.json`:

```json
{
  "name": "Dark blue jeans",
  "variants": [
    { "id": "green", "name": "Green jeans", "hue": -100 },
    { "id": "burgundy", "name": "Burgundy jeans", "hue": 120 },
    { "id": "purple", "name": "Purple jeans", "hue": 60 }
  ]
}
```

Each variant is a separate inventory ID, such as `pants/blue-jeans--green`, and
shares the base textures and optional walking sheets. Variant IDs use lowercase
letters, digits, hyphens or underscores. Hue is a rotation in degrees, from -180
to 180. The original item remains unchanged. Hue rotation changes existing colors;
black, white and gray areas remain neutral.

For gray or white source artwork, use `tint` instead of `hue`, for example
`{ "id": "blue", "name": "Blue shoes", "tint": "#77b7ef" }`. Tint multiplies
the source colors, preserving transparency and shading. It applies to all walking
sheets and resets to white when selecting the original item. Hue and tint can
also be combined in the same variant.

The same color treatment is applied to inventory icons, local/remote players and
preview cards. Legacy hue variants use a WebGL color-matrix filter; Canvas caches recolored textures
once per sheet and hue. The loader downloads each source sheet only once.

## Development and deployment

Run `npm.cmd run dev-nolog`. Vite scans PNGs and metadata on startup and updates
`src/game/items/catalog.generated.json` when assets are added, edited or removed.
Refresh the browser after adding an asset if it has not reloaded automatically.
Opening or refreshing the main page also rescans the folder, even if a file watcher
event was missed. After installing changes to the Vite configuration/plugin itself,
restart the Vite process once to load the new scanner.
The generated file is automatic; do not edit it by hand.

Run the multiplayer server with `node --watch server/index.cjs`.
It scans the same assets and validates item IDs and slots. It refreshes its catalog
when processing player updates, at most once per second. New assets must exist on
both the server and the client deployment. Rebuild with `npm.cmd run build-nolog`
and refresh clients after changing assets in production.

Check discovery/rendering/sync with `node tests/clothing.cjs` and background movement
with `node tests/background-movement.cjs`. For a visual check, add a new sheet, open
two clients, equip it, turn in every direction, open the inventory/player card, and
change rooms. Clothing remains equipped while moving between rooms.

The color buckets open `server/color-catalog.json` (150 coins per color).
Hair costs 90 coins and clothing costs 35 coins. Both black shirts, black jeans
and black shorts cost 55 coins. All five shorts colors are in the clothing catalog.
Individual prices override the category default via `itemPrices`. Prices are configured in
`server/economy.json` and validated by the server when purchasing.

Magic sets are sold in Limit's igloo catalog: `accessory/red-eyes`,
`hat/wizard-hat`, and `shirt/wizard-torso` retain their red originals and add `--purple`, `--blue`,
`--green`, and `--yellow` palette variants. Each hat has a matching lighter band,
including the red original. Base item palettes are inherited by variants;
variant entries override matching source colors without changing sprite pixels.
The matching wands use `hands/BlueWand` for blue and its red, purple, green,
and yellow variants; each keeps its matching gem effect. `server/wizard-catalog.json`
lists these 20 items explicitly. `economy.wizardPrices` sets all wizard hats,
wands, eyes and torso outfits to 500 coins each.
They are not listed in the main shop, hair, color or exclusive catalogs.

The `--dark` wizard set adds a charcoal-black torso/hat with red trim, crimson
eyes and a dark staff with a red gem effect. Its four items default to grade A
through `shared/item-rarity-defaults.json`; saved admin rarity choices override
those defaults. The dark set remains unavailable for purchase.

Dark wizard eyes have separate pulsing red pixel halos, attached to the visible
eye pixels in each facing frame. The effect follows scale, flipping and movement,
appears on local/remote avatars and Phaser previews, and hides on back-facing
frames or when the eyes are unequipped. Reduced motion uses a steady red glow.
The same red glow is attached to the dark-eyes item icon in inventory/catalog
grids, including its centered origin and hover scale. Ordinary red eyes retain
their unlit icon; closing the window or changing pages cleans up the effect.
