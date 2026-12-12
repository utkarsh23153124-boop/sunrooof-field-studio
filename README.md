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

### On-site capture standard

1. Work in millimetres. Choose a reference wall and identify its start corner. Store the two offsets to a fixture centre, or to the centreline endpoints for a run. Taps are provisional until someone measures the offsets.
2. Select or drag a beam, duct or other object to see the four calculated plan gaps. Each guide follows the drawing's horizontal or vertical centreline to the first surveyed wall face. An open direction has no intersecting surveyed face. The guides relate to the geometry entered so far.
3. For a run spanning several wall segments, choose **Length → Tap two ends**. Enter the width or diameter, tap the centreline ends and confirm their along/across offsets. Capture a separate wall face the same way under Boundary. It stays open in the editable plan and DXF.
4. A fan, detector or sprinkler can be recorded by centre alone. Leave its diameter blank and complete it on site or during review. Mark estimated geometry **Approximate size or position**. The handoff retains these checks.
5. Measure slab to duct underside as well as its plan width or diameter. Use the same floor datum for slab heights, including a local slab reading wherever the level changes. The Sunrooof top is 50 mm below duct underside. For one common installation plane, the lowest measured duct governs. Room handoff and catalogue preview use the captured heights. Horizontal product gaps follow the planner rules.
6. Record each ceiling or shed level as its own named outline. Enter the floor-to-underside and floor-to-local-slab/shed readings where available. For a curved edge record its two endpoints and signed perpendicular midpoint offset, splitting an S-curve into measured circular segments. Use a separate segment where the direction of curvature changes.

To preview catalogue products inside the local field app, run the following with the path to the private planner checkout. This serves the field app and required planner files on the loopback interface.

```sh
python3 serve.py --planner /path/to/Sunrooof-planner --port 5098
```
