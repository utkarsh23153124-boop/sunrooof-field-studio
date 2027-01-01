# Sunrooof Field Studio

Draw a measured room on site and export its editable geometry to DXF. The standalone app runs in a browser and saves rooms in local browser storage.

## Measuring in SUNROOOF placement

Open **Measure** next to **3D** or press **M**. These are 2D plan dimensions. Check heights and drops separately in the survey.

- Pick two points for a distance, or enable **Chain** for a running total. Turn off **Snap** for free points or use **Enter exact point** for coordinates from the original plan’s upper left.
- Use **Gap** between outlines. **Edges only** restricts the result to the two edges you tap. Enable **Panels** for internal panel boundaries.
- For **Angle**, pick the vertex second. For **Area**, follow the perimeter in order. The closing edge is automatic.
- Use **Keep** to compare readings. Download the CSV before changing layouts or leaving placement. On a placed layout, tick **Include kept readings in PDF & CAD** before exporting. Draft readings last only until Measure closes.
- Add an **Alignment guide** through a point or the midpoint of two points. Guides help snap frames and marked areas until you leave placement.
- In **Move & align**, choose a reference and the frames to move. Enter offsets or use a measured A → B displacement. Equal gaps keep the two outer frames fixed. Review the preview and use **Apply**.

## Cloud rooms

Use **Sign in** on the deployed HTTPS site. On first use, enter an approved email and choose **Email me a sign-in link**. Open the link on the device that needs access. Under **Cloud rooms**, set a Field Studio password to sign in on other devices. The Supabase dashboard has separate credentials.

Guest work stays local. **Copy a room from this device** creates a cloud copy of a guest drawing in the signed-in workspace. Subsequent edits to the guest original stay separate. Signed-in room edits and the last valid SUNROOOF placement save first on the device, then upload after a short delay. Cloud data contains measurements and placement parameters. Generate the PDF and DXF on demand. Keep offline devices signed in, reconnect and wait for **Synced** before switching devices. The active survey checks for a newer cloud revision on load, resume, reconnect, room changes and **Refresh**. An idle, clean survey can update automatically. **Update** means a newer drawing is available. Open **Cloud rooms → Open latest**, then select **SUNROOOF** to review it. Reopening the same revision keeps the local undo history.

Online PDF, CAD and in-app print actions check the active cloud revision again before exporting. Signed-in offline exports carry an unverified draft label. JSON backups remain available for local recovery. Clear in Mark area mode saves an empty selection. Use **Undo clear** during the same session to restore it.

If any upload is blocked, use the per-room backup option before confirming removal of device copies at sign-out. A damaged room stays on the device while healthy rooms continue uploading. Offline sign-out removes the local session only.

**Conflict → Keep both versions** saves the device version as another room. **History** can copy any of up to five earlier synced revisions. This rolling history does not replace external backups. Export important final drafts separately. Sign out on shared devices after all edits sync. Browser storage is device-specific and may be cleared by the OS.

### Supabase operations

Follow the [security rollout and recovery guide](SECURITY-OPERATIONS.md) before deploying. Apply all migrations in `supabase/migrations` in filename order, including `20261231000000_revision_reviews.sql`, and enable authenticator MFA for admins. New staff need an explicit company slug such as `sunrooof`. Verify online before working offline and reconnect within 24 hours. Device privacy and private guest sessions are available from Sign in. Skip photos & video hides reminders. Pause site uploads in Cloud rooms to hold pending files.

The reviewed schema in `supabase/migrations` targets a dedicated project and restricts new Auth accounts to enabled staff. The initial admin is provisioned separately. Only the dashboard operator can edit staff. Use lowercase verified work emails with roles `admin`, `surveyor` or `designer`. Configure custom SMTP before onboarding staff outside the Supabase organization. To assign a room via the SQL editor, set `designer` to an enabled designer email and set `revision = revision + 1, mutation = gen_random_uuid()` in the same update, filtering on room ID and expected revision. Owners and assigned designers can edit their rooms. Verified admins see rooms in their company. Revoking access prevents future cloud reads but cannot erase an offline copy.

The browser bundle uses the public key and the unmodified MIT-licensed Supabase JS 2.121.0 UMD distribution. Never add server keys to this repository. The service worker caches only the static app. Keep Auth's Site URL set to the production origin.

