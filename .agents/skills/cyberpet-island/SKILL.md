---
name: cyberpet-island
description: Develop and review the CyberPetIsland native WeChat mini program, including design restoration from docs previews, page flows, pet data, media synchronization, and WeChat Cloud Development integration. Use for implementation, architecture, debugging, or review work in this project; use the dedicated automation or CI skills for E2E testing and publishing.
---

# CyberPetIsland project guide

Build against the repository's current state and preserve work from other active tasks. Inspect the exact target files before editing; pages and assets may be arriving incrementally.

## Project shape

- This is a native WeChat mini program. Keep WXML, WXSS, and page/component JavaScript unless the user explicitly requests a framework migration.
- `app.json` uses Skyline, glass-easel, a custom navigation bar, and native tabBar routing. Preserve these choices when adding pages.
- The product source of truth is the five PNG boards in `docs/`. For page-to-board routing and visual priorities, read [references/design-map.md](references/design-map.md).
- The current code uses local storage and `utils/mock.js` as scaffolding. Do not mistake mock behavior for the intended cloud-backed final state, but do not remove working fallbacks until the replacement flow is usable.

## Implementation decisions

- Follow existing page/component naming and keep navigation paths synchronized with `app.json`.
- Reuse shared navigation and global style primitives before duplicating them in page styles.
- Use stable asset paths and verify every path referenced by `app.json`, WXML, and WXSS exists. Missing tab icons or registered pages prevent the whole mini program from compiling.
- Treat uploaded pet photos and videos as user data. Keep temporary local paths separate from durable cloud file IDs.
- Model loading, empty, success, retryable failure, and permission-denied states for media and cloud calls. Avoid UI that can remain permanently busy after a rejected API call.
- Prefer deterministic IDs and server-derived timestamps for persisted records. Client-generated display values may remain provisional until confirmed by a cloud function.
- Maintain compatibility with the WeChat runtime APIs already selected by the project; use feature checks only where a real supported-version difference exists.

## Cloud Development

Before adding or changing `wx.cloud`, cloud functions, database access, or cloud storage, read [references/cloud-development.md](references/cloud-development.md).

Do not invent an environment ID, collection name, secret, or AI provider credential. Discover existing configuration first. It is safe to create structure and document required configuration, but leave environment-specific values configurable when none have been supplied.

Route detailed CloudBase work to the matching project-local skill:

- `cloudbase` and `cloudbase-platform` for architecture and platform decisions;
- `auth-wechat-miniprogram` for mini-program identity and login;
- `cloud-functions` for function implementation and deployment shape;
- `cloudbase-document-database-in-wechat-miniprogram` for client database access and queries;
- `http-api-cloudbase`, `auth-web-cloudbase`, and `web-development` only when the task actually includes a non-mini-program client or backend script.

## Verification routing

- Use `miniprogram-development` for general page, component, configuration, DevTools, and release workflow decisions.
- For page interaction, DevTools screenshots, mocked `wx` APIs, or regression checks, use the project-local `miniprogram-automation` skill.
- For preview QR codes, npm packaging, upload, or deployment pipelines, use the project-local `miniprogram-ci` skill.
- Use the installed planning, debugging, TDD, review, verification, commit, and release skills when their descriptions match the current task.
- Use `design-md`, `stitch-design`, or `stitch-loop` only when Stitch artifacts or a Stitch-driven design workflow are actually in scope; the PNG boards in `docs/` remain this project's current design source of truth.
- At minimum, check JSON validity, registered page/component paths, and obvious missing assets after structural changes. When DevTools automation is available, verify the affected page at a representative phone viewport.
