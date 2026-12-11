# Sunrooof Field Studio

Draw a measured room on site and export its editable geometry to DXF. The standalone app runs in a browser and saves rooms in local browser storage.

## Run locally

From this directory, run the following command and open [Field Studio](http://127.0.0.1:5081/).

```sh
python3 -m http.server 5081 --bind 127.0.0.1
```

Draw each wall in the intended direction and enter its measured length. Snap the last wall to the first point to calculate the closing length. For a door, enter the width, tap its wall, then set the distance from either end. Use the object palette for columns, beams, ducts, pipes and ceiling features. Enter measured depths and drops where applicable. Use **DXF** to download the plan or **Print** for a paper copy.

Local storage is specific to the browser and site address. Export your drawing before clearing browser data.

A length edit on a room created with **Rectangular room** also updates the opposite side. Individually measured walls retain their own lengths. Straight wall crossings and overlaps are checked during drawing. Curved walls use a measured chord and midpoint rise. Openings and site objects currently need a straight reference wall.

Run the regression checks with Node.js 22.7 or newer.

```sh
node --test test/survey.test.mjs
```

## Optional planner integration

The public app includes field capture and CAD export. A private installation with the existing Sunrooof planner can also enable rectangular-room placement previews. Set `data-planner-root="/planner/"` on the HTML root element to the same-origin directory containing the planner's `src/engine.js`, `src/quote.js`, `data/catalog.json` and `data/rules.json`. Include the trailing slash.
