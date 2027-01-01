# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

A no-build, vanilla JavaScript embeddable widget project. No package.json, no bundler, no test runner. Edit JS files directly and open HTML files in a browser to test.

## Architecture

Two IIFE scripts, each self-contained with no shared modules: the file that websites load, and the design it shows. There is no build step.

### `fluvio-universal-widget-v2.js` — The file on client websites

The redesigned floating widget. Client websites load this file, so its address and its attributes must keep working.

**Saved widgets:** `savedLook()` asks the dashboard for the agent's saved look (`/widget/look/<id>`, or `data-settings`). If one was saved (it has a `color`), `showSaved()` loads `fluvio-orb-widget.js` from the same folder with this tag's attributes and the look as `script.fluvioLook`, and nothing below runs. Otherwise, and whenever something fails, the old design is drawn as before. This is the one file that is given out (Av, 2027-01-01): the dashboard's install code is this file with only `data-project-id`. Without `data-webhook` it uses FluvioAI's own and shows the new design also before anything is saved. A tag with `data-mode="voice"` or `"chat"` keeps that. Tests: `old-install-tests.html` (needs a local server).

Its own design, described below, shows only where no widget was saved for the agent yet, or when something can't be reached. New design work goes in `fluvio-orb-widget.js`.

**Initialization flow:**
1. Read config from `document.currentScript` data attributes at load time (synchronous, once — config cannot change after load)
2. Validate `data-webhook` (must be `https://`) and `data-project-id`; the widget renders nothing if either is missing
3. Call `orbPalette(config.color)` inside `injectStyles()` to derive the orb color palette from the brand color
4. Inject all CSS via `injectStyles()` — styles use template literals with config values and `orb.*` palette interpolated directly
5. Build and append DOM via `createWidget()` — returns element references
6. Load the Retell SDK via dynamic `import()` from `esm.sh` (only for `voice`/`dual` mode)
7. Set up all event listeners via `initializeWidget(elements, RetellWebClient)`

**Icons:** inline SVG strings in an `ICONS` map — there is no Lucide dependency. `initializeLucideIcons()` is a deliberate no-op kept so existing call sites don't throw.

**Panel views (2-tab):** `switchMode(mode)` manages `'voice' | 'chat'`. `switchView()` is a thin alias for it. There is **no landing screen** — in `dual` mode the panel opens straight onto the default tab, with a top tab bar (`#fluvio-mode-selector`).
- Voice: orb, timer, call button, status
- Chat: message list, input, send button

**Panel open/close:** visibility is driven by the `data-open` attribute (CSS transitions `visibility`/`opacity`/`transform`/`filter`) plus a transient `.is-closing` class. Nothing ever sets `panel.style.display`.

**Orb:** Pure CSS gradient-mesh — `#fluvio-orb-core` contains 4 `.fluvio-orb-blob` divs with `mix-blend-mode: screen` on a dark base. State driven by `core.dataset.state` (`idle | listening | talking`). Colors derived from `orbPalette()` at inject time.

**`setOrbState(state)`:** Sets `orbEl.className` + `core.dataset.state`. CSS handles animation speed changes via `animation-duration` overrides.

**Voice calls:** POST to `config.webhook` → `{ access_token }` → `retellClient.startCall()`

**Chat:** POST to `config.webhook` with `action: 'create_session' | 'send_message'`

**Call timer:** `startTimer()` / `stopTimer()` — updates `#fluvio-timer` every second

### `fluvio-orb-widget.js` — New design
Client websites get it through `fluvio-universal-widget-v2.js` once a widget was saved for their agent, or at once with the one-line tag. A tag that loads this file directly (given out until 2027-01-01) keeps working. Same webhook contract and Retell loading as v2.
- One start screen (orb, headline, talk button, message box) instead of tabs. `render()` derives everything visible from `view`, `call`, `voiceReady` and `muted`; `resetCall()` is the only way back to the start screen.
- Orb is a WebGL shader in four shades of `data-color` (no other hue), with a CSS gradient fallback. It draws only while visible.
- Install: one line with only `data-project-id`. The look and wording are saved on the FluvioAI dashboard's Web Widget page; `loadLook()` reads them from `data-settings` (default: the dashboard's `/widget/look/<id>`) before anything is drawn, and they win over the attributes. They can never change the webhook or the project. `orb-widget-demo.html` runs this file as the live demo on that page, with settings that aren't saved yet; it relies on the ids `fluvio-fab` and `fluvio-call-button`, the button's `end` class and the `/widget/look/` address.
- Extra settings: `data-theme` (`auto | light | dark`), `data-font`, `data-radius` (0-28), `data-headline`. `auto` follows the page's own background. Text and icon colours are chosen by contrast.
- `data-ui="off"` draws nothing and lets the page run the call and play the agent's voice (the AvatarLab demo): `window.FluvioCall` and the `fluvio-call` event, described at the top of the file. Muting the SDK relies on names inside the pinned SDK, so run `orb-call-tests.html?kind=gateway` and `?kind=livekit` whenever it changes: the real SDK, with a tone instead of an agent.
- Tests: `orb-widget-tests.html` (needs a local server, for example `npx http-server`). It uses stand-ins for Retell and the webhook, so it proves the logic but not a real call.

