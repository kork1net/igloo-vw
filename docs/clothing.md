# Adding clothing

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

## Expanded hand templates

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