## Run locally

From this directory, run the following command and open [Field Studio](http://localhost:5098/field/).

```sh
python3 serve.py --port 5098
```

Draw each wall in the intended direction and enter its measured length. Snap the last wall to the first point to calculate the closing length.

- Enter the opening width and height. For windows, also enter the sill height or the gap above the window. For wall cutouts, measure down to the top of the cutout. Tap the wall and fill in either corner gap.
- For columns, partitions and wardrobes, check the floor-to-top height. Use **Full height** only when the object reaches the measured room height.
- For overhead items, enter one distance to the bottom from the floor or the slab. Include the outside diameter of a pipe or round duct, or the top-to-bottom thickness of a rectangular duct. Use the plan to set the start and wall gap. A full wall run needs only the wall gap.
- For an outlet below a duct, enter the extra drop. Enter 0 for a flush outlet. Check the position of each outlet and sprinkler on site.
- Open **Finish survey** to fix missing readings. Required checks block placement, print and CAD export. Confirm the site inventory and clear remaining checks before exporting a SUNROOOF layout or quoting. You can still save a room file while measuring.

Local storage is specific to the browser and site address. Export your drawing before clearing browser data.

Tap a wall line or its measurement in **Draw wall** or **Select** to correct it. Enter the new length and press Enter or choose **Update wall**. For walls measured by offsets, correct the two distances instead.

A length edit on a room created with **Rectangular room** also updates the opposite side. Individually measured walls retain their own lengths. Boundary checks include lines and circular arcs. Regular openings and wall-mounted objects use straight reference walls.

## Using a phone

On the local Wi-Fi, serve the measurement app with `python3 serve.py --bind <Mac-Wi-Fi-IP> --port 5098` and open `http://<Mac-Wi-Fi-IP>:5098/field/` on the phone. Keep the Mac running during this trial. Each browser and address has its own saved rooms. Use the editable room file in Room handoff to move a survey between devices.

For home-screen installation and offline reopening on phones, serve the standalone app files from one stable HTTPS address. Keep the manifest, icons, service worker and JavaScript beside the index page. Open the app while online and wait for **Offline ready**. On iPhone use the browser’s Add to Home Screen action, then open the installed app once while connected. On Android use the browser’s install action when offered.

While placing a standard footprint, tap a wall-gap number to type its measured distance. A full-wall run moves across its reference wall. A door slides along its host wall. Two-end runs and measured outlines use their endpoint and corner editors. On a phone, use **Size, height & position** below the plan to adjust other measurements, then tap **Done**.

### Edit, fit and cut

Tap an object in either drawing mode to edit its measurements. Tap a blank area to clear an unchanged selection. Save or cancel any changes before switching objects.

- Use **Full wall** to follow the room as you drag a straight beam, pipe or duct. Where a straight end wall slopes, the preview shows the centre length and both edge lengths. Use two measured ends if the width straddles a step or curved boundary.
- Type a length or drag an end handle to lock the length. Tap **Auto-fit** to follow the walls again. Check widths and beam drop against the site.
- On a straight run choose **Cut / split**. Enter a distance from the indicated end, pick a point on the plan or select a crossing object. Keep both pieces or just one side. A picked point is approximate until measured. Move an attached outlet, sprinkler or branch before cutting through it.
- Room files with fitted end profiles require a version 10 reader. Older room files still open.

## Field team pilot

**Sketch first** lets you start at any corner. Swipe once for each connected wall. Use Auto, Straight or Tilted. If the opposite wall should line up, swipe back to the first corner’s line. Tap **Close room** to calculate the last side. Tap a length to replace a rough value. Check that the assumed alignments match the site.

After one straight wall, choose an object and drag across its footprint. Swipe along a wall for an opening. For a pipe or duct, enter its width or diameter and tap the turns. **Done** saves the route. Use the shared height option only when every listed section is at the same level. A sketched footprint can follow a resized wall until you edit or measure the object.

For unknown details, tap **+ Mark**, place numbered pins and tap **Done** to leave the tool. Pins have no assumed size. Use **Finish → Site marks** or tap a pin to review it. A real obstacle needs a measured object before you clear its pin. Keep unfinished surveys as editable drafts. Files with marks or sketches need a version 7 compatible reader.

On phones, pinch with two fingers to zoom and move the plan. Tap a wall length to edit it. Metric inputs open the decimal keypad. For mixed units, enable **Layers → Full keyboard** or select **ft + in**. Tap **Fit** to reset the view.

When placing or moving an object, watch for alignment guides. Hold **Alt** while placing or turn off **Snap to edges & centres** under **Layers** to bypass suggestions. The gaps follow the final snapped position. Check them against the site and edit any that differ. Save confirms the displayed position. **Copy size & height** starts a new placement with the same dimensions and levels. Confirm that these readings apply in the new position. **Rotate 90°** turns a rectangular object about its centre when there is space. Select **Edit details** to change or remove a saved object.

1. Under **Room settings** select the survey area. Mark an unfinished section as **Partial measurement**. For a single straight wall, use **Draw front view**. Choose the raw or finished floor, measure from the marked wall start and add boxes or pipe endpoints. Record any missing measurements in the pending field.
2. While placing an object, check the four gaps and the wall number beside each one. On a sloping boundary, a gap on the centreline can differ from the nearest corner clearance. Check the closest edge separately. Use **Flip side** or **Reverse run** if the arrows point the wrong way. Confirm actual tape distances before saving.
3. For **AC pipe**, enter size and height once and choose **Draw on plan**. For other pipes, AC ducts, channels or cable trays choose **Draw with bends**. Tap the start and each new direction, or drag a stroke. Measure straight to the near edge of the next run, between facing edges, then from the last edge to the end. Use the straight sides as references, extended past the curves. A turn adds an estimated 90° bend. Use **Same** to repeat a gap, or drag to an aligned wall to attach the end. Tap a distance to correct it. Verify **Check start** before handoff. **Done** saves the whole route in one undo step.

   **Duct / pipe route** also supports entering a whole run by numbers. **More route options → Use centre measurements** accepts older centre readings. Switch off auto bends for measured straight sections and inside radii. **To wall** keeps the end attached through edits. Type a length to detach it. For a straight duct or pipe, choose **Continue as route** to add connected lengths, turns, branches or width changes. **Repeat** copies eligible objects at measured gaps. **Stair details** supports equal treads. Use **Room settings → Ceiling levels** to record different measured areas with the same floor reference.
4. Use **Room settings → Shared walls** when both rooms share a straight wall of the same length. The adjoining room starts with mirrored openings. Changes to the rooms are independent. Check both rooms after edits and save both editable files.
5. Run **Finish survey → Confirm site inventory** against the room in person, including categories with zero objects. Edits can invalidate the check. Resolve outstanding items before using a drawing for decisions. Save an editable room backup and a DXF. Reopen the backup to check it. A draft can still be exported for review.

See [pilot release checks](PILOT.md) for packaging, device tests and rollback.

## Field measurements

- Swipe in the general wall direction and enter the measured length. The default direction snaps to horizontal or vertical. For a tilted edge choose a measured angle or choose left or right and up or down, then enter both distances as positive readings.
- For a rectangular room with rounded corners, enter the overall inside dimensions and open **Rounded corners**. Each quarter-round takes its own inside radius. Where two straight faces meet at 90°, their tangent setback from the imaginary sharp corner equals the radius.
- For a circular wall up to a semicircle, measure the straight chord between the two ends and the perpendicular gap from its midpoint to the curved face. Alternatively enter a known inside radius, chord and side. The app calculates the complementary measurement.
- Use **Custom shape** for turning ducts, stepped beams and irregular ceiling areas. Tap the first corner, then enter each straight side’s direction on the plan and its measured length. The app shows the closing distance. Tapping the first corner fills the wall distances. You can adjust either before saving. Use **Distances from a wall** for surveyed corner positions and curved sides. Each outline has one set of vertical readings. For a change of level, capture a separate portion. The object register includes the calculated shortest plan gap to the closest curved wall.
- For repeated parallel girders or columns, select **Object measurements → Repeat measured object** and enter the measured clear gaps in order. Copies keep their own measurements and can be edited individually.
- **Wall measurements → Check distance between corners** compares an independent tape reading with the drawing. A beam can also carry a measured floor-to-underside height alongside its drop from the slab. Differences stay visible. The readings remain editable in the room file.


## Local checks before a direct push

Use Node.js 26 with npm and Chrome or Chromium. The tested local patch is pinned in `.nvmrc`. Set `CHROME_PATH` if Chrome is outside the standard install directories.

```sh
npm ci --ignore-scripts
npm ci --prefix ops --ignore-scripts
npm run check:push
```

Use `npm test` for app tests alone. `npm run check` also compares the shipped browser libraries with the locked packages, runs the four migrations and access checks in disposable local PostgreSQL and builds the offline app. `npm run check:push` adds a fresh Chrome profile on loopback for measurement validation, mixed units, kitchen wall references and a WebGL check after an offline reload. No cloud login or remote database is required. If `FIELD_BACKUP_ROOT` is set, this command also verifies the newest local backup. See [operations](SECURITY-OPERATIONS.md).

For a new checkout, run `npm run hooks:install` once if the clone has no other hooks. This sets `core.hooksPath` in the local repository. The pre-push hook checks each outgoing branch tip in a temporary directory with the npm cache offline. Include all new files and the updated lockfiles in your commit. A missing file or failed check stops the push. If the npm cache is empty, repeat both install commands above before pushing. The hook requires Git, tar, Node and npm on the local PATH and Chrome for the browser checks. It also recognizes a local runtime installed under `ops/.runtime/node_modules/node-*/bin`.

Push directly to `main` after the local checks. This repository configures [Vercel Git deployment rules](https://vercel.com/docs/project-configuration/git-configuration#git.deploymentenabled) for `main` only. The Vercel project should have `main` selected as production. The [Node runtime](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions) is set via `engines.node`. Git deployment does not apply Supabase migrations. Confirm production settings and migration state separately before cutover.

Three.js and the Supabase browser SDK are reproduced from `ops/package-lock.json` using `npm run vendor:build`. Update references in the worker, dev server and loader together when changing versions. The PDF module remains separately vendored.

## Public planner build

Run `node build.mjs` and serve `dist/` at the site root. Vercel builds the app from the repository. The static bundle includes geometry, rules, on-device exports and the quotation template. The price book stays outside the public bundle.

### Openings and quotations

Draw each wall through the door or window, then tap **Door** or **Window** and place it on the wall. A dashed door arc indicates a schematic swing. Tap the door and choose the actual hinge or sliding symbol. The opening width stays unchanged. For an existing split straight face, tap **Join W4 + W5** (numbers follow the drawing). Undo restores the two pieces. The app skips joins with linked walls, checks, measured elevations or references it cannot safely remap. Confirm the inventory after changing a wall.

Open **Sunrooof → Quotation** after resolving survey checks. For several marked areas, choose separate or combined billing. The selected room and its portions form one proposal. Fill in the client name and optionally the floor, address, remotes, courtesy, tax and installation settings. Use **Preview quotation → Print / Save PDF**. Customer fields live in the open dialog only. Recheck the selected layout when the survey changes.

The signed-in admin can load rates via the same-origin Vercel function. It checks the current Supabase user and enabled staff record with the caller's session. A private PRE file can also be selected directly. Never commit a price file or add it to the offline assets. Generate a release file outside the checkout with `node quote-pack.mjs /path/to/pre /private/path/field-prices.private.json`. Update the digest and sensitive production variable `FIELD_PRE_BOOK` (gzip then base64, no line wrapping) together. Run the private preview with `python3 serve.py --planner /path/to/pre --prices /private/path/field-prices.private.json` on loopback.

Use the rotate arrow next to the zoom controls to turn the drawing clockwise by 90°. Four taps return to the previous orientation. **Flip H** swaps left and right. **Flip V** swaps top and bottom. Tap the same button again to undo a flip. Both flips follow the screen even after rotation. With the drawing focused, press R or Shift+R to turn either way. Fit keeps the current orientation. The view is remembered per room on this device. Survey coordinates and CAD and PDF orientation stay unchanged.

Tap a distance on the plan, including after zooming. For a gap between two SUNROOOFs, choose which frame should move and enter the edge-to-edge distance. The other frame stays fixed. Only valid placements can be applied.

## On site and at handoff

Open the standalone app over HTTPS or localhost while connected. Wait for **Offline ready** before leaving coverage. The room editor then opens again on the same browser and address offline. The public build also caches layout tools and PDF generation.

Record a positive height for **each room**. Choose what you measured from the floor to (slab, false ceiling or tin shed). Enter this when adding a room or starting the first wall or rectangle. For an older draft, update **Room settings → Site details** before final handoff. A measured floor-to-slab height is needed to calculate an AC drop from the slab. Use the local slab level where it changes. **Finish survey** lists missing heights, open boundaries and object positions needing confirmation. The badge counts individual pending fields. Tap a row to correct that reading. Saving or cancelling returns you to the updated list. On long lists, filter by category, missing readings, positions, estimates or blocking checks. Use **Check diagonal** for an optional independent site reading. Once recorded, a mismatch needs correction. After resolving the checks, select **Confirm site inventory** and check the room in person, including groups showing zero objects. A later measurement change requires a new confirmation. Pending items also appear on the DXF and printout. A calculated closing wall is labelled in the drawing.

For a designer using ZWCAD, download the **DXF**. For a colleague who will continue the survey in Field Studio, use **Save editable room file**. On their device, **Finish survey → Open room file as a copy** restores that room, with its measurements and site details, under a separate local record. Save one file per room. Browser storage and offline cache are device-specific.

### Working with the CAD export

Open the **DXF** in model space at **1:1 in millimetres**. Use Zoom Extents to see the plan with object labels and survey notes. When inserting the drawing in another file, match the destination units and avoid non-uniform scaling. Changing the app's display units or zoom leaves CAD geometry unchanged.

- Measure to the inner line on `Field_Wall`. The second line on `Field_WallGraphic` is a drawing convention only. Freeze this layer to snap to measured faces without the illustrative outline. No wall thickness is assumed. Native dimensions reference wall endpoints and opening jambs. **CH** means the straight chord between the ends of a curve. The register also gives the rise and radius. Dimension labels round to 0.001 mm for display.
- Read the size and drop beside each object on the Field_Keys layer. CL means centreline, DIA means diameter and HT means height. To see all offsets, gaps and readings, use **INSERT** with the named block **FIELD_MEASUREMENTS** and pick a blank area beside the plan at scale 1. Avoid purging unused blocks before inserting it. Labels and the block capture the survey at export time. Export again after corrections in the app. **DRAFT** and **~** flag outstanding checks and approximate readings.
- Keep the named object layers for editing. For geometry alone, freeze the annotation layers `Field_Dimensions`, `Field_Keys`, `Field_Leaders`, `Field_Symbols`, `Field_Shading`, `Field_Ruling`, `Field_Headings` and `Field_FieldNotes`. A crosshair indicates a point location. Its symbol size is for readability. **Post DXF** puts the proposed panels on `Field_Sunrooof`.

### Kitchen EPT points and CAD

For a floor drain, island outlet or overhead point, open **EPT points → Floor** or **Ceiling**. Both plans look down from above. Select two straight, non-parallel walls that face the point. From each wall measure straight to the nearest edge. A gap of zero means the edge touches that wall. Enter the diameter for a circle. For a box, enter the width parallel to wall A and the depth across it. These marks sit flush. The IDs start with **F-** or **C-**. Each used surface also has a separate plan in **CAD drawings**.

For wall points and handoff, follow these steps.

1. In **EPT points**, face the selected straight wall from inside the room. Measure from the chosen left or right corner to the nearest edge, then from the floor or overhead reference to the nearest edge. Use these edge measurements for circles too. Enter the diameter for a round point or the width and height for a box.
2. Save each point. In **Finish survey**, check the counts for every wall against the site. A zero needs checking too. A named door can also generate a wall elevation. Manual wall fronts remain separate because they can use a different floor level.
3. Use **EPT points → CAD drawings** or **Finish survey → Room files**. **All drawings** downloads one DXF with the plan and elevations. **Download one drawing** gives a separate DXF for the plan or the chosen wall. The toolbar DXF button keeps the combined drawing. Incomplete surveys export as drafts.
4. Each standalone EPT elevation starts at the inside left corner on the floor. Match each point ID to its measurements beside the wall. The list includes flush gaps of 0 mm and any readings that have no clear space for a dimension line. Recheck any point marked CHECK before using the drawing.

### On-site capture standard

1. Work in millimetres. Choose a reference wall and identify its start corner. Store the two offsets to a fixture centre, or to the centreline endpoints for a run. Tap or drag to fill the offsets. Check the displayed values against the site, correct them if necessary and save once. For a drawn pipe or duct, **Edit start** adjusts the first two offsets before saving the route.
2. Select or drag a beam, duct or other object to see the four calculated plan gaps. Each guide follows the drawing's horizontal or vertical centreline to the first surveyed wall face. An open direction has no intersecting surveyed face. The guides relate to the geometry entered so far.
3. For a run spanning several wall segments, choose **Length → Tap two ends**. Enter the width or diameter, tap the centreline ends and confirm their along/across offsets. Capture a separate wall face the same way under Boundary. It stays open in the editable plan and DXF.
4. Enter the outside diameter and bottom height for a fan or detector. For a sprinkler, record its centre position and the height shown for its type. Mark estimates for site review before exporting the layout.
5. Measure slab to duct underside as well as its plan width or diameter. Use the same floor datum for slab heights, including a local slab reading wherever the level changes. The Sunrooof top is 50 mm below duct underside. For one common installation plane, the lowest measured duct governs. Room handoff and catalogue preview use the captured heights. Horizontal product gaps follow the planner rules.
6. Record each ceiling or shed level as its own named outline. Enter the floor-to-underside and floor-to-local-slab/shed readings where available. For a curved edge record its two endpoints and signed perpendicular midpoint offset, splitting an S-curve into measured circular segments. Use a separate segment where the direction of curvature changes.

To preview catalogue products inside the local field app, run the following with the path to the private planner checkout. This serves the field app and required planner files on the loopback interface.

```sh
python3 serve.py --planner /path/to/Sunrooof-planner --port 5098
```


### Layouts for the measured room

Open `/field/?demo=sunrooof` on the local planner server for an isolated example. In a closed measured room, tap **Sunrooof** beside Finish. **Auto fit** searches the room. Compare up to three distinct layouts per design and crossing choice using the small plan previews.

- **By size** accepts the space available from left to right and top to bottom. The list includes the outer frame and shows the largest matching sizes first. A curved arrow marks a rotated fit. Expand **Search by code or design** to filter further.
- **By grid** lets you tap the last cell of a rectangle to choose columns and rows. Pick one of the matching designs.
- **Mark area** fits products inside a boundary you draw.

For a size or grid, tap an empty spot to place the preview or choose **Place here**. **Back to sizes** or **Back to grid** returns to the same choices without placing the preview. Use **+ Add frame** for another frame of the same family and finish. Drag to move, rotate 90° or set a wall gap. When frames overlap, tap the overlap to select the frame underneath. Check the frame number before choosing **Delete frame**. A red preview must be corrected or cancelled before saving or exporting.

Use **+ Mark next area** to draw another boundary. Tap **Resize** beside the area number or tap **Mark area** again to enter exact dimensions. Resizing one area in a multi-area layout checks for a fit inside that area and keeps the others in place. If the outline turns red, enlarge the area, move it or choose **Cancel resize** to restore the previous layout.

Tap a frame or a marked boundary and check the selection label before using **Copy**, **Paste** or **Delete**. Ctrl/Cmd+C and Ctrl/Cmd+V, Delete and Backspace work on the drawing. Paste checks space and clearances in this room. Deleting the last frame of a marked area removes that mark too. Use Undo to restore it. Approved layouts stay read-only.

**Set an exact wall gap** shows the four distances from the selected frame to the walls. Type directly into a side, check the dashed preview, then press **Update** or Enter. You can set two sides before updating. The opposite gaps change automatically. The wall numbers follow the drawing when you turn or flip it. **Rotate 90°** or **R** turns the frame. Confirm a new or rotated frame with **Place here**.

You can also **tap a gap** on the plan, or an underlined mark or object distance in the readings. The unit dropdown in that dialog converts the current value for this edit only. If the mark is too small, resize it or choose a gap in the displayed range. The outer frame size stays fixed. Inside **Centre & gaps**, use **Preview** and then **Apply**. Diagonal checks, vertical clearances and approved layouts stay read-only.

When a beam or another object sits between the frame and a wall, the wall number and the object name identify two separate gaps. Tap either label to set that distance. On a crowded drawing, use the wall fields and the blue object button just below them.

**Centre & gaps** starts at **Room walls**. Choose **Nearest** to use nearby edges like beams. Drag a + point or select it and tap the plan. Choose Horizontal, Vertical or Both to balance opposite gaps, or select a side and enter an exact gap. Choose All together to keep spacing between portions. Apply saves the positions. Custom points are temporary.

Choose **Facing** in **Align centre with** to line up with the midpoint of a door, window or opening while keeping the distance to its wall. **Under** (or **Centre directly under** in rooms without openings) targets the middle of a straight measured beam or duct. Select Allow below beams for a beam. The usual room, mark, clearance and finished height checks still apply. Lowered layouts need height review before pricing.

**Mark area** accepts a drag or two taps on opposite corners. After marking, drag a corner to resize both sides, a side dot to adjust one side or the interior to move the whole area. Drag outside to pan. **Edit size & position** accepts exact dimensions and distances from the top and left of the room bounds in the plan reference frame. The app checks for overlap, then updates recommendations when you release or press Apply. Even a mark with no fit can be resized.

After placing a frame, tap **+ Mark next area** above the controls. The drawing keeps the previous frames visible. Drag a rectangle or tap opposite corners. The planner fits the same design family and finish in the new space and checks the whole layout. If nothing fits, try another rectangle or tap **Cancel**. Existing positions stay unchanged. **By size** and **By grid** also add to the existing layout. When combining methods, each manually placed frame gets a mark the size of its outer frame. Drag that frame to move the mark with it.

Tap a mark or use the area list to select it. **Remove area** and **Clear all areas** are under **Edit size & position**. Undo and Redo track mark changes during this session. Pinch zoom and cancelled drags preserve the original area. Every proposed product must lie inside a mark and every mark must receive a product. Choose separate or combined areas before pricing.

Select a design card and a finish to see its frame, glazing and panels. In Auto fit or Mark area, **Move or rotate SUNROOOF** adjusts the recommended products directly while keeping the catalogue sizes, clearance checks and any area constraints. **Back to suggestions** drops these manual adjustments and returns to the area controls. Use **Save post draft** first to keep a copy. Finish changes rerun the fit check. **Post DXF** exports the selected product linework and **Save post draft** records the marked areas and placements. Tap any portion to see its four wall gaps measured from the middle of its outer edges, plus distances to the mark if present. Expand **All gaps** to see the shortest distances to walls, measured obstacles and other portions. A vertical gap is labelled **below**. The saved draft carries the four readings in mm. Reopening recalculates all distances from the survey. The selected layout is saved with the room. Download a draft for a separate backup. With a linked pre-layout, **Approved** checks the original selection. The other options create new proposals.

### Review and matching an approved design

- Open **Handoff** before leaving the site. Fix **Check now** items first. Warnings stay with drafts in print and CAD. Crossed boundaries can be opened for repair. A genuine column or service that crosses a wall can be documented with **Continues through wall**. Changing its shape or the boundary invalidates that exception. Its measurement remains subject to review.
- Directional wall distances are measured through the middle. The nearest wall reading checks the full footprint. A negative guide indicates an overrun. For an editable gap, use **Touch wall** to bring it to zero when the geometry allows.
- For a false ceiling, select **Height reference** or **Keep Sunrooof out**. Unclassified full-room ceilings are provisional height references. Confirm measured curves in **Site details**. Verify the independent floor-to-beam height against the slab minus the drop.
- A pending object is recoverable on the same browser and address while the saved room revision matches. Use **Save editable room file** before moving devices. Separate dialogs and unfinished wall strokes do not have automatic recovery.
- In the private local pre-planner, choose **Send to post studio**, record an existing approval and select **Download for Field Studio**. Open the measured room under the private planner-enabled server, then **Room settings → Match approved layout**. Pick the matching room, wall and two measured offsets to the area corner. When the room is on your right, measure along the wall from the corner behind you. The measured room file now includes the linked approval information. Only share it with its intended recipients.
- **Sunrooof preview** checks the selected layout in place, then tests a rigid shift and quarter turns. For a single quote area, family and finish it can suggest a new catalogue arrangement, preferring the same console count before a reduction. Mixed groups keep their original products. Revised options stay drafts for approval. Search is bounded and can miss a valid position.
- **Allow below beams** starts off for new layouts. Turning it on adds options below measured beams. Plain measured ducts allow crossing independently. For one shared top, use the lowest crossed underside minus 50 mm. The 152.4 mm standard side clearance still applies beside a run. Missing measurements or attached fittings keep the obstacle in place. Check mounting and finished height before approving a layout.
- **Minimum finished height** defaults to 8 ft (2438.4 mm). Tap to edit it for this room. A crossing at or below the minimum is excluded. Other lowered designs require confirmation of assembly depth before pricing. The catalogue installation drop applies from the slab only.
- Outlet projections, sprinkler branches and measured head positions reserve space in the fit check. Pricing stays on hold for designer review when these fittings are present. A hanging head pauses placement for rafter alignment review.
- Choose separate quote areas or one combined area for multiple marks. Linked layouts keep their original area assignments. Repeated area names in legacy files may require a fresh handoff.
- **Download PDF**, **Download CAD** (DXF in millimetres) and **Save draft** export the selected draft. Use **Finish survey → Open post draft as a copy** to replay a saved selection and its measured room. The app reruns fit and pricing checks. A stale layout requires a new selection. The price is a catalogue subtotal before tax, where available. These outputs require site and designer verification, including clearance for mounting and services. DXF dimensions are text labels.

Run all standalone tests with `node --test test/*.mjs`.

### Fewer readings to retype

- Use **Use two measurements** for a wall or a beam gap. Add two spans or subtract a recess. Previous wall parts are available by tap. Confirm that the tape starts from the same face. **Align with first corner** keeps a different entered site length as a blocking check. Correct it under **Finish survey**.
- On a local slab reading, tap **Save as Area 1**. Pick that area on other objects that share the same floor and slab. Use **Room settings → Ceiling levels** to correct the linked height together. An individual override separates that object. Independent underside checks remain unchanged.
- Tap a previous size, drop, diameter or radius only after confirming the match. The ≈ symbol indicates an estimate. Tapping a gap offers the nearest eligible straight face on the guide. Check its object number. **Touch** sets zero gap. An object reference sets the position once. Check again if the reference moves.
- Start a route near an open endpoint and tap **Continue** to link the next section. **To object** fits a straight section once to the nearest eligible flat face spanning its width. **To wall** keeps the last run linked. Both expect an axis-aligned square end. Check crossings and different service heights separately.

### Private site photos and video

Apply the additive `20261228165625_site_media.sql` migration after the existing Field Studio schema, before publishing the new shell. It creates the private `field-media` bucket, the room media index and the admin assignment guard. No service key belongs in the app. The existing staff roles and room visibility policies still apply.

- Surveyors open **Finish survey → Add photo** or the camera on the plan. The orange item is the one to photograph. **Next** prioritizes missing photos, starting with beams. Voice notes (up to two minutes) and text stay with the selected item. Videos always go to **Room overview**. Give the browser access to the camera and microphone, or choose existing files. Only record with permission.
- Choose a playable MP4, MOV or WebM up to 250 MB. The browser checks the container and decodes a frame before saving. If the browser cannot read the recording, keep the original and try an H.264 MP4. **Video added** confirms the intake check. Play the recording to review the entire walk. For older uploads marked **Open room video to check**, open the clip to verify it on this device. Older files remain available to download even if playback fails.
- A changed item needs a fresh photo for the checklist. Earlier files remain visible with their original measurements. Deleted items appear under **Earlier objects**. The photo checklist is advisory. A photo documents a human observation and does not automatically validate a measurement.
- Guest files stay in that browser. After signing in, use **Cloud rooms → Copy a room from this device** and opt into copying its files. Signed-in uploads are stored in IndexedDB while pending. Reopen the same browser and account to continue an interrupted upload. Wait for **Uploaded** before signing out or clearing site data. Once uploaded the cloud copy is authoritative. Exports, quotation links, JSON backups, and new drawings made from room history omit all media.
- Admins can open **Cloud rooms → Assign designer**, enter an enabled designer's work email, and save. The assigned designer can review media through **Review site** or the placement camera. The designer has read-only access to media and retains the existing drawing permissions. Revocation affects future requests. It cannot recall a downloaded copy.
- Storage uses immutable 4 MiB parts with per-part SHA-256 verification. The app publishes file metadata after upload. Files incur storage and download costs. Set a retention policy before rollout, including cleanup of abandoned partial uploads via the Storage API. Media stays private. Admins can schedule removal. The separate operator job performs deletion.
