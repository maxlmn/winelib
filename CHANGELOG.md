# Changelog

## Unreleased

- Previewing a merge (Similar cuvées, Duplicate producers) no longer moves the labels' files: they follow once the merge
  is saved.
- Tasting Notes: a tasting without a date no longer breaks All time; it comes last, as Undated, and last on Home too.
- A tasting or a visit moved to another day or place takes the evening's photo with it, once nothing is left there.
- Import a cellar: bottles priced in a currency without an exchange rate are left out and the currency named, rather
  than counted one to one; "€" and "£" are read as their currency.
- What should I open?: always in its order, the ready wines whose window closes soonest first (chance could put a later
  one before); Another idea goes on to the next ones.
- Tasting Notes: a grape filter leaves out the restaurant visits without wine, as the other wine filters do.
- Deleting a wine removes its label.
- Cellar › Tables › Labels: the cellar as a contact sheet of its labels, one per wine, by colour and region: tiles
  of one shape, edge to edge, each label's background carried on to fill its own, its bottles' ends in the
  corner where they hide the least of it; the page's filters apply, and a click opens the wine. The wines without a label are listed at the end.
- A new Champagne's form starts as sparkling, so it asks for the disgorgement date at once (it was hidden until you
  picked Bubbles). A disgorgement date typed for a non-vintage wine makes it sparkling: it was dropped on saving.
- On a phone, the cellar's tables no longer slide sideways: the totals scroll on their own line.
- A case can be split over two places: on a bottle's card, ⋯ › Move some to another place. The bottles moved keep their
  purchase and market price; moved back, they join the rest again.
- The walk-through on the website and in the README starts on the map: the world's wine regions, Burgundy, a vineyard, its
  wine, the cellar, then a year in wine.

## v0.9.6

- A year in wine (Tasting Notes): the year's wines as dots, appearing in the order they were drunk in their month's
  column, then gathering into a mosaic by region with each one's count and share. Light or dark; the page's filters
  apply. Saved as a picture or a video (4:5), or shared from a phone.
- A year in restaurants, beside it: the year's meals out (one a day at each restaurant, bistro or bar) as plates in
  their country's colour, their Michelin stars on them; then by country, the starred first, with the year's stars.
- A year in restaurants: a restaurant's meals gather into one circle, sized by them, the restaurants clustered by
  country; the largest named in their circle with their meals.
- A year in restaurants ranks a dozen restaurants by their meals, every three-star among them: numbered on their
  circle and listed with their stars and meals; the countries on a line or two above.
- A year in wine by vintage: the wines gather into a column for every vintage, then non-vintage; a busy vintage
  grows wider rather than taller, so every one fits at one dot size; by region within one, with the oldest, the most drunk and the median vintage. One
  continuous video: by month, by region, then by vintage.
- Every night (Settings › Maintenance): tick "Every night" on Market prices, LWIN codes, Place coordinates, Backup or
  a plug-in's task, and pick the time; they run one after the other at that time on the server's clock, each its
  usual run. Last night's outcome, task by task, shows above the cards.
- Bordeaux Index cellar (Cellar › the BI storage card › Details): every line BI holds, with what you paid, its bid,
  offer and last trade per bottle, BI's valuation and yours; sortable, the lines not in the app marked.
- New vintage: the form starts with an empty drinking window; the previous vintage's no longer carries over.
- Faster search (Ctrl K): what it searches is kept ready between keystrokes, its names folded once, rebuilt when
  something changes; a query answers in tens of milliseconds, not half a second.
- Lighter pages: Places lists a hundred at a time, with Previous and Next (the map still shows them all); Places,
  Producers and Lists answer faster; the tasting notes are no longer downloaded in the background from every page,
  and Home asks only for the last day you tasted.
- Tasting Notes opens on the latest hundred tastings at once; the older ones come in behind them.
- On a phone, the page is a sheet over the map: drag its handle down for the whole map, or up over it for the list; a
  tap does the same, and another brings you back to where you were. The stat tiles stay on one line that scrolls.
- Cellar and Tasting Notes: the main filters in view, the others under More (on a phone, all behind Filters); the
  color heading stays at the top as its bottles scroll by, with their storage.
- A wine's page starts with what's yours: how many bottles, where, what one cost and is worth, then your bottles and
  notes, ahead of the critics. The number of bottles is said once, not again on its tab, its line and its card.
- Summary: new producers this year, and the wines opened most; your average score and best scored show from 20
  scored tastings.
- Tasting form: the wine, date, place, notes and photo; the score, glasses, order, style and tags fold away, and stay open
  if you leave them so.
- Buttons with words on Home and Tasting Notes, and a wine's region in readable text beside its color.
- The website: a new home page (the demo and the manual unchanged), larger pictures of the current app, a picture when a
  link to it is shared; the map first on a phone.

## v0.9.5

- A new logo, the "poured pin": a map pin half filled with wine, in two flat colours, with no outlines. It reads
  at favicon size, where the outlined glass in a white pin blurred. It has a light and a dark version (in the app, the
  website and the favicon), and the install icons put it on a dark tile. `app/web/scripts/brand.mjs` draws them all.
- The name beside it is set as "winelib", in lower case, in Sora SemiBold (in the app's sidebar, its loading
  screen and the website), bundled with the app (Latin letters, 15 KB, SIL Open Font License).
- Maps start sooner: the tile servers connected to at once and the base map's description asked for while the app
  starts (OpenFreeMap can take seconds to answer it cold, the map blank till then).
- The website: its background is a steep vineyard on the map with its relief, not the aerial photo; its screenshots
  as WebP, about a tenth of the weight.
- Home on a phone: the vineyard's card no longer opens by itself over the map (it covered it); a tap on the
  vineyard opens it.
- A map's card on a phone is a line or two (the name, your bottles and tastings, the link to its page), not a
  panel over the map.
- Bordeaux Index: no tab of its own on the Cellar page. The storage card holding your BI bottles shows BI's
  valuation of them against yours, and what doesn't match (BI lines not in the app, with "Add to the cellar";
  bottles BI doesn't list; wines matched by name). A wine's page shows BI's bid, offer, last trade and your cost
  for its bottles there, with "Use BI's LWIN" when the LWINs differ. "Use BI last trades as market prices" is
  gone: the market-price update already does it.
- A wine's Bordeaux Index block shows BI's valuation of its bottles there (and its basis: the last trade, else the
  best bid, else your cost) next to yours: its share of the storage card's totals.
- The tasting form's glasses: a slider in halves from none to 6 ("1½"), like the score's, not a number box.
- The tasting form's sequence (the order in the evening): − and + on either side of the number, which can still be typed.

## v0.9.4

- Tasting history (producer, region, appellation, grape and vineyard pages): the day's photo sits centred above its wines, as on a place's page, rather than beside them, which squeezed the wines' column.
- A wine's page names its vineyard once, in the trail: no longer again over its slope and aspect.
- The cellar's map: a region clicked filters the list to its wines (clicked again, the filter off). Trails put the appellation before the village (region › appellation › village › vineyard). The village icon on the map's vineyard card and in the map page's vineyard tree (vineyards with theirs).
- Icons for villages (a steeple between two roofs) and vineyards (a hatched plot), in the title trails and the map's cards.
- The cellar's map opens on the country most of its bottles come from when it holds half of them at least (France), not on the whole world for a few bottles from California or Japan.
- A place's kind told by its type, on pages and on the map alike: regions in small caps, appellations in semibold, lieux-dits in italics (as IGN's maps print them), villages plain.
- A wine's trail goes down to its vineyard: region › appellation › village › vineyard. Crus: the 1er/GC badge or the words, never both: a cru vineyard is named without its rank ("Beaurepaire 1er"), an appellation that says it ("Santenay Premier Cru") gets no badge.
- A vineyard's page says where it lies under its title: region › village › appellation › the cadastre's lieu-dit it's
  in ("Bourgogne › Santenay › Santenay Premier Cru › lieu-dit Beaurepaire"); a climat with no wine yet finds its
  appellation by its name.
