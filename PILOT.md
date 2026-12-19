# Field Studio pilot · 2026-12-15

## Prepare the app

Run `node --test test/*.mjs` from the source directory. Build with `python3 build_pilot.py ../field-pilot.zip`. The package contains a standalone field capture app under `field/` and this guide. Only serve the contents of `field/` at a stable HTTPS URL ending in a slash. Keep the private planner and all survey data outside this directory. The local Python server is for development.

Use correct JavaScript, CSS, web manifest, PNG and WOFF2 content types. Allow the browser to revalidate the worker, HTML and modules. Preserve the directory structure. Stage all files together, then switch versions. If the shell changes, bump the cache revision in offline-worker.js before building. Restrict access to the team for the pilot.

## Before the first site visit

- Keep the current release and back up every room as an editable file. Rooms live in the current browser on one device. Changing the origin, clearing browser storage or switching devices can hide or erase local work. The app has no cloud sync.
- Test one physical iPhone and one Android phone. Install, open online and wait for **Offline ready**. Switch to airplane mode, close the app completely and reopen. Save a new survey, restart, export, import on a second device and verify the values. Reconnect and test an update with an existing project.
- Measure a simple room and a stepped or curved room. Have two team members independently recheck wall lengths, closing diagonal, opening offsets, directions, closest gaps, drops and floor references. Include one beam, one bent duct, one shared wall and one wall front view. Record completion time, unassisted mistakes and rework against the paper workflow.
- In the team's ZWCAD 2026 Standard setup, open a test DXF. Check a known 1000 mm length, orientation, opening position, stair geometry, front-view layer and draft labels. The editable room file retains survey data that a DXF cannot restore.
- Pause rollout for lost data, a failed offline restart, a silent side or scale error, missing review flags or any unresolved discrepancy. A reviewed draft still needs a site check.

## Recovery

Keep the original editable backups unchanged. Export new work before switching versions. For a rollback, restore the previous static files at the same URL with a fresh cache revision and verify offline startup. Older apps may reject newer room formats. Retain the newer build for recovery and verify backups in a separate browser profile before switching. Keep a paper fallback during the pilot.
