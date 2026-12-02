#!/bin/sh
# Regenerates build/styles.out.js. Pass the folder holding the cloned source repos.
SRC=${1:-../src}
node build/extract_styles.js \
  --bjcp2021 "$SRC/bjcp-styleview/styles.json" \
  --bjcp2015 "$SRC/bjcp-guidelines-2015/styleguide.xml" \
  --bjcp2008 "$SRC/brewtarget/data/DefaultContent001-OriginalDefaultData.xml" \
  --ba2026 build/sources/ba_2026_vitals.txt \
  --types build/sources/bjcp_types.txt > build/styles.out.js
