# WeChat Cloud Development conventions

Use this reference for cloud initialization, functions, database collections, file storage, and AI/media processing in CyberPetIsland.

## Discover before configuring

Check `project.config.json`, `app.js`, any environment config module, and the cloud-function root before editing. If the repository has no environment ID or cloud-function directory yet:

- Do not guess an environment ID.
- Keep initialization compatible with a configured/default environment, or expose one clear configuration point.
- Add `cloudfunctionRoot` only together with the directory it names.
- Do not deploy, create collections, or mutate a live cloud environment without an explicit request.

## Trust boundaries

- Derive the caller identity inside cloud functions from the cloud context (`OPENID`); never trust an owner/openid supplied by the client.
- Authorize reads and writes against record ownership or an explicit shared-resource policy.
- Validate operation type, identifiers, text lengths, enums, and media metadata at the cloud-function boundary.
- Keep service secrets and AI credentials in cloud-function environment configuration, never in mini-program source or returned payloads.
- Return a consistent result shape such as `{ ok, data, error }`, with stable machine-readable error codes and a safe user-facing message.

## Suggested domain boundaries

Prefer small functions organized around operations rather than one unrestricted database proxy. Likely domains are:

- user bootstrap/profile;
- pet create/read/update;
- media upload registration and behavior-analysis job status;
- skill/status progression;
- island exploration and unlock checks;
- story/memory generation;
- pet relationships.

Collection names and exact schemas are project decisions. Reuse existing names if present. Typical records should include owner identity, creation/update timestamps, and a version or idempotency key where retries could duplicate work.

## Data and media handling

- Use server timestamps for persisted ordering and lifecycle fields.
- Make retryable mutations idempotent. Media analysis and story generation should not award skills or create duplicate stories twice for the same source event.
- Use atomic updates or transactions when one operation changes multiple progression values.
- Store durable media as cloud file IDs and retain preview metadata separately. Do not persist temporary device paths as durable records.
- Generate collision-resistant storage paths partitioned by owner/pet and validate size/type before expensive processing.
- Delete or compensate for orphaned files when a multi-step create flow fails, where safe and authorized.

## Client integration

- Centralize cloud-function calls and error normalization instead of scattering raw `wx.cloud.callFunction` handling across page files.
- Pages own presentation state; service modules own transport and response normalization.
- Preserve a clear distinction between local draft state, uploading state, processing state, and committed server state.
- Surface retryable network failures without discarding the user's selected media or form input.
- During incremental migration, isolate mock/local-storage adapters behind the same domain interface planned for cloud calls.

## Verification

For cloud functions, test authorization, invalid inputs, duplicate requests, partial failures, and missing records in addition to the happy path. Mock cloud calls for page-level automation; use a dedicated non-production cloud environment for integration checks when one is explicitly configured.