- Reference data: Chablis Premier Cru's 25 climats built from its cahier des charges (`chablis-pc`), linked for
  Burgundy wines like INAO's climats; the map pack ships their outlines.
- Appellations carry the grand / premier cru badge too: beside an appellation page's title, in a region's list of
  appellations, the map page's list and panel, and a detail map's legend.
- A wine's "Change its vineyard" finds your vineyards too (an INAO climat, a lieu-dit made one before), tagged with
  what each is, not only the cadastre's lieux-dits: picked, it becomes the wine's vineyard at once, on its other
  vintages too (`POST /api/wines/{id}/vineyard`).
- What a vineyard's outline is, said where several share a name: the vineyard search tags each ("Santenay -
  Beaurepaire (80% 1er · lieu-dit)", "(1er · INAO climat)", "(Weinlagen)", "(drawn)"), and a vineyard's page says it
  under its title ("Vineyard · INAO climat").
- Chablis Premier Cru's climats INAO doesn't outline (a vineyard source, `chablis-pc`, built from its cahier des
  charges and the cadastre): premier crus like INAO's, tagged "Chablis climat".
- The shape store says its lieux-dits' crus and its vineyards' lieux-dits itself (`store_facts.py`, run by the store
  build; the map pack ships them): the app reads them in a second at start instead of working them out (about 11 s
  and a large index in memory). A store without them still works, the app working them out as before.
- The cellar's, Tasting Notes' and Lists' totals are small cards under the title again (a label, the figure, the
  line under it: "of" the whole when filtered, the local cost, the gain), the same three pages alike.