## Key Constraints

- **No `window` globals assumed** — guard: `window.FluvioWidgetLoaded`, shared by both files
- **CSS is injected via `<style>` tag** — all styles in `injectStyles()` as template literal; brand color and orb palette interpolated at runtime
- **`adjustPanelPosition()` writes inline position styles onto the panel** on every open/resize/scroll, overriding the position-variant CSS classes. Debounced with `requestAnimationFrame`.
- **Dynamic variables** map from `data-*` attributes to snake_case keys for the Retell/Make.com backend
- **Greeting placeholders** (`{% raw %}{{AI_agent}}{% endraw %}`, `{% raw %}{{company_name}}{% endraw %}`, etc.) are NOT resolved client-side — no widget JS handles the double-brace syntax. They are a Make.com/Retell-side concern.
- **XSS protection** — all config values interpolated into HTML use `esc()` helper; chat bubbles are built as DOM nodes with `textContent`; webhook responses are shape-validated before reaching the DOM
- **All `fetch` calls** go through `fetchWithTimeout()` (AbortController, 15s)

## Configuration Attributes (v2)

| Attribute | Default | Notes |
|-----------|---------|-------|
| `data-webhook` | FluvioAI's own | Must be `https://`. Left out in the one-line tag |
| `data-project-id` | — | Required |
| `data-color` | `#347D9B` | Drives all UI color including orb palette |
| `data-mode` | `dual` | `dual \| voice \| chat` |
| `data-default-mode` | `voice` | First tab when entering voice/chat from landing |
| `data-position` | `bottom-right` | FAB corner position |
| `data-title` | `AI Assistant` | Panel header title |
| `data-subtitle` | `Voice & Chat Support` | Panel header subtitle |
| `data-fab-text` | `Chat or Talk to...` | Text shown on the pill FAB |
| `data-agent-name` | — | AI agent display name |
| `data-agent-title` | — | AI agent title |
| `data-company-name` | — | Company name |
| `data-company-hours` | — | Business hours |
| `data-company-address` | — | Company address |
| `data-greeting` | — | Voice greeting message |
| `data-chat-greeting` | — | Chat-specific greeting (overrides `data-greeting`) |
| `data-fab-style` | `pill` | `pill` \| `circle` |

## Testing

The pages need a local server, for example `npx http-server`.

| File | Purpose |
|------|---------|
| `old-install-tests.html` | Client websites: which design shows, with each answer the dashboard can give |
| `orb-widget-tests.html` | The design in `fluvio-orb-widget.js` |
| `orb-call-tests.html` | Calls with the real Retell software and a tone for an agent (`?kind=gateway`, `?kind=livekit`) |
| `widget-tests.html` | The v2 file's own design (60 tests, 11 suites) |

All tests in `widget-tests.html` must use `await test(...)` — the runner calls `renderResults()` after awaiting all tests, so a missing `await` silently drops a test from the report.

The suite targets a placeholder webhook, so network-dependent tests self-guard and **pass vacuously**. A green run does not prove the chat round-trip works.

## Deployment

GitHub Pages serves `main`, and browsers keep the files for 10 minutes. So a push is on client websites at once, without another step. Never rename, move or delete `fluvio-universal-widget-v2.js` or `fluvio-orb-widget.js`.

The first version and the button and iframe widgets were removed on 2027-01-01 (Av). If a client still had one, replace their code with the one from the dashboard.

## Git Commits

Do not add `Co-Authored-By` lines to commit messages.
