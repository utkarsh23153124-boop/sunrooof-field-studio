# Sunrooof Field Studio

Draw a measured room on site and export its editable geometry to DXF. The standalone app runs in a browser and saves rooms in local browser storage.

## Run locally

From this directory, run the following command and open [Field Studio](http://127.0.0.1:5081/).

```sh
python3 -m http.server 5081 --bind 127.0.0.1
```

Draw each wall in the intended direction and enter its measured length. Snap the last wall to the first point to calculate the closing length. For a door, enter the width, tap its wall, then set the distance from either end. Use the object palette for columns, beams, ducts, pipes and ceiling features. Enter measured depths and drops where applicable. Use **DXF** to download the plan or **Print** for a paper copy.

Local storage is specific to the browser and site address. Export your drawing before clearing browser data.

A length edit on a room created with **Rectangular room** also updates the opposite side. Individually measured walls retain their own lengths. Boundary checks include lines and circular arcs. Regular openings and wall-mounted objects use straight reference walls.

## Field measurements

- Swipe in the general wall direction and enter the measured length. The default direction snaps to horizontal or vertical. For a tilted edge choose a measured angle or enter signed horizontal and vertical offsets.
- For a rectangular room with rounded corners, enter the overall inside dimensions and open **Rounded corners**. Each quarter-round takes its own inside radius. Where two straight faces meet at 90°, their tangent setback from the imaginary sharp corner equals the radius.
- For a circular wall up to a semicircle, measure the straight chord between the two ends and the perpendicular gap from its midpoint to the curved face. Alternatively enter a known inside radius, chord and side. The app calculates the complementary measurement.
- Use **Measured outline** for turning ducts, stepped beams and irregular ceiling areas. Enter perimeter corners in order as along/across offsets from one reference edge. Each outline has straight segments and one set of vertical readings. For a change of level, capture a separate portion. The object register includes the calculated shortest plan gap to the closest curved wall.
- For repeated parallel girders or columns, select **Object measurements → Repeat measured object** and enter the measured clear gaps in order. Copies keep their own measurements and can be edited individually.
- **Wall measurements → Check distance between corners** compares an independent tape reading with the drawing. A beam can also carry a measured floor-to-underside height alongside its drop from the slab. Differences stay visible. The readings remain editable in the room file.


Run the regression checks with Node.js 22.7 or newer.

```sh
node --test test/*.mjs
```

## Optional planner integration

The public app includes field capture and CAD export. A private installation with the existing Sunrooof planner can also enable rectangular-room placement previews. Set `data-planner-root="/planner/"` on the HTML root element to the same-origin directory containing the planner's `src/engine.js`, `src/quote.js`, `data/catalog.json` and `data/rules.json`. Include the trailing slash.

## On site and at handoff

Open the standalone app over HTTPS or localhost while connected. Wait for **Offline ready** before leaving coverage. The room editor then opens again on the same browser and address offline. The optional private planner needs its own connection.

Use **Site details** for the site name and measured floor-to-slab height. **Room handoff** lists missing heights, open boundaries and object positions needing confirmation. Tap an item to return to the measurement. Pending items also appear on the DXF and printout. A calculated closing wall is labelled in the drawing.

For a designer using ZWCAD, download the **DXF**. For a colleague who will continue the survey in Field Studio, use **Save editable room file**. On their device, **Room handoff → Open room file as a copy** restores that room, with its measurements and site details, under a separate local record. Save one file per room. Browser storage and offline cache are device-specific.