- The cellar's currency is a small dropdown beside its title, instead of a row of buttons.
- The Tasting Notes page's ribbon (every wine as a coloured bar) is gone: the cards and the map say it better.
- Bordeaux Index: "Add N missing to the cellar" lists the BI lines the app doesn't hold, each ticked, with the
  wine it would go to (another vintage of an app wine copied, or a new one from BI's name) and adds the ticked ones
  as bottles at the BI location, BI's cost as their price and its last trade as their market price, in GBP as BI gives them.
- Lieux-dits say which grand or premier cru they lie in (INAO's outlines), or how much of one: "In Volnay Premier
  Cru Les Caillerets", "40% in Savigny-lès-Beaune Premier Cru Aux Fourneaux" (the share up to the next 5%): on the map's lieu-dit card, a lieu-dit
  vineyard's page, and the wine form's vineyard search ("lieu-dit · Premier Cru").
- A small badge beside a cru's name on the map's cards and a lieu-dit vineyard's page: gold "GC" for a grand cru,
  silver "1er" for a premier cru, dashed when the lieu-dit is only partly in it.
- Home: the map's focused vineyard (else appellation) keeps its card open, with the link to its page.
- A vineyard's page shows its cru badge beside its title. Where the badge and the village already say them, a cru's
  name drops its village and rank: "Aux Fourneaux 1er" on the map's card, "Volnay - Les Caillerets (1er)" in the
  vineyard search, "40% in Aux Fourneaux" on a lieu-dit (the page's title keeps INAO's full name). A lieu-dit taken
  as a vineyard has its cru too (its map shade, its badge).
- A producer's page: a bottle, tasting or wine pointed at (hovered, or clicked) shows on its map, as on the home
  page: its vineyard, else its appellation, zoomed to with its card, the line marked.
- Maps: a clicked card (a shape's, a lieu-dit's, a region's) stays while the pointer crosses other shapes on its way
  to the card's link; hovering shows another's only while none is clicked. A clicked lieu-dit's outline turns solid.
- A clicked lieu-dit's solid outline shows on the plain map too (in the lieux-dits' colour), over the vineyards. A
  lieu-dit's cru badge sits on the cru's name ("80% in Beaurepaire 1er"), never dashed.
- A vineyard's map card and page say the cadastre lieux-dits it lies in ("Lieu-dit En l'Ormeau 55% · Les Mitans 50%"),
  with the main one's eligible appellations and share in AOC vines.
- Reference data: the "<Village> Premier Cru" vineyards that repeated their appellation are gone, the appellations
  drawn with INAO's precise outline instead (the appellations' own was simplified, its parcels fused: Chablis
  Premier Cru's gaps filled).

## v0.9.3

- **Bubbles look like bubbles**: a wine's colour is one mark everywhere (the cellar's cards, the shelves, the tasting
  map, the vintages, the forms, the lists' criteria): a dot in its colour, or three small bubbles for the sparkling
  ones, whose dot alone read as a white or a rosé; the name on hover. *Tonight, why not*'s and the lists' colour
  buttons are the mark alone.
- The home page's column is wider: about 40% of the map beside it (420 to 760 px), instead of 400 px.
- Search forgives a letter: a word of 5 letters or more one letter off a name finds it, after what matches as typed
  ("fournaux", the cadastre's spelling, finds INAO's premier cru "Aux Fourneaux"): the vineyard, producer and
  appellation fields, and the search box (the demo's too).

## v0.9.2

- *Tonight, why not*'s **Another** gives the next bottle: it steps through the cellar's suggestions in turn (back to
  the first when a colour is picked) instead of reshuffling near-ties, which kept the same bottle on top.

## v0.9.1

- **The home page is its map**: the map fills the window beside a slimmer column, opens on your last evening's
  vineyards (together when they lie close, else the last wine's) with their hills, and a label over it says what it
  shows: the last evening, a wine of it, the bottle to open or the place. The column has a line of numbers (bottles,
  value, tasted and bought this year) instead of four tiles, the last evening, and *Tonight, why not*: one bottle at a
  time (Another for the next, the colours to pick from, its vineyard's facing, height and slope), the map flying to
  its vineyard; the other filters are the cellar's. The year's ribbon stays on the Tasting Notes page; the recent
  purchases and the drinking-window counts left the home page.
- The cellar's and the Tasting Notes' figures are a line under the page's title instead of four cards (the cellar's
  currency switch beside them): the bottles, cost and market value shown; the wines, producers, unique wines and
  Michelin stars, each "of" the whole when filtered.
- The Lists page's top card tidied: the title with its figures (lists, entries tasted, lists complete) and the new list
  button beside it, the find box across, the two orders on a quiet line under it.
- The home map's label names the wine it shows when the last evening's wines lie too far apart to frame together
  ("Clos des Grandes Vignes 2021 (1 of 2 wines)"), instead of "2 wines" over a map showing one.
- The README's and the website's screenshots retaken: the home page, the cellar, the lists, the tasting notes, the
  phone shots and the walk-through.

## v0.9.0

- A vineyard drawn or redrawn has its relief and contours worked out as soon as its outline is saved, not on its
  page's first visit (a vineyard drawn from a wine's page too); with the terrain tiles unreachable, it's left for the
  page or the Maintenance task, as before.
- Turning Relief on or off redraws each map once (it was twice).
- On a place's page, each day's photo sits above its wines, centred (it stood beside them, squeezing the list).
- On the Tasting Notes page, an occasion's photo is centred above its wines (it sat against the left edge).
- **Fixes from a review of the relief, contours and geology**:
  - A vineyard's contours appear on its first visit (they waited for a reload); a redrawn outline's old relief,
    contours and geology are dropped at once (the maps showed the old ones meanwhile).
  - An outline with a spike, or crossing itself, is repaired once for all (`geo.outline`): its shading bands no
    longer vanish, its slope and contours are worked out on the same shape; an outline that still can't be worked
    with gives no card rather than an error, and a zero-area one no geology.
  - An outline with nothing to work out (too big, too small, not in the store) is kept as such (`reliefs.none_reason`,
    migration 0018): not fetched again on every visit, and the Maintenance task no longer comes back to it first.
  - Two first visits at once no longer fail; a damaged row doesn't take the other vineyards' contours away.
  - The contours draw under the vineyards' outlines (and the selection), follow a light/dark switch, and on a map
    whose vineyards arrive in batches are asked for per vineyard, a hundred at a time, without blinking.
  - The slope and geology cards never show an answer for an earlier outline; unexpected errors are logged.
  - The compass reads NNE as north-north-east to a screen reader; the appellation page shows the register's text
    when its varieties can't be read as grapes; contour spacing and shading ignore a stray elevation pixel.
  - Tidier code: one outline lookup and staleness check, one contours format test, the contour layers in
    `mapContours.ts`, shared toggles (`PillToggle`, `persistedFlag`, the Relief button), one name-folding helper.
- **Roussette is Altesse**: the grape list had a separate "Roussette" (VIVC 10264, an unrelated variety) where Savoie's
  Roussette, Altesse, was meant. Migration 0017 moves its wines to Altesse (their grapes, never one twice) and deletes
  it; Altesse takes "Roussette" and "Roussette de Savoie" among its aliases, so imports and Fill from photos file them
  there. (Roussette d'Ayze, a variety of its own, is unchanged.)
- **Contour lines inside the vineyards**: on the maps, each vineyard's slope shaded from the bottom (a shadow) to the
  top (a little light), band by band of height, and a handful of contour lines, inside its outline only (the interval from its range of elevation: 20 m on La Landonne, 5 m on a gentle slope), their height along
  them up close; traced from the terrain tiles with the vineyard's relief and kept with it (`reliefs.contours`,
  migration 0016; `GET /api/map/vineyard-contours`). A **Contours** toggle in the legend beside Vineyards, on by
  default, remembered per browser. Run Maintenance › *Relief of your vineyards* once to trace them for the vineyards
  worked out before.
- **A vineyard's geology**: the rock formations under its outline, with each one's share, as a bar in the geological
  map's own colours and a list (notation, description, age), on the vineyard's page and its wines'. In France from
  BRGM's 1:50,000 geological maps (Licence Ouverte 2.0), cut to the land around the wine lieux-dits and shipped in the
  map pack; elsewhere from Macrostrat (CC BY 4.0), its most detailed map at the vineyard, asked once and kept (a new
  `geologies` table, migration 0015). Credited in About the data. A new guide, Help › *Reading the geology*, linked
  from the card: the colours as a timeline of the periods (BRGM's own swatches, with wine examples), the notations and
  the French words.
- Geology reads only the few blocks of the geology file around a vineyard (10-20 ms, then cached), instead of keeping
  BRGM's whole map in memory (~340 MB on a NAS); an outline or a piece of the map that isn't a valid shape is
  repaired first (a vineyard's geology no longer fails on an outline crossing itself).
- **An appellation's authorized varieties are your grapes**: INAO's names (with their colour codes, "Cinsaut N",
  "Maccabeu B", "Nielluccio N") read as the database's grapes, each chip linked to its grape's page with a dot in its
  berries' colour (Cinsault, Macabeo, Sangiovese; the specification's spelling in the tooltip), on the appellation's
  page and the map's panel. Found by a grape's name or alias, a short list checked by hand
  (`data/reference/inao_varieties.json`), or as a grey or pink mutation of a grape (Grolleau Gris); a variety WineLib
  has no grape for is shown as the register names it, unlinked. The register's text itself is unchanged.
- **Relief on the maps**: the hills shaded on the Plain map, from Mapterhorn's open terrain tiles (IGN's survey in
  France, to a metre or finer in places; 30 m worldwide). A **Relief** button beside Plain / Satellite turns it off or
  on, on every map at once.
- **A vineyard's lie of the land**: its page says which way it faces, how high it lies and how steep it is ("Faces SE ·
  176–279 m · 29° slope, 35° at its steepest"), worked out from its outline over the terrain tiles the first time it's
  opened and kept (a new `reliefs` table, migration 0014). Maintenance › *Relief of your vineyards* does every
  vineyard your wines use. A small compass and the hillside drawn side on at its slope show it beside the
  words, on the vineyard's page and on its wines'. On the maps, the vineyards' colours are shaded with their hillsides.
  Outside the fine terrain models (Barolo, Bolgheri), a vineyard's relief is worked out from the finest tiles there
  are (z14 in Piedmont) instead of failing.
- About the data says what the map outlines are: informational, not legally binding; only INAO's plans
  (and each country's official texts) say which parcels may carry an appellation.

## v0.8.4

- **No Both / Cellar / Tasted switch on the map**: each page colours its map by its own (the home page by your bottles
  and tastings, the cellar by its bottles, the tastings by them); a place's card is back at the map's top (the switch
  hid its top line).

## v0.8.3

- **A phone's map card in view**: a shape tapped on a phone's map shows its card just above the page's cards, wherever
  they're scrolled; scrolled up too high for it, they slide down to show all of it (it was left under them).
- **A place's evenings with their notes**: on a place's page an evening's note (the menu, who came) shows as written,
  a few lines of it with Show all, and opens the evening; a visit without wine keeps its Visit badge and Edit.
- **Notes in Markdown**: a tasting's notes and the evening's (a menu's courses, its headings, lists, emphasis, links)
  show as written in Markdown on its page; the journal's cards and a place's visits show a short plain excerpt. Raw
  HTML shows as text, and links only open web pages.
- **Notes written on a tap**: a tasting's page shows the notes as text; a note tapped (or "+ Add a note", "+ The
  menu, who came, the occasion") opens its box, back to text once left and saved.
- **The evening's own note**: a tasting's page has a note for the whole evening (the menu, who came, the occasion),
  over its wines, written in place and shown with each of them and on the evening's card in the Tasting Notes. It's
  kept as that day's visit to the place (on the place's page too), and goes with the wines when the evening moves.
- **A tasting's page is its evening**: the place and the day, then every wine poured in order with its label and its
  note, the one opened marked; a note is written right there (saved as you type, a note tapped to change it), over
  the map (the place; a wine tapped flies to where it comes from). The Tasting Notes page's pencil opens the last
  evening.
- **A bottle bought for a tasting is bought that day**: its purchase date is the tasting's, always (no date to set;
  the tasting moved, it follows), not the day it was logged.
- **Duplicate wines whatever the spelling**: Settings › Maintenance › Duplicate wines finds a cuvée entered twice with
  other capitals or dashes (“Clos-de-Bèze” and “clos de Bèze”) as one wine.
- **The storage donuts on the Summary**: the market value and the bottles by storage place move from the Cellar page
  (its column over the map is shorter) to the Summary page's cellar inventory.
- **The places sorted**: the Places page's list (on the map) sorts by visits (the default), by the latest visit or by
  name, each place with its last visit's day.
- **A place over its map**: a place with its coordinates has the map of its streets behind its page (the whole window,
  as a wine's), its pin framed beside the page's column.
- **A producer without a wine over its region**: a producer with no wine yet (or none with an outline) has its
  region's outline behind its page, so it keeps its map.

## v0.8.2

- **The Producers over the map**: **On the map** (the default) has your producers a line each in the column (the whole
  directory in steps), the map behind coloured by how many each region has; a producer clicked (or hovered,
  Settings › Map) flies the map to where its wines come from, its appellations and vineyards drawn. **Tables** has the
  table, the page's whole width.
- **A list of tiers in sections**: a list whose notes are a few tiers (“Benchmark”, “Name To Know”), each on several
  entries, shows its entries under a heading per tier (its tasted count beside it), the ones without a note last, in
  the list's order or by note; sorted by name or what's left to taste, one list as before.
- **The Lists over the map**: the lists page over a map of every list's regions (deeper where they have more
  entries; a list's card hovered shows its own), and a list's page over a map of its regions, an entry pointed at
  flying the map to it (a wine or a cuvée: its vineyard, appellation or region; a producer: its region).
- **The Places over their map**: the places page has the map of all your places behind it (**On the map**, the
  default): the places a line each in the column, one clicked (or hovered, Settings › Map) flying the map to it, its
  card open there; **Tables** has the table, the page's whole width.
- **The Tasting Notes map opens on the latest tasting**, the latest evening's last wine, marked in the notes.
- **A line's round pips show its label too**: hovering the bottle ends at the start of a line (the Cellar's storage
  cards, the tasting notes, the home page's lists) shows the wine's label, framed, beside them.
- **Labels on the tastings' pips**: hovering a wine on the year's ribbon (the home and Tasting Notes pages) shows its
  label beside its name, as the Cellar's rack does. The journal carries each tasting's label (`label` on
  `GET /api/tastings`).
- **The Tasting Notes page on its map**, as the Cellar: **On the map** (the default) has the notes as cards over the
  map coloured by your tastings, the year's ribbon sweepable and replayable, a wine pointed at flying the map to it,
  and an occasion's place (its header) pinned on the map; **Tables** has the list, the places' map (now called
  *Places*) and the trends, the page's whole width. The occasion cards lay out as on a phone in the narrow column, the
  figures two by two.
- **The map follows on a click, or on hover** (Settings › Map › Follow a wine; a click by default): moving the map as
  the pointer crosses a list was dizzying. A sweep along the year's ribbon and its replay move it either way.
- **An evening's place on the map**: on the home page and the Tasting Notes page, an occasion's header pins its
  restaurant or home on the map.
- **Add a note** is a small pencil at the end of the wine's line (the tasting notes, the home page, a wine's or a
  producer's history), not a line of its own.
- The Cellar's list shows a wine's main grape (a blend's others counted, named on hover): the column stays narrow.
- **The year replayed on the map**: on the home page, the past year's ribbon points the map at its wines: hover or
  sweep along it (a finger drags along it on a phone) and the map follows; **▶ Replay** walks through the year wine by
  wine, a couple of seconds each, the wine's bar raised in the ribbon. The ribbon's first year no longer overlaps the
  next one's label.
- **The Cellar page on its map**: two modes, switched in its header. **On the map** (the default): the storage cards
  over the map, as the home page, a bottle's line or its bottle in the rack flying the map to its wine. **Tables**: the
  list, the shelf map, the vintages and the price changes, the page's whole width (Cards is no longer one of its
  tabs).
  Each storage card now reads like a wine list: by colour (sparkling first, sweet and fortified last), then region,
  then appellation, a colour's heading over its regions.
- **The map coloured by what you hold or what you've tasted**: a switch on the home and Cellar maps (Both, Cellar,
  Tasted; each page remembers its own), each region deeper the more of it you have.
- A map flown elsewhere by the page drops the hover card of where it was.
- **The home page on its map**: the map is the page's ground, the whole window behind it, on the latest tasting's
  wine; the greeting, figures, latest tastings, the year's ribbon, what to open and recent purchases a column of cards
  over its left side (over its lower half on a phone, scrolling up over it, as a wine's page). **Pointing at a wine of
  the latest tastings, of what to open or of the recent purchases** (hovering it a moment, or tapping it outside its
  links) flies the map to it, the wine shown on a soft tint in its list.
- **The home map on a vineyard reads**: the vineyard alone filled, its appellation an outline around it, and the
  regions' tint fading as the map zooms in (the region and the appellation coloured the whole view).
- **A printed page without the phone's bar**: a printed page is narrower than a phone's breakpoint, so the bottom bar
  (Home, Cellar, +, Tastings, Search) printed with it, on the wine list above all; it's left out now, with the other
  screen-only bits.
- **Labels on the wine list**: each wine with a label has it beside its line, small and framed like a print (its own
  vintage's, else the one its cuvée shows); clicked, it opens full size. A *Labels* box turns them off for a list
  without.
- **Labels on the cellar's pips**: hovering a bottle's pip in a storage card shows its wine's label, framed, at the left of its
  name. The cellar's data carries each line's label (`label` on `GET /api/cellar`).
- **The home map on your latest tasting, every time**: it opens on the latest evening's last wine (not its first): on
  its vineyard when it has one, else its appellation (drawn on the map), else its region with its neighbours around
  it. A map framed before its box had its size (the page still laying itself out) is framed once it has it, and again
  as the box settles until you move it: it used to stay on the whole world.

## v0.8.1

- **More room for the map on a phone**: the legend folds to one row (Legend, Plain or Satellite, Full map), its
  layers and shapes a tap away; **Full map** sets the page's cards aside for the map alone, **Show the page** brings
  them back.
- **On a phone, a page's cards scroll over its map**: they start over the map's lower half and scroll with the
  window, up over the map and its legend (they used to scroll in their own box under it, the legend always on top).
- **A wine list's bottles on a click**: on screen, clicking a wine on the wine list opens its bottles under it
  (vintage, how many, where they're kept, score, price paid, where bought), each one a link to its card on the wine's
  page. Never printed.
- **A wine list by storage**: the wine list page has the cellar's Storage filter, to print the list of one place
  or of a few together (it stays in the page's address, like the rest of the selection).
- **A logo of its own**: a black wine glass of bordeaux in a white map pin, drawn as a vector, the same on a light or a
  dark page: the sidebar's mark, the favicon, the loading screen and the install icons (on a bordeaux tile);
  the 🍷 emoji, which every system drew its own way, is gone. `app/web/scripts/brand.mjs` draws every file from one
  drawing.
- **The website in the app's colours**: the bordeaux of the app's default palette (its rose in dark), the new logo on
  the page's own ground (no black tile), and the home page opens on a region's page beside the headline.
- **The name WineLib set the same everywhere**: in the app's serif, on the website, in the sidebar (whatever heading
  font you chose in Settings › Appearance) and on the loading screen.
- **Labels, the loose ends**: a first label can be dropped anywhere on the wine's page; a merge that finds a label on
  both wines keeps the second under the first (*Use this one*, *Remove*); a label opened near the foot of the screen
  opens upward; a producer's history gives labels a column only on the days that have one.
- A wine shown on its region's map says so in the legend (“Vin de France: no outline, Loire shown”), and *this
  bottle* in a wine's cellar list goes to the bottle's card.

## v0.8.0

- **A wine's label on its page**: upload the real one (a photo, a scan or a drawing: *Upload its label* in the ⋯
  menu, or drop an image on the label); a vintage without its own shows the nearest vintage's. Wine lists show each
  cuvée's labels small (a producer's cellar and history too), larger on hover or click. Settings › Labels: uploaded
  labels, or none. Labels are kept with the photos, so the photo backups hold them, and follow a wine merged into
  another.
- **Vintages by decade**: a wine's Vintages card is a row a decade, a slot a year (the years in line from row to
  row), each small cell with its bottles, tick and score.
- **Wine lists fold their vintages**: a producer's, a vineyard's or a vintage's list shows each cuvée in two lines
  (how many vintages, which years; bottles, tasted), a click opening them in one column; its labels in a strip at
  the right, slid left and right.
- **Maps always full size**: a page's map always fills the window, its details over it (Settings › Appearance ›
  Maps and the map's ⤢ / Back to the page are gone). A wine whose appellation and vineyard have no outline shows its
  region's, so its page keeps the same layout.
- **A bottle is a card on its wine's page**: a cellar line clicked opens it above the Cellar card (how many and where,
  paid and worth, the shelf, taking some out, market prices), ✕ closes it; the old bottle addresses lead there.
- **Images open in a pop-up**: a label, a photo or a thumbnail clicked shows the image whole over the page (Esc or a
  click outside closes it), not in a new tab.

## v0.7.0

- **Getting started**: a new installation's home page says what to do first (the map outlines, your cellar from a
  file or a first bottle, the help), each step ticked when it's done; it can be put away.
- **The Producers page shows yours first**: those you have wines of, tasted, hold or listed; the whole directory
  (the thousands of producers WineLib ships with) is a click away, and shown on a new installation.
- **A photo straight from a tasting's page**: *Add a photo of the evening* (or drop one on it), and *Replace* or
  *Remove* under it, without opening the tasting's form. It's the evening's photo: every wine of it shows it.
- **Backups hold your photos**: Maintenance › Backup also saves the tasting photos in a zip (when they changed), and
  keeps the last ten backups of each kind (two of the photos'), removing the older ones it wrote. Settings › Your
  data downloads the photos too. The restore script puts them back (`--photos`), uses the app's own database by
  default, and ships in the Docker image. A new page says how to update, back up, restore and move:
  [Updating, backups and moving](https://maxlmn.github.io/winelib/upkeep/). (The help no longer promises a nightly
  price refresh: the app has no schedule of its own.)
- **Tasting Notes in one column**: an occasion's day, place and photo at the side, its wines beside, each note at
  the right of its wine; read down, not across two columns.
- **Faster pages on a large cellar**: a wine's, producer's, appellation's, region's, grape's or vintage's page reads
  its own bottles, not the whole cellar, and the maps' figures are summed by the database (on 5,000 wines: a wine's
  page 170 ms to 11, a region's 220 to 77, the world map's 210 to 45); and the tables are indexed where pages join
  them (a database migration).
- **A smaller install**: geopandas (and pandas with it) is no longer needed: the app reads its maps with pyarrow and
  shapely alone. About 380 MB less to install, and a lighter Docker image.
- **The app's own dialogs everywhere**: leaving a form or Settings with changes asks in the app's dialog (Leave, or
  stay), and a photo or a Bordeaux Index update that failed says so there, not in the browser's box.
- **By keyboard**: a cellar's bottle pips are no longer each a tab stop (the bottle's line is the link); on a
  phone, the Producers and Places tables keep the name in view while the other columns scroll sideways.
