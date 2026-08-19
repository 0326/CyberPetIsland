# Design board map

The files in `docs/` are paired mobile-page boards and are the visual/product reference for this project.

| Board | Target pages | Main intent |
| --- | --- | --- |
| `preview1.png` | `pages/intro/intro`, `pages/create/create` | Product introduction and creation of a pet's digital identity |
| `preview2.png` | `pages/index/index`, `pages/sync/sync` | Pet home/status and synchronization of real-world media |
| `preview3.png` | `pages/profile/profile`, `pages/challenge/challenge` | Digital-life profile and real-world skill challenge |
| `preview4.png` | `pages/story/story`, `pages/friends/friends` | Daily generated story timeline and pet relationship graph |
| `preview5.png` | `pages/island/island`, `pages/scene/scene` | Island map and an explorable unlocked scene |

## Visual priorities

- Match hierarchy, spacing, component proportions, and interaction states before decorative micro-details.
- The visual language is bright sci-fi island imagery: saturated blue/cyan gradients, violet accents, white glass cards, large rounded corners, soft blue shadows, and high-contrast navy headings.
- Preserve safe areas, the custom top navigation region, scrollable content, and native tab-bar clearance. Do not position important controls beneath the capsule or home indicator.
- Use real image assets for major pet, avatar, island, and scene artwork. Emoji are acceptable only as explicit temporary placeholders, not as the finished visual substitute.
- Keep text as WXML wherever practical. Do not bake functional labels or user-specific content into bitmap backgrounds.
- Design boards show intended states, not a license to hardcode the sample pet `豆包`. Bind pet names, photos, traits, skills, relationships, and story content to data.

## Functional continuity

The core loop represented across the boards is:

1. Create a digital identity from pet photos and profile fields.
2. Land on the pet home with status and unlocked skills.
3. Upload or capture real-world behavior media.
4. Analyze the behavior and update skills/state.
5. Use skills to unlock island areas, stories, memories, and relationships.

When a backend capability is not yet available, keep the page transition and state contract explicit so mock data can later be replaced without redesigning the UI.
