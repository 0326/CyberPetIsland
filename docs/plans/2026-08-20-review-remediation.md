# CyberPetIsland Review Remediation Implementation Plan

> **For Codex:** REQUIRED SUB-SKILL: Use executing-plans to implement this plan task-by-task.

**Goal:** Make the documented 1.0 loop functionally truthful, secure, retry-safe, visually aligned with the five UI boards, and verifiable in WeChat DevTools.

**Architecture:** Keep the native WXML/WXSS mini program and the existing CloudBase event function. Move privileged reads and all domain mutations behind cloud-function actions, isolate validation and deterministic domain rules into testable pure modules, and use idempotent event records plus server-side transactions for progression. Build a shared visual system and real raster assets, then verify ten representative page states with fixtures and DevTools screenshots.

**Tech Stack:** Native WeChat Mini Program, Skyline/glass-easel, CloudBase `wx-server-sdk`, CloudBase AI, Node.js built-in test runner.

---

### Task 1: Lock the reviewed failures into tests

**Files:**
- Create: `tests/domain.test.js`
- Create: `tests/client-domain.test.js`
- Create: `tests/static-contracts.test.js`

1. Add failing tests for input validation, AI result parsing, Pet ID format, calendar-day calculation, area access, relationship cooldown, daily range, and idempotent sync planning.
2. Run `node --test tests/*.test.js` and verify failures are caused by missing domain modules or reviewed behavior.
3. Add static contract tests preventing direct client database writes, missing navigation metrics, Emoji tab icons, and missing referenced assets.

### Task 2: Repair the CloudBase boundary and AI path

**Files:**
- Create: `cloudfunctions/analyze-behavior/domain.js`
- Rewrite: `cloudfunctions/analyze-behavior/index.js`
- Modify: `cloudfunctions/analyze-behavior/package.json`
- Rewrite: `services/cloud.js`
- Modify: `app.js`

1. Implement and test validation/normalization helpers.
2. Upgrade the server SDK and use `cloud.ai().createModel('cloudbase').generateText()` with supported multimodal message blocks.
3. Derive identity only from `cloud.getWXContext()` and stop returning OPENID to the client.
4. Route pet creation/read, sync commit, stories, friends, scene entry and metrics through cloud actions.
5. Keep uploads client-side but register ownership and compensate failed create/sync flows with file deletion.

### Task 3: Make progression and Agent events deterministic

**Files:**
- Modify: `cloudfunctions/analyze-behavior/domain.js`
- Modify: `cloudfunctions/analyze-behavior/index.js`
- Modify: `pages/sync/sync.js`
- Modify: `pages/island/island.js`
- Modify: `pages/scene/scene.js`
- Modify: `pages/index/index.js`
- Modify: `pages/story/story.js`
- Modify: `pages/profile/profile.js`

1. Commit sync, skill progression, memory and story seed in one transaction keyed by `eventId`.
2. Validate scene access on the server.
3. Generate at most one deterministic Agent event per pet/time slot; relationship growth comes only from that event ID.
4. Query true calendar-day records and derive digital-life days from `createdAt`.
5. Replace fabricated metrics with stored/derived values.
6. Require explicit manual behavior confirmation before synchronization.

### Task 4: Restore the visual system and ten page boards

**Files:**
- Create: `assets/illustrations/*`
- Create: `assets/icons/*`
- Modify: `app.wxss`
- Modify: `custom-tab-bar/*`
- Modify: `components/navbar/*`
- Modify: `pages/*/*.wxml`
- Modify: `pages/*/*.wxss`

1. Create a consistent cyan/blue/violet asset kit matching `docs/preview1.png` through `docs/preview5.png`.
2. Replace finish-state Emoji placeholders in hero artwork, map, scene and tab bar.
3. Fix safe areas and expose shared navigation metrics.
4. Rebuild each page pair in board order while preserving dynamic WXML text.
5. Add loading, retryable error, empty and success states.

### Task 5: Verify the complete objective

**Files:**
- Modify: `tests/*.test.js`
- Create: `docs/cloudbase-deployment.md`
- Create: `docs/review-remediation-report.md`

1. Run `node --test tests/*.test.js` and require zero failures.
2. Parse every JSON file, syntax-check every JS file, and verify page/component/asset paths.
3. Compile the mini program in WeChat DevTools with the intended renderer.
4. Exercise create, sync retry, locked scene, same-day story and relationship cooldown paths with mocked cloud calls.
5. Capture all ten representative page states and compare them to the five design boards.
6. Re-read the original review list and record evidence for every item before declaring completion.