- **The ⋯ menu stays on the screen**: on a phone, a tasting's page opened it off its left edge (its buttons, now in a
  row under the title, were a column at the left); every page's menu opens the side that fits.
- **A tasting history's photos** at a size to see (they had shrunk to a thumbnail), opened whole on a click.
- **The version is said where you look for it**: at the bottom of Settings in the app, and on the website (its
  home page and every page's foot), linked to the release.
- **New screenshots** in the README and on the website, of the app as it looks now, taken from the demo cellar by a
  script (`app/web/scripts/screenshots.mjs`, then `scripts/screenshots_compose.py`), so they can be retaken.
- **The outline's drawing tools are in a row again** (they had stacked one under the other, the card's width).

## v0.6.0

- **Safer updates and access**: the database is copied before an update changes it (SQLite:
  `backups/before-<revision>.sqlite`, and a failed migration says where it is); the app shows its version (About,
  `/api/health`). **If you reach WineLib through a domain of your own** (not an IP address, a local or a Tailscale
  name), list it in `WINELIB_HOSTS`: it now refuses a name it doesn't know, so that a web page elsewhere can't
  reach it through your browser.
- **A wine left without a producer** (by an import of an earlier version) gets *Unknown producer*, so its pages
  open: the vintage page it was on failed. Fix or delete it from there.
