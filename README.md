# BJCP Style Finder | AppADay 209

**Live:** https://augustineiacopelli.github.io/appaday-209-bjcp-style-finder/
**Portfolio:** https://augustineiacopelli.github.io/appaday/

Enter the numbers for a beer and BJCP Style Finder checks them against every style in four guidelines as you type: the current BJCP 2021 beer guide (the default), the earlier BJCP 2015 and 2008 editions, and the Brewers Association 2026 guide behind GABF and the World Beer Cup. It answers two questions a brewer or judge actually asks: which style does this batch fit, and how does it stack up against the style it was entered in.

## Features

**Find mode.** Type any of OG, FG, IBU, SRM and ABV. Styles that fit every stat you entered come first, sorted by how close you sit to the middle of each range. A Close list follows with up to 15 styles that hit at least one stat and miss the rest by no more than half a range, each miss named with its gap ("SRM 1.0 under"). Styles whose numbers vary by type sit in a collapsed Stats vary section and are never scored.

**Four guidelines.** A Guidelines picker switches between BJCP 2021 (123 entries including the seven Specialty IPA types), BA 2026 (168 styles grouped by origin and family), BJCP 2015 (120 entries including its Specialty IPA and Kellerbier types) and BJCP 2008 (80 styles). The category chips, style list and links follow the guide. Under the results, In the other guidelines shows what fits or comes closest in each of the other three, with one tap to switch.

**Judge mode.** Pick any style from a searchable list and get a verdict headline (to style, just outside, or out of style) with a range bar for all five stats.

**Range bars.** Each bar shows the style's range as a band on a track padded a quarter of the range on each side, your value as a marker, and a labeled status chip, so color is never the only signal. The SRM band is drawn in beer color and the SRM marker is filled with your beer's color.

**ABV from gravity.** With OG and FG entered, ABV is calculated as (OG minus FG) times 131.25 and the field locks with a calculated tag. Tap the tag to type your own ABV, tap again to go back.

**Gravity shorthand.** OG and FG accept 1.052, 1052, or 52, and the hint shows how the entry was read.

**Category filter, saved batches, sharing.** A chip row narrows everything to one BJCP category. Save batch keeps named batches on the device, and the gear opens them to load, rename, or delete (two taps). The URL carries the current numbers, category, mode, and style, so Share sends a link that opens exactly what you see, with a copy fallback when the share sheet is not available.

Every style links to its full entry: bjcp.org for 2021 and 2015, legacy.bjcp.org for 2008, and its anchor on the Brewers Association guidelines page for BA 2026.

## Matching rules

A stat is in range when it sits inside the published range, ends included. A miss is measured as the gap to the nearer bound divided by the range width, and counts as just outside at 0.5 or less. Statistics not entered are not scored at all, so an IBU and SRM entry is judged on those two stats only. A statistic a guide publishes no range for (the BA gives no FG for Eisbock, for example) is skipped for that style. Open ended BA ranges such as SRM 40 and up count anything above the lower bound as in range, and a miss below is measured against half the lower bound. Fits are ranked by how many of your numbers were checked, then by closeness to the middle of each range.

## Data

`build/extract_styles.js` builds the `GUIDE_DATA` table embedded in `index.html`, and `build/assemble.js` writes it with `build/core.part.js` (the pure scoring logic) into the `<script id="core">` block. `build/run_extract.sh` runs the extractor against a folder of cloned sources. Only codes, names, categories, and vital statistics are copied, never description text.

| Guide | Source | Notes |
| --- | --- | --- |
| BJCP 2021 | `styles.json` from [ascholer/bjcp-styleview](https://github.com/ascholer/bjcp-styleview), the JSON linked from the [BJCP style center](https://www.bjcp.org/stylecenter.php) | Kolsch and Marzen umlauts and the IPA category name restored. 21B (the JSON holds Brut IPA numbers there) and 27A Kellerbier (same as base style) vary. The seven Specialty IPA types come from `build/sources/bjcp_types.txt`, checked against bjcp.org. |
| BJCP 2015 | `styleguide.xml` from [meanphil/bjcp-guidelines-2015](https://github.com/meanphil/bjcp-guidelines-2015), the XML linked from the style center | Specialty IPA types read from the XML. Pale and Amber Kellerbier added from `bjcp_types.txt`, since the XML carries only the Amber numbers under 7C. |
| BJCP 2008 | BeerXML style table in [Brewtarget](https://github.com/Brewtarget/brewtarget) (`data/DefaultContent001-OriginalDefaultData.xml`) | Beer categories 1 to 23 only. Spot checked against legacy.bjcp.org (categories 10 and 16). Accented names restored. |
| BA 2026 | `build/sources/ba_2026_vitals.txt`, read on 2026-12-02 from the [Brewers Association guidelines page](https://www.brewersassociation.org/edu/brewers-association-beer-style-guidelines/) | 168 styles with page anchors. Fruit, pumpkin, honey, session and experimental IPA catch-alls are listed as varies because their ranges take in nearly any beer. |

Historical beers in BJCP 2015 and 2021 all live under 27A on bjcp.org, so the app shows them as category 27 and links to that path. BJCP codes are reused with different meanings across editions (14B is American IPA in 2008 and Scottish Heavy in 2021), so switching guides clears the judged style unless the same style exists in both.

BJCP vital statistics are copyright BJCP, Inc., used for judge training and reference. Vital statistics from the 2026 Brewers Association Beer Style Guidelines, used with permission of Brewers Association.

The BA guide is revised every year, so refresh `ba_2026_vitals.txt` when the 2027 edition appears. Not included: the BJCP 2004 beer guide (superseded twice and no machine readable copy found), and the BJCP mead (2026) and cider (2025) guides, which describe sweetness, strength and carbonation rather than per style IBU and SRM ranges.

## Tests

```
node test.js
```

`test.js` pulls the `<script id="core">` block out of `index.html` and runs it in a Node vm with no DOM. It checks that 1A midpoints land in fits, that an IBU one point past the 1A maximum moves 1A to close with a single near miss at distance 0.25, that an IBU plus SRM entry scores only those two stats, that 21B only ever appears in varies, that empty input returns empty results, and that calcAbv(1.050, 1.010) is 5.3 while an inverted pair returns null. Seven more checks cover the other guides: each loads with its expected count, the 2021 Black IPA type is scored and linked, BA SRM 40 and up treats 60 as in range and 35 as just outside, an unpublished BA statistic is skipped rather than missed, BA catch-alls stay in varies, 2008 14B is American IPA with its legacy link, and the 2015 Kellerbier and historical links resolve. 13 checks in all.

## Stack

One `index.html` with inline CSS and vanilla JavaScript. Google Fonts (Bitter, IBM Plex Sans, IBM Plex Mono) and the portfolio's shared save.js are the only external loads. localStorage keys: `appaday-209-last`, `appaday-209-batches`.

Category: Utility Tools (U). Part of [AppADay](https://augustineiacopelli.github.io/appaday/), one complete web app shipped every day.
