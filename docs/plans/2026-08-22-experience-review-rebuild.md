# CyberPetIsland Experience Review Rebuild Plan

**Goal:** Fix cold-start routing, preserve the created pet across all tabs, remove false logged-out states, and restore the ten pages to the five design boards with Skyline-compatible layouts.

**Architecture:** Cloud functions remain the source of truth. A small client pet-session adapter mirrors the latest decorated pet into app memory and local storage so tabs can render immediately, while each page refreshes server data and degrades only the failing secondary module. Page state explicitly separates loading, no-pet, content, and retryable-error states.

**Tech Stack:** Native WeChat Mini Program, Skyline, glass-easel, `wx.cloud`, Node test runner.

---

## Task 1: Repair launch and pet-session continuity

- Remove the private compile condition that forces the intro page.
- Add a tested pet-session cache used by app startup and the cloud service.
- Make the pet home the normal entry; route to onboarding only after an authoritative no-pet response.

## Task 2: Repair the four tab states

- Render cached pet data immediately on Home, Island, Story, and Profile.
- Add loading and retryable error states; show no-pet UI only after loading finishes.
- Isolate secondary failures such as recent syncs, stories, friends, and island overview from the core pet profile.

## Task 3: Remove Skyline rendering hazards

- Replace unsupported CSS Grid usage with flex layouts.
- Replace dynamic inline percentage/coordinate expressions with precomputed style strings.
- Replace nested dynamic list `setData` after media selection with immutable whole-list updates.

## Task 4: Remove demo shortcuts and unfinished visuals

- Remove hardcoded pet identity defaults and fake uploaded-photo state.
- Replace prominent Emoji placeholders with existing project illustrations or consistent text/icon treatments.
- Reuse the blue-bay, island-map, cyber-cat, and challenge artwork to restore the design-board hierarchy.

## Task 5: Verify end-to-end experience

- Run targeted tests red then green, followed by all Node tests and JSON/JS checks.
- Recompile in ordinary mode and inspect Home, Island, Story, Profile, onboarding, and creation in DevTools.
- Confirm no WXML problems remain and compare representative screenshots to `preview1.png`–`preview5.png`.