- **Names with an accented capital are found** on SQLite (the default install): a grape's page by its name
  ("Muscat Blanc À Petits Grains") said it didn't exist, and so did other look-ups by name. Postgres wasn't affected.
- **A cellar import finds your plain wines**: a row naming the appellation as its cuvée ("Jamet, Côte-Rôtie") is the
  producer's wine without one, the one you have, not a new wine named after its appellation; and a whole name
  (CellarTracker's Wine) has a hyphenated appellation cut off too.
- **A tasting note of a wine you hold** says so ("2 in your cellar") and offers to take one from the cellar; the
  form opens on the cellar or another wine as you last chose. An empty score shows no knob.
- **The app's own questions** (Maintenance's runs, an import, a list or an outline deleted) in its dialog, not the
  browser's; and every field, menu and checkbox in the app's style, the lists' too (they were the browser's own,
  light in dark mode).
- **Deleting a tasting asks whether to put the bottle back** in the cellar (ticked when that tasting took one out;
  tastings logged before this version don't record it). A tasting can't take a bottle from an empty line.
- **Edits keep what they should**: a wine moved to another producer keeps its list entries; deleting a producer
  only removes its own list entries; editing a tasting no longer changes the cellar bottle it came from.
- **Merges keep the duplicate's details**: its grapes and shares, region, vineyard and other filled-in fields; a list
  that held both wines keeps one entry, with both notes. *Duplicate wines* only pairs wines with the same region,
  vineyard and LWIN, and its preview lets you pick the groups to merge.
- **CSV imports**: identical rows add up (importing a file twice still adds nothing); notes-only tastings are all
  kept; a close match arrives unticked, with what it's close to; "12,50" and "93-95" read right; Excel's CSV keeps
  its accents; the preview says how ambiguous dates were read and can switch day and month; line numbers match the
  spreadsheet.
- **Safer**: *Fill from a link* only reads public internet pages; a Backup that misses a table fails; the MCP
  server's writes aren't marked safe to repeat, and ask for a code when the client can't confirm.
- **The Unknown region is plain text**, not a dead link; an empty cellar says so on the home page.
- **Keys in `.secrets.env` are read**: the file next to `run.py` (or one in the data folder) was ignored when the
  app ran outside Docker, though the app and the docs point to it; the environment still wins.
- **The field you're in shows it**: a form's text, number and date fields had no focus mark (nor a refused one its
  red border).
- **A CellarTracker import** no longer names a wine "Unknown" (its word for nothing), takes the vineyard for a wine
  without a designation, and reads its vintage 1001 as non-vintage; the result counts the bottles, not their lines.
- **＋ New wine… keeps what you typed**: "chateau margaux 2015" starts the new wine with its producer and vintage.
- **Faster on a large cellar** (measured with 5,000 wines): the cellar's data in under half the time, the tasting
  form's bottle search and the home page's checks about ten times quicker; the app's own files are kept by the
  browser, not asked again at each page.
- **A slow or absent server says so**: a first screen while the app loads (it was a blank page), a bar at the top
  while a page waits for its data (a click showed nothing), and *Can't reach WineLib* with *Try again* when the
  server doesn't answer (it said "500 Internal Error"). The home page's map and the search say when they failed.
- **A new default look**: the Bordeaux palette and serif headings, where you haven't picked your own (Settings ›
  Appearance has the others, Rosé and the plain headings included).
- **A phone's bar at the bottom**: Home, Cellar, ＋ (a bottle, a tasting, a restaurant visit), Tastings and Search
  within the thumb's reach; the other pages stay behind the menu button.
- **Tasting cards, lighter**: an occasion's place and day on one plain card (no band, no box in a box), each wine
  with its appellation under it and its note in full colour; a wine without a note offers *Add a note*. On the
  Tasting Notes page the cards sit on the page itself.
- **Detail pages, plain rows**: a wine's, bottle's, producer's (and the others') Cellar tab is its bottles as lines,
  each saying how many and where (no card per storage place); the History tab is a row a day, its date and place
  small at the side, the wines and their notes beside (its appellation under the wine, *Add a note* for one
  without).
- **A phone's top bar** keeps the brand, the theme and the menu: search is in the bar at the bottom.
- **The home page's latest tastings and recent purchases** are plain rows too: a tasting's day and place small on
  a line over its wines; a purchase with its price, how many, its day and where it was bought.
- **Easier to read and to reach**: the text on a coloured button follows the palette (dark on a light accent, in
  dark mode too), greys and gold stars darker on white, the paler palettes' links darker; on a phone, fields
  that no longer make iOS zoom and buttons a finger finds; less motion when the system asks for it.
- **By keyboard**: *Skip to the page* first, the current page said to a screen reader; the search keeps Tab in its
  field, names the shortcut as your computer does (Ctrl K, ⌘K) and gives the focus back when it closes; the ⋯ menu
  takes the focus, moves with the arrows and gives it back on Escape.
- **One date format**: a tasting's page title, its other tastings and the tasting list wrote 2026-09-09.
- **The Cellar page's storage cards** sit on the page itself, as the tasting cards do: not cards in a card.

## v0.5.0

- **A website, with a demo**: [maxlmn.github.io/winelib](https://maxlmn.github.io/winelib/) shows what WineLib does,
  how to install it and the guide; its [demo](https://maxlmn.github.io/winelib/demo/) is the app on a sample cellar,
  read-only, maps, lists and search included. Both are rebuilt at each release.
- **The satellite view outside France needs your own Esri key** (`ESRI_API_KEY` in `.secrets.env`, a free ArcGIS
  Location Platform account): Esri's terms don't allow its World Imagery without one, which WineLib used. Without
  a key, Satellite is IGN's photos in France over the plain map, which shows elsewhere. Settings › Integrations
  says how to get one.
- **Fill from photos**: a new bottle from photos of its labels, the front and (optional) the back, taken or picked on
  the bottle form; Claude reads the producer, cuvée, vintage, appellation, colour, size and a sparkling wine's
  disgorgement, and the reading is matched against your cellar as *Fill from text*'s is (the wine you have, a new
  vintage or disgorgement of it, or a new wine). Says what it couldn't read; nothing is saved until you do. Needs your
  own Anthropic API key (`ANTHROPIC_API_KEY` in `.secrets.env`): the photos are sent to Anthropic, shrunk to ~1600 px.
- **A region's map** draws every appellation you've tasted or hold bottles from, and their vineyards: the top list's
  as before, the others fainter. It drew only the top 8 appellations, and no vineyards.
- **Vineyards for your wines** (Settings › Maintenance): cuvées named after a vineyard WineLib has an outline for, in
  their region, linked to it ("Escolle Vineyard", "Wehlener Sonnenuhr Spätlese", "Chaillots"); the site's kind, the
  grape or the village's adjective around the name are allowed. A preview to tick, each on its map; ticked when it's
  the only one and in a village the appellation names. *Lieux-dits for your wines* leaves those cuvées to it.
- **A wine at random**: the home page's dice opens one of your wines, any you hold or have tasted.
- **Lieux-dits for your wines** finds more: a premier or grand cru's lieu-dit by its village appellation (La
  Boudriotte, *Chassagne-Montrachet Premier Cru*), and words saying nothing of the place around it (Fût 3, Franc de
  Pied, Première Trie, Vin Jaune). Less sure, never ticked: a lieu-dit of the producer's village the cadastre puts in
  another appellation (Les Greffieux, Hermitage), or a distinctive one with other words around it (La Peyanne Cuvée
  Lou). A colour in a cuvée's name is the wine's own: a lieu-dit named only with one (Rosé, Les Blanches) is offered
  for a still wine of another colour only, and one named only with wine's words (Vieilles Vignes, La Côte) never.
- **A grape's page**: all it says of the grape in one card, and beside it, half the page each, its family (each parent's
  own parents stacked above it) over its history, cellar and producers; one under the other on a small screen. Its origin is said once, and *Classic regions* gives way to where
  it's planted.
- **Grape descriptions shipped with the app, no more Wikipedia**: a grape's page shows Pl@ntGrape's sheet (origin, its
  wines, ripening, growing, diseases) and where it's planted (the University of Adelaide's hectares to 2023: world
  rank, top countries and regions). Nothing is looked up while you use the app, and the grapes' photos are gone. That
  data has its own licence (CC BY-NC-SA 4.0: not for commercial use, `app/api/data/grapes/LICENSE`), not the code's MIT.

## v0.4.0

- **Find a lieu-dit by name** for a vineyard: a wine's *Add its vineyard* (the ⋯ menu; was *Draw its vineyard*) and a
  vineyard's outline search the cadastre's lieux-dits (village and AOC beside each). One picked is drawn on the map:
  saved as it is, the vineyard is that lieu-dit; reshaped first, it's saved as your own outline, named after it.
- **A sparkling wine's disgorgement** in its title, smaller, after the vintage ("NV Disg. 23", "2012 Disg. 24"; the full
  date in its tooltip): a vintage's was shown nowhere.
- **Change a wine's vineyard** from its ⋯ menu (*Change its vineyard*, when it has one): a lieu-dit picked or a vineyard
  drawn replaces it, on its other vintages that had the same one too.
- **Grand Cru, Premier Cru** capitalised in appellation and vineyard names ("Alsace Grand Cru Brand", "Pommard Premier Cru
  Clos des Epeneaux"; INAO writes them in lower case): the reference lists a new installation starts from, and the
  map's lieux-dits. An existing database keeps its names.
- **On a phone, the map full size**: the page's cards float over its lower half, the map behind them (no more sheet);
  a touch there scrolls the cards, one above pans the map.
- Fix: a lieu-dit picked for a vineyard, or an outline imported, wasn't drawn (nor could be saved) when the app is
  opened over plain http, as on a NAS: only https and localhost have the browser's `crypto.randomUUID`.
- Fix: a check opened from *Needs attention* started its Maintenance preview over and over; once now.
- **Duplicate wines' preview, readable**: each copy on its own line, linked to its page, with what it holds (bottles
  and where, tastings, scores, LWIN, vineyard) and whether it's kept or merged into the other.
- **Settings opens at once**: *Needs attention* fills in when its checks are done (they took ~3 s on a NAS).
- *Needs attention* checks again each time its tab opens: a task you just ran no longer leaves its warning up.
- Market prices: a bottle whose price is over 6 months old and that WineLabs no longer prices loses that price (marked
  *no price*, asked again a month later) instead of staying in *Needs attention* and being asked every night.

## v0.3.8

- **A wine's header, shorter**: its grapes (after a grape icon), blend and drinking window just under the appellation;
  no LWIN, no disgorgement (the title's vintage says it: "NV - Oct 2024"), no empty space when there's nothing more.
- **A drinking window from the ⋯ menu**: *Add a drinking window* (or *Edit*) asks for its years under the appellation
  (either left open, or cleared).
- The menu's *Add to your wishlist* is gone: *Add to a list* picks the wishlist too.
- **Champagne's crus**: its 17 grand cru and 42 premier cru villages (the échelle des crus) can be drawn as vineyards,
  each its village's Champagne vines, shaded on the map like Burgundy's crus; *Champagne Grand Cru* and *Champagne
  Premier Cru* as appellations, their villages together (the map pack's `champagne_cru` and `champagne_mention`).

## v0.3.7

- **The Lyonnais in France**: Coteaux du Lyonnais (its wines, their vineyards, the Lyonnais' producers) is filed under
  France, in neither the Rhône (where v0.3.6 had put it) nor the Beaujolais (migration 0009).
- **Region outlines that follow the vineyards**: the Beaujolais is its AOC's area, the Rhône's north (up the valley to
  Côte-Rôtie) and its Gard bank follow its appellations' outlines, with no straight cuts; the two no longer overlap.
  Every region's outline is finer (~250 m, from ~1 km).
- **Finer appellation outlines**: the map pack's outlines twice as fine (~25 m, from 40–60 m); the pack is 73 MB
  (Settings › Maintenance › Map outlines downloads it again). Outlines you draw are simplified the same way.
- **Clicks you can predict**: in the tastings (the journal, a wine's, producer's or bottle's history) each wine's
  note (or *No note*) is shown and opens the tasting; the *Notes inline* switches are gone; a tasting card's date
  opens the occasion in the journal (that day there, every wine poured). In the cellar, a wine's label and bottle ends
  open the bottle. The tasting page says it's one, like the other pages.
- **Map cards**: a shape's card shows its link from the first hover (*Details →*, a lieu-dit's *Its page →* and its
  action); a click keeps the card. No more "Click for details" that only added a link, nor a link to the page you're on.
- **Each appellation and vineyard shown or hidden**: on every page's map, an entry's colour square in the legend
  hides its shape (hollow) or shows it again; its name still zooms to it.
- **A vineyard's map**: a lieu-dit clicked can be made the vineyard's outline (its wines keep it; an outline you drew
  is replaced after asking).
- **A new vintage takes its vineyard**: a new wine without one takes the vineyard its other vintages share.
- A page whose map has nothing to show (an appellation without an outline) no longer opens it full size.
- **Fill from text**: a new bottle from a pasted order or auction email, invoice or producer's sheet: the wine (yours,
  or a new vintage of a cuvée you have), the quantity, the price a bottle (a lot's divided), the date and the vendor.
- **A wine's page, said once**: the facts list is gone (the header already names the producer, colour, region and
  appellation, the map its vineyard); the grapes, blend, disgorgement, drinking window and LWIN on one line under the
  title. One button, ＋ Tasting, and a ⋯ menu for the rest (a bottle, a critic's score, a plug-in's Fetch from Robert
  Parker, a list, the wishlist, Edit, Draw its vineyard); no Critics card without a score, no Lists card when it's on
  none (the menu adds them); the Vintages card just its pills. A producer's page: ＋ Wine, and its ⋯ menu.
- **The other pages, tidied the same way**: every detail page's actions are a ⋯ menu at its card's top right and its
  main action under it, a small icon named on hover; the add buttons (tasting, purchase, visit, place, producer, list)
  are icons; an appellation's, a vineyard's and a place's facts no longer repeat their header. A bottle's date, vendor
  and provenance sit small under its price; a tasting's page says the wine and the bottle in two lines under its
  header (no Wine and Bottle cards), the critics once in its note, That session only with other wines.
- No stats boxes repeating the tabs (Bottles in cellar, Wines tasted, Wines): the Cellar tab says the cellar's value
  ("Cellar 12 · €3,400"). A wine's and a bottle's cellar cards are plain (no rack strip, no reds / whites split); a
  bottle's "What happened to it" only for the bottles that left other than drunk (gifted, sold, broken).
- **A bottle's page**: the bottle is a band at the foot of its wine's card, two lines: how many and where (its ⋯
  menu and the glass beside them), what it cost and what it's worth; the shelf strip only when its storage holds
  several bins. The Cellar tab marks the bottle's own line.
- **Map legends in columns**: one row of controls (the layers, the basemap, the full-size button as an icon), every
  appellation and vineyard in columns, a long name cut and whole on hover.
- **A producer's page**: its map takes the card's width, the legend carrying the producer's tastings and bottles by
  appellation and vineyard (no Top appellations nor vineyards list beside it; the list comes back when the map has
  nothing to draw). The lists it's on sit in its header card.
- **A wine's lists** sit in its header card too, only those naming this vintage, another vintage or the cuvée: a
  producer's lists stay on the producer's page (`/api/lists-of`).
- **A wine's style**: small tags under its appellation, nothing when there are none; the ⋯ menu's *Add its style*
  opens the picker there.
- **Settings in three tabs**: Settings, Maintenance, and **Needs attention**: what the quick checks find (wines entered twice, records pointing at nothing,
  a vintage under two appellations, market prices no longer refreshed, cellar wines
  without an LWIN, restaurants without coordinates), its count on the tab, each opening its Maintenance task with
  the preview run.
- **Keeping vintages together** (Settings › Maintenance): *Cuvées under several appellations* finds a vintage entered twice or left under an old name.
- Market prices: a wine WineLabs has no price for is marked so on its bottles and asked again a month later, not every
  night.
- Fixes: *Duplicate wines* missed duplicates whose disgorgement date was empty on one and unset on the other; names
  match "Premier" and "1er" ("Premier Grand Cru Classé" is an auction's "1er Grand Cru Classé"); the map outlines
  that crossed themselves (rounding) are repaired: their fill no longer draws inside out.
- Browser smoke tests (app/web/e2e, `npm run e2e`) in CI: the pages load, and the clicks go where they should.
- The server no longer logs "No response returned" for a page left while it loaded.

## v0.3.6

- **A bottle's page** says what it is in words ("3 bottles", "2 magnums", "1 bottle, finished") with its bottles
  beside the title as bottle ends in the region's colour (those gone faded), and where it sits: "In R19 · Wine room"
  and a mini shelf map of its storage group, each bin filled as far as it holds, its own highlighted (a bin opens
  the cellar's shelf map).
- **France's regions**: the Lyonnais is part of the Rhône (Coteaux du Lyonnais moves there, with its wines,
  producers and the live lists on it; migration 0008); the Rhône's outline reaches up to Lyon (Côte-Rôtie,
  Condrieu, Château-Grillet were outside it) and over the Gard's bank (Tavel, Lirac, Costières de Nîmes); the
  Beaujolais in its own violet, no longer Bourgogne's pink (unless you had changed it), its outline north of Lyon.
- **Security**: the app's pages no longer serve files outside the web build (an address with an encoded "../"
  could read any file the app could, its settings and your plug-ins' logins among them). *Fill a wine from a link*
  no longer fetches local addresses (this machine, the local network), nor follows a redirect to one.
- **Errors you can see**: a save or a load that fails now says why (Settings, a list's entries, a bottle taken out
  or put back, market prices, Maintenance's jobs, the Map page) instead of failing silently or staying on
  "Loading…"; Settings says "Saved" again after a save (it kept saying "Unsaved changes").
- **Fixes**: maps left before they finished loading no longer stay in memory; a list's search no longer shows an
  older, slower answer; photo previews are let go; the lieux-dits are asked again after a failure; a full-size
  map follows a window resized or a phone turned; exchange rates can no longer read as missing while a request
  values the cellar; the map store is read again after a rebuild or a map pack installed while the app runs, and
  a damaged pack leaves the store as it was.
- **Faster**: the lieux-dits looked up by an index and held once in memory (not twice), their search ready at
  startup; a shape's full detail found at once on a large store; Satellite looks only at a tile's edges for IGN's
  blank (most tiles), and falls back to Esri's photo when IGN fails.
- **Releases**: the image is built before the GitHub release is made (a failed image no longer leaves a release
  without it), :latest only for final versions, the MCP server's tests and the web check run first; the
  dependencies kept within their major versions; the schema checked on Postgres in CI, and every migration's
  downgrade tested (the one from the wishlist's move to a list didn't work).

## v0.3.5

- **The lists page**: the cards stack in columns, a short one no longer leaving a blank beside a tall one; the lists
  sorted by completion, name, number of entries or bottles in the cellar (remembered).
- A wine with a vineyard outline opens its map on the vineyard (with its neighbours around it), not the whole
  appellation; a small vineyard is never framed too close.
- Satellite asks for one photo per place: IGN's in France, Esri's elsewhere, both only at a border (it used to load
  Esri's under every one of IGN's).
- **Draw on the map you're looking at**: Draw outline (an appellation's, a vineyard's) and Draw vineyard (from a
  wine) work on the page's own map, made full size where you were, on the photos, the tools over it; the
  lieux-dits' outlines and names to draw along. The separate drawing dialog and new-vineyard page are gone.
- A map opened full size (⤢) keeps its view: the same map, not drawn again.
- Pages open their map full size by default (Settings › Appearance › Maps: *In the page* to keep it in the page).
- **Maps that stay put**: clicking a shape opens its card on the map (name, details, a link to its page), on a
  phone too, instead of going to its page; clicking a legend entry zooms to it and opens its card. The home map's
  regions open their card the same way.
- **Appellations, Vineyards and Lieux-dits** on every map and on the Map page: each filled, outline only or hidden.
- Vineyards in their region's colours, a shade darker than the appellations, with a darker outline (no longer a
  green per village).
- **Lieux-dits** have their own switch, next to Appellations and Vineyards: hiding the vineyards no longer hides them.
- Zoomed in to the lieux-dits, the appellations' and vineyards' fills fade so the lieux-dits read through them (a
  selected Savennières hid its own).

## v0.3.4

- **See a suggested lieu-dit before linking it**: in Maintenance's preview, *map* opens it among its neighbours and
  villages, the wine's appellation outlined.
- On Satellite, the appellations and vineyards are drawn light enough to see the vines under them. The Terrain
  background is gone (Plain and Satellite remain; a default of Terrain becomes Plain).
- **Champagne's lieux-dits**: 9,000 more, in the Marne, the Aube and the Aisne (Les Chétillons, La Côte Faron, Les
  Crayères…). INAO publishes no parcel plan for Champagne: its vines are its appellations' areas where OpenStreetMap
  (and the farmers' RPG declarations) have vineyards.
- A lieu-dit found whatever the plural: a cuvée "Les Chétillons" is the cadastre's "Chétillon"; a search without
  its article ("les chetillons").

## v0.3.3

- A clicked lieu-dit's card stays open while the pointer crosses others on the way to its button.
- Lieux-dits: a name the cadastre uses for several places apart in one village (a field name, "Grande Pièce") is as
  many lieux-dits, no longer one scattered over the village (the map pack's lieux-dits rebuilt).

## v0.3.2

- On a phone's full-size map, a lieu-dit's card sits above the page, no longer under the map's controls.
- The cadastre's unnamed places (what's left between the lieux-dits, some large) are no longer shown as lieux-dits.

## v0.3.1

- A full-size map on a phone keeps the bar and its menu above it; no more placeholder where the map was.

## v0.3.0

- **Lieux-dits**: the cadastre's named places among the vines (Loire, Burgundy, Beaujolais, Jura, Alsace, Bordeaux,
  Rhône), with their eligible appellations, on the map from close zoom. Hover one for its name and village, click it
  to make it the wine's vineyard; Settings › Maintenance › *Lieux-dits for your wines* finds the cuvées named after
  one ("Les Poyeux") and links them after your tick; the wine form's vineyard picker offers them too. A lieu-dit's
  page says how much of it is in AOC vines. Needs the map pack's new `lieu_dit` store.
- **Full-size maps**: ⤢ on a page's map fills the window, the page a column of cards over it (a sheet you scroll on
  a phone); Esc or *Back to the page* returns. Settings › Appearance › Maps can make it the default. The map credits
  now fold into an ⓘ.
- **Faster, cleaner maps**: the Plain map is drawn from OpenFreeMap's vector tiles in WineLib's own muted style (a
  light and a dark one, vineyards faintly tinted), drawn in about a second where it took two to three;
  OpenStreetMap France's tiles stay as the fallback. Satellite shows IGN's aerial photos in France (sharper and
  newer), Esri's elsewhere.
- **Lists from criteria**: a new list filled from your wines matching tags, colours, regions, grapes, vintages, in
  the cellar or tasted, your rating or words in the name, with how many match as you pick. Made once (they become
  its entries) or **live** (it keeps the criteria and shows whatever matches today: a wine tagged tomorrow joins it).
  Through Claude too: "make me a live list of my fresh Loire whites" (`create_list` with criteria, `find_wines`).
- **Style tags**: a wine's style in a few words (fresh, mineral, full-bodied, for ageing… or your own), set on the
  wine or picked in a tasting; the wine page gathers them (×3 when three tastings found it), the cellar and *What
  should I open?* filter by them ("something fresh tonight"), and the cellar's search finds them. The tasting's
  own tags (Dinner, corked) stay apart: they're the occasion, these are the wine.
- **What happened to a bottle**: gifted, sold (and for how much), broken or otherwise, not only drunk. "Take some
  out" on a bottle's page takes them off the count, with a date and a note; the bottle page tells its story (drunk,
  gifted...), and each can be undone.
- **From a label's photo to WineLib, through your assistant**: the MCP server adds wines, tastings and bottles after
  your yes (`add_wine`, `add_tasting`, `add_bottle`). Share a label's picture with Claude and say what to log: it
  reads the label, matches the producer, appellation and place to yours, shows what it will add and waits for you.
- **Find in the lists**: a list, a wine or a note across every list (the matching bottle ends stay bright), and in a
  list its entries by name, note, appellation or region.
- **Faster maps**: every map opens where it's going and draws its outlines without waiting for the background's
  tiles; the home page's map opens on the region of your latest tasting.
- The producer page shows its lists once; the wines' legend wraps on a phone; the wine list's From stays in its card.

## v0.2.0

Lists to taste through, a new home page, a wine list to print and your tastings as stickers for a story.

- **Lists, a treasure hunt**: wines to find and taste (a critic's top 100, Noble Rot's wines of the decade, the 1855
  classification, your wishlist). An entry is a wine, a cuvée (any vintage) or a producer, mixed, and ticks itself
  once you've tasted it. Each list is a mosaic of bottle ends that fills in, in its regions' colours, as you go:
  hover one for the wine, sort them all (the list's order, by note, tasted first, by region). Grey out what you've
  tasted or own; sort a list by its notes (ranks, tiers). The wishlist is one of them (☆ Wishlist on a wine's page).
- **On the wine and producer pages**: the lists naming them, and beside each vintage the critic's score as a pill
  and a mark when it's on a list.
- **A new home page**: the map of the regions you drink, your latest tastings, the past year in one line of colours,
  what to open tonight (the bottles your lists are waiting for first, then those to drink soon) and your latest
  purchases as the cellar's racks, with their prices and where they were bought.
- **A wine list to print**: the cellar, a selection or your bottles from a list, laid out like a restaurant's (by
  colour and region, a cuvée's vintages on one line, no prices), to print or save as a PDF; a whole list as a
  checklist.
- **Share a tasting**: a tasting note or a whole session as a sticker for your Instagram story (transparent, with
  white or dark text, or a card), framed like the journal's cards.
- **Fill a wine from a link**: a shop's or Vivino's page fills the new wine's fields.
- **Installable on a phone** (Add to Home Screen).
- **An MCP server** (app/mcp_server): Claude or another assistant reads your cellar, journal and lists, and makes
  lists for you ("every wine I drank on 3 October", "every note that says wow") once you've said yes.
- The tasting page draws its wines as bottle ends; the lists page loads in a few queries, not one per entry.
- Upgrading: the database is migrated on start (lists, the wishlist moved into them). Back it up first, as always.

## v0.1.0

The first public release: your wine cellar and tasting journal, on maps, running on your own computer.

- **Maps**: every appellation of France (INAO), the EU, the US and Australia outlined, Burgundy's premiers crus,
  regions in their colours; your cellar and tastings on them. Draw or import an outline the map doesn't have.
  The outlines come as a map pack, downloaded from Settings › Maintenance.
- **Cellar**: each storage place as a wine rack (a bottle end per bottle, in its region's colour, the wine's colour
  as the cork), a shelf map bin by bin, a list, a vintage chart, market prices and their changes.
- **Tasting journal**: tastings by occasion with notes, ratings, photos and places; every wine in one line of
  region colours; trends.
- **Summary**: your best-scored wines, the places you go back to, the busiest evening; breakdowns by region,
  colour, producer, appellation, grape and vintage.
- **Grapes**: 635 grapes with colour, origin and parents (VIVC), a family network and each grape's family tree.
- **A complete reference** on the first start: 129 regions, 2,900 appellations, 635 grapes, 2,458 producers.
- **Imports** from CellarTracker, Vivino or a spreadsheet; critics' scores from a CSV; **export** of everything.
- **⌘K search**, light and dark themes in nine palettes, a phone layout.
- **Install**: Docker (`docker compose up -d`, image `ghcr.io/maxlmn/winelib`) or Python (`python run.py`).
