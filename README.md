<a id="top"></a>

<div align="center">
  <img src="docs/images/project-nipa-mark.svg" width="82" height="82" alt="Project NIPA mark" />
  <h1>PROJECT NIPA</h1>
  <p><strong>A voice-first, multimodal assistant for everyday work and life.</strong></p>
  <p>Talk, type, or share a visual. Nipa can help you think, plan, remember, and get things done.</p>

  <p>
    <a href="https://github.com/nomankarim8/Project-NIPA"><img src="https://img.shields.io/badge/Repository-Project--NIPA-0B1120?style=for-the-badge&logo=github&logoColor=10B981" alt="Project NIPA repository" /></a>
    <a href="https://github.com/nomankarim8"><img src="https://img.shields.io/badge/Developer-Noman%20Karim-111827?style=for-the-badge&logo=github&logoColor=38BDF8" alt="Noman Karim on GitHub" /></a>
    <img src="https://img.shields.io/github/stars/nomankarim8/Project-NIPA?style=for-the-badge&color=10B981&label=stars" alt="Live GitHub stars" />
    <img src="https://img.shields.io/github/forks/nomankarim8/Project-NIPA?style=for-the-badge&color=38BDF8&label=forks" alt="Live GitHub forks" />
  </p>

  <img src="docs/images/project-nipa-banner.svg" width="100%" alt="Decorative Project NIPA voice-assistant banner; not an application screenshot" />

  <p>
    <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=0B1120" alt="React 19" />
    <img src="https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript 5.8" />
    <img src="https://img.shields.io/badge/Express-4-111827?style=flat-square&logo=express&logoColor=white" alt="Express 4" />
    <img src="https://img.shields.io/badge/Google%20Gemini-API-4285F4?style=flat-square&logo=googlegemini&logoColor=white" alt="Google Gemini API" />
    <img src="https://img.shields.io/badge/Firebase-Auth%20%2B%20Firestore-FFCA28?style=flat-square&logo=firebase&logoColor=111827" alt="Firebase Authentication and Firestore" />
    <img src="https://img.shields.io/badge/PWA-Installable-10B981?style=flat-square&logo=pwa&logoColor=white" alt="Progressive Web App" />
  </p>
</div>

<p align="center">
  <a href="#overview">Overview</a> &nbsp;·&nbsp;
  <a href="#showcase">Showcase</a> &nbsp;·&nbsp;
  <a href="#features">Features</a> &nbsp;·&nbsp;
  <a href="#architecture">Architecture</a> &nbsp;·&nbsp;
  <a href="#get-started">Get started</a> &nbsp;·&nbsp;
  <a href="#security-and-privacy">Security</a>
</p>

---

## Overview

**Project NIPA** is an AI voice assistant presented as an animated, full-screen HUD. It brings conversation, visual understanding, lightweight personal organization, and selected Google services together in one interface.

It is designed for people who want to speak naturally—or switch to text—while asking for help with a document, screenshot, nearby place, reminder, or everyday task. Bengali, Banglish, and English are supported, along with Standard, Developer, Tutor, and Travel context modes.

Rather than being only a chat window, Nipa can return structured cards and perform assistant actions: draft content for review, create a confirmed Google Calendar event or Task, record habits and journal entries, and manage timers. Without sign-in, personal records are kept in this browser; Google sign-in enables account-scoped Firestore sync.

> **No public live demo is linked:** the repository does not establish a verified deployment URL. The banner below is original README artwork, not a screenshot of the running application.

## Showcase

No application screenshots are currently included in the repository. To add real previews later:

1. Start the app using `npm run dev` and capture the actual idle HUD at desktop width.
2. Capture a real voice/text response with an action card, then the History, Memory, Habits, and Journal drawer tabs.
3. Capture the responsive interface at a narrow mobile viewport.
4. Save unaltered captures under `docs/images/` (for example `nipa-hud.png`, `nipa-action-card.png`, `nipa-hub.png`, and `nipa-mobile.png`) and add descriptive alt text and captions here.

The application itself has a near-black HUD with cyan and violet accents. The README artwork uses the requested midnight navy and emerald presentation palette; it does not imply a UI redesign.

## Features

### Implemented

<table>
  <thead>
    <tr><th align="left">Capability</th><th align="left">What is in the code</th><th align="left">Status</th></tr>
  </thead>
  <tbody>
    <tr><td>🎙️ Voice and text</td><td>Microphone capture, speech transcription, streamed assistant responses, streamed speech playback, browser speech fallback, and a text-input alternative.</td><td>Implemented</td></tr>
    <tr><td>🧠 Contextual assistant</td><td>Gemini-powered conversation with Bengali, Banglish, and English settings; Standard, Developer, Tutor, and Travel modes; adjustable voice and mood.</td><td>Implemented</td></tr>
    <tr><td>👁️ Visual and document input</td><td>Camera and screen captures, pasted or uploaded images, PDFs and text/code files, clipboard snippets, and QR/text hint detection.</td><td>Implemented</td></tr>
    <tr><td>🗺️ Places and travel</td><td>Places and route lookups can return map cards, place links, directions, and optional interactive Google Maps previews.</td><td>Implemented; API configuration may be needed</td></tr>
    <tr><td>🗓️ Google Workspace</td><td>Google sign-in scopes cover Calendar, Gmail read-only, and Tasks. Nipa can summarize unread email and show Calendar/Task information; event and task creation is presented for user confirmation.</td><td>Implemented; user consent required</td></tr>
    <tr><td>💬 Action cards</td><td>Structured cards support drafts for WhatsApp, email, and code, as well as weather, YouTube, Maps, and Workspace actions.</td><td>Implemented</td></tr>
    <tr><td>🧾 Memory and conversation history</td><td>Conversation history, pinned messages, transcript export, and categorized memories. Records use browser storage when signed out and Firestore subscriptions when signed in.</td><td>Implemented</td></tr>
    <tr><td>🔥 Habits and journal</td><td>Habit schedules, check-ins, streak counts, and browser notifications; expense and mood journal entries with summaries and category totals.</td><td>Implemented</td></tr>
    <tr><td>⏱️ Timers and reminders</td><td>HUD countdowns can be set, paused, resumed, cancelled, and dismissed, with sound and browser notifications where permitted.</td><td>Implemented</td></tr>
    <tr><td>📲 Installable web app</td><td>PWA manifest, install prompt, service-worker asset caching, and an offline indicator. App assets are cached; Gemini and cloud operations still need a network.</td><td>Implemented</td></tr>
  </tbody>
</table>

### Partially available / configuration-dependent capabilities

The capabilities below are implemented, but depend on project configuration, permissions, or connectivity; the limitations are not presented as completed offline behavior.

| Capability | What is required |
|---|---|
| Gemini conversation, transcription, and generated speech | A server-side `GEMINI_API_KEY`. |
| Google sign-in and cloud sync | A configured Firebase web app, enabled Google provider, Firestore, and deployed rules. |
| Calendar, Gmail, and Tasks | Google sign-in and the requested Google Workspace OAuth scopes. |
| Places and travel | Gemini Maps grounding can provide place results with the Gemini key. Google Maps Platform credentials enable the Places/Routes REST path and embedded interactive map; restrict keys to their required APIs and origins. |
| Camera, microphone, location, notifications, and install prompts | Browser support and user-granted permissions; secure context is generally required outside localhost. |

### Roadmap status

| State | Repository-backed status |
|---|---|
| ✅ Completed | The features listed above are present in the current source. |
| 🚧 In progress | No in-progress roadmap items are identified in the repository. |
| 🧭 Planned | No future features are declared in the repository; suggestions are welcome through GitHub Issues. |

## Technology stack

<div>
  <strong>Frontend</strong><br />
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=0B1120" alt="React" />
  <img src="https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Vite-6-646CFF?style=flat-square&logo=vite&logoColor=white" alt="Vite" />
</div>
<br />
<div>
  <strong>Backend and AI</strong><br />
  <img src="https://img.shields.io/badge/Node.js-Express%204-339933?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node.js and Express" />
  <img src="https://img.shields.io/badge/Google%20GenAI-Gemini%20API-4285F4?style=flat-square&logo=googlegemini&logoColor=white" alt="Google GenAI SDK and Gemini API" />
</div>
<br />
<div>
  <strong>Database and authentication</strong><br />
  <img src="https://img.shields.io/badge/Firestore-Cloud%20data-FFCA28?style=flat-square&logo=firebase&logoColor=111827" alt="Cloud Firestore" />
  <img src="https://img.shields.io/badge/Firebase%20Auth-Google%20sign--in-FFCA28?style=flat-square&logo=firebase&logoColor=111827" alt="Firebase Authentication" />
</div>
<br />
<div>
  <strong>UI, graphics, and motion</strong><br />
  <img src="https://img.shields.io/badge/Tailwind%20CSS-4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/Motion-Animations-111827?style=flat-square&logo=framer&logoColor=white" alt="Motion" />
  <img src="https://img.shields.io/badge/Three.js-3D%20visualizer-000000?style=flat-square&logo=threedotjs&logoColor=white" alt="Three.js" />
  <img src="https://img.shields.io/badge/Lucide-Icons-F8FAFC?style=flat-square&logo=lucide&logoColor=0B1120" alt="Lucide React icons" />
</div>
<br />
<div>
  <strong>Integrations and app delivery</strong><br />
  <img src="https://img.shields.io/badge/Google%20Maps-Places%20%26%20Maps-4285F4?style=flat-square&logo=googlemaps&logoColor=white" alt="Google Maps Platform" />
  <img src="https://img.shields.io/badge/Google%20Workspace-Calendar%20%2B%20Gmail%20%2B%20Tasks-4285F4?style=flat-square&logo=google&logoColor=white" alt="Google Workspace APIs" />
  <img src="https://img.shields.io/badge/PWA-vite--plugin--pwa-10B981?style=flat-square&logo=pwa&logoColor=white" alt="Progressive Web App support" />
</div>

## Architecture

The browser owns the interactive HUD and device permissions. Same-origin `/api/*` requests reach the Express server, which calls Gemini and, where configured, Google Maps Places. Firebase is accessed directly by the browser for authentication and Firestore sync. Google Workspace API requests use the user's Google OAuth token after sign-in; event and task creation requires an explicit confirmation.

```mermaid
flowchart LR
    U[User] -->|voice, text, image, document| B[React HUD / PWA]
    B -->|/api/chat/stream, /api/transcribe, /api/tts*| S[Express server]
    S -->|generation, speech, transcription| G[Google Gemini API]
    S -->|Places and routes REST path, when configured| M[Google Maps Platform]
    B -->|Google sign-in and owner-scoped data| F[Firebase Auth + Firestore]
    B -->|OAuth-authorized requests| W[Calendar, Gmail, Tasks APIs]
    B -->|local history, settings, timers| L[Browser localStorage]
    B --> D[Browser APIs: mic, camera, screen, location, notifications]
```

### Authentication and data flow

```mermaid
sequenceDiagram
    participant User
    participant Browser
    participant Firebase as Firebase Auth / Firestore
    participant Server as Express API
    participant Gemini as Gemini API

    User->>Browser: Open Nipa and choose voice or text
    alt Signed out
        Browser->>Browser: Read and save personal state in localStorage
    else Signed in
        Browser->>Firebase: Google sign-in; subscribe to user's records
        Firebase-->>Browser: Auth state and owner-scoped data
    end
    Browser->>Server: Send prompt and optional attachment
    Server->>Gemini: Transcribe, respond, or synthesize speech
    Gemini-->>Server: Text/audio stream and tool results
    Server-->>Browser: Stream response, sources, and action data
    opt Workspace event or task creation
        Browser->>User: Show confirmation card
        User->>Browser: Confirm
        Browser->>Firebase: Obtain Google OAuth access as needed
        Browser->>Browser: Call authorized Workspace API
    end
```

The app does not automatically migrate signed-out `localStorage` records into Firestore when the user signs in; signed-in views use cloud records.

## How it works

1. **Choose an input.** Click the visual orb or microphone, press and hold Space, type a prompt, or attach a photo, screen frame, PDF, or text/code file.
2. **Grant only the needed browser permission.** Microphone, camera, clipboard, and location access are requested through browser APIs.
3. **Send the request.** The client posts it to the local Express API. Audio is transcribed and Gemini responses can stream back as text and speech.
4. **Review structured results.** Nipa can return grounded sources and action cards. Calendar event and Task creation waits for confirmation.
5. **Keep useful context.** History, memories, habits, journal entries, settings, and timers persist locally when signed out; Firebase Auth enables Firestore-backed sync for supported records.

## Project structure

```text
Project-NIPA/
├── .env.example
├── .gitignore
├── bun.lock
├── docs/
│   └── images/
│       ├── project-nipa-banner.svg
│       └── project-nipa-mark.svg
├── eslint.config.mjs
├── firebase-applet-config.json
├── firebase-blueprint.json
├── firestore.rules
├── firestore.rules.test.ts
├── index.html
├── metadata.json
├── package-lock.json
├── package.json
├── public/
│   ├── apple-touch-icon.png
│   ├── icon.svg
│   ├── pwa-192x192.png
│   ├── pwa-512x512.png
│   └── pwa-maskable-512x512.png
├── src/
│   ├── components/
│   │   ├── CameraModal.tsx
│   │   ├── ChatDrawer.tsx
│   │   ├── ErrorBoundary.tsx
│   │   ├── HabitCheckInBanner.tsx
│   │   ├── HabitsPanel.tsx
│   │   ├── JournalPanel.tsx
│   │   ├── MapsMiniCard.tsx
│   │   ├── PermissionModal.tsx
│   │   ├── PWAInstallButton.tsx
│   │   ├── RichCard.tsx
│   │   ├── SettingsModal.tsx
│   │   ├── TimerHud.tsx
│   │   ├── Visualizer.tsx
│   │   └── WorkspaceConfirmModal.tsx
│   ├── hooks/
│   │   ├── useOnlineStatus.ts
│   │   └── usePWAInstall.ts
│   ├── lib/
│   │   └── utils.ts
│   ├── services/
│   │   ├── commandService.ts
│   │   ├── firebaseService.ts
│   │   ├── geminiService.ts
│   │   ├── voiceService.ts
│   │   └── workspaceService.ts
│   ├── utils/
│   │   ├── audioUtils.ts
│   │   ├── fileUtils.ts
│   │   ├── imageUtils.ts
│   │   ├── locationUtils.ts
│   │   ├── notificationUtils.ts
│   │   ├── screenCaptureUtils.ts
│   │   └── snapDetectorUtils.ts
│   ├── App.tsx           # Main application state and interaction flow
│   ├── firebase.ts       # Firebase Auth, Firestore, and Google OAuth setup
│   ├── index.css         # Tailwind import and global styles
│   ├── main.tsx          # React entry point and error boundary
│   └── types.ts          # Shared application types and settings
├── README.md
├── security_spec.md
├── server.ts
├── tsconfig.json
└── vite.config.ts
```

## Get started

### Prerequisites

- Node.js with npm (Node 22 or newer is recommended for the declared `npm start` script).
- A Google Gemini API key for assistant, speech, and transcription endpoints.
- Optional: a Firebase project for Google sign-in and cloud data; Google Maps Platform credentials for REST-based Places/Routes and embedded maps.

### Install and configure

```powershell
git clone https://github.com/nomankarim8/Project-NIPA.git
Set-Location Project-NIPA
npm ci
Copy-Item .env.example .env
```

Edit `.env` and replace the example Gemini value with your own key. Do not commit `.env`; the repository `.gitignore` excludes environment files. The server loads environment variables through `dotenv`.

```dotenv
GEMINI_API_KEY="replace-with-your-own-key"
APP_URL="https://your-deployment.example"
# Optional: enable Maps Platform Places/Routes REST lookups and the interactive map.
# GOOGLE_MAPS_API_KEY="replace-with-a-server-restricted-key"
# VITE_GOOGLE_MAPS_API_KEY="replace-with-a-browser-restricted-key"
```

`APP_URL` is present in the starter template but is not currently read by the tracked application code. `VITE_GOOGLE_MAPS_API_KEY` is bundled for browser Maps use, so restrict that key by allowed referrers and APIs; do not treat it as a secret.

### Firebase (optional)

The app imports its Firebase web configuration from [`firebase-applet-config.json`](firebase-applet-config.json), not from environment variables. For your own Firebase project, configure that file with your web-app configuration, enable Google as an Authentication provider, create Firestore, and publish [`firestore.rules`](firestore.rules). The rules require a signed-in user with a verified email and restrict each user's documents to their UID.

Google Workspace access is requested at Google sign-in for Calendar events, Gmail read-only, and Tasks. Configure the relevant Google OAuth consent and API access in your Firebase/Google project. Creating a Calendar event or Task additionally requires confirmation inside Nipa.

### Run, check, and build

```powershell
npm run dev
```

The Express server starts on `http://localhost:3000` by default and mounts Vite middleware during development. Set `PORT` to use a different port.

Available package scripts:

| Command | Script behavior |
|---|---|
| `npm run dev` | `tsx server.ts` — Express API with Vite development middleware. |
| `npm run lint` | `tsc --noEmit` — TypeScript check; this script does not run ESLint. |
| `npm run build` | `vite build` — create the production frontend in `dist/`. |
| `npm run preview` | `vite preview` — preview the Vite build. |
| `npm start` | `node server.ts` — run the server; with `NODE_ENV=production`, it serves `dist/`. |

Production build and start in PowerShell:

```powershell
npm run build
$env:NODE_ENV = "production"
$env:PORT = "3000"
npm start
```

The repository does not define a test script. [`firestore.rules.test.ts`](firestore.rules.test.ts) documents adversarial security cases; it is a specification file, not a test command configured in `package.json`.

## Configuration reference

| Variable | Purpose | Required |
|---|---|---|
| `GEMINI_API_KEY` | Server-side key used by Gemini chat, transcription, and text-to-speech API routes. | **Yes** for AI endpoints |
| `PORT` | Express listening port; defaults to `3000`. | No |
| `GOOGLE_MAPS_API_KEY` | Optional server-side Maps Places key. | No |
| `VITE_GOOGLE_MAPS_API_KEY` | Optional browser Maps JavaScript key; the server also accepts it for Places lookup. | No |
| `NODE_ENV` | Selects development middleware or production static-file serving. | No; set to `production` when using `npm start` to serve the build |
| `DISABLE_HMR` | Set to `true` to disable Vite hot-module replacement/file watching in the configured development setup. | No |
| `APP_URL` | Included in `.env.example`, but not referenced by tracked runtime code at present. | No |

Firebase Auth and Firestore configuration is supplied through [`firebase-applet-config.json`](firebase-applet-config.json), not an environment variable.

## Security and privacy

- **Firestore authorization:** [`firestore.rules`](firestore.rules) denies all unmatched access by default. User records are scoped to a verified Firebase Auth UID, with strict field allowlists, size/range checks, immutable fields, parent-profile checks, and server-time checks.
- **Documented adversarial cases:** [`security_spec.md`](security_spec.md) and [`firestore.rules.test.ts`](firestore.rules.test.ts) describe rejected cross-user access, spoofing, oversized values, and invalid updates. The repository does not currently wire these specifications to an automated rules-test runner.
- **Server-side Gemini key:** `GEMINI_API_KEY` is read by `server.ts`; keep it in the server environment and out of client code and commits.
- **Browser Maps key:** `VITE_GOOGLE_MAPS_API_KEY` is exposed to the browser by design. Restrict it by referrer and enabled API in Google Cloud.
- **OAuth token handling:** Workspace access tokens are cached in memory and cleared on sign-out; event and Task creation uses an in-app confirmation step.
- **Honest limitation:** The Express `/api/*` endpoints do not implement application-level authentication or rate limiting in the current source. If deploying publicly, place the service behind appropriate access controls, quotas, and abuse protection.
- **Data sent to providers:** Prompts, selected attachments, and audio submitted for AI processing are sent to Gemini. Location is only shared when enabled and included in a request.

These are source-level observations, not a guarantee that every deployment or provider configuration is secure.

## Development and contribution

1. Open an issue describing a reproducible bug or a focused feature proposal.
2. Fork the repository and create a branch for your change.
3. Keep changes scoped, preserve existing behavior, and avoid committing `.env` files or credentials.
4. Run `npm run lint` and `npm run build` before opening a pull request.
5. Include clear reproduction steps, screenshots only when they show the real app, and notes for any required Firebase/API configuration.

Use [GitHub Issues](https://github.com/nomankarim8/Project-NIPA/issues) for bug reports and feature suggestions, and submit pull requests against `main`.

## FAQ and troubleshooting

<details>
  <summary><strong>The app opens, but Nipa cannot answer.</strong></summary>
  Ensure `GEMINI_API_KEY` is set in the server-loaded `.env` file, restart `npm run dev`, and check the server terminal for provider or quota errors.
</details>

<details>
  <summary><strong>Why does Google sign-in work but cloud sync fail?</strong></summary>
  Verify that Firebase Authentication's Google provider and Firestore are enabled, the web configuration matches your Firebase project, the user's email is verified, and the deployed database rules match [`firestore.rules`](firestore.rules).
</details>

<details>
  <summary><strong>Why is there no interactive map?</strong></summary>
  Gemini Maps grounding can provide results using `GEMINI_API_KEY`. For the Maps Platform Places/Routes path and embedded map, configure `GOOGLE_MAPS_API_KEY` and/or `VITE_GOOGLE_MAPS_API_KEY`, enable the required APIs, and check key restrictions, billing, and quota. Place and direction links may still be available without the embedded map.
</details>

<details>
  <summary><strong>Microphone, camera, or location permission is blocked.</strong></summary>
  Allow the permission in the browser's site settings and reload. Device APIs generally require HTTPS on deployed sites; localhost is treated as a secure development context by modern browsers.
</details>

<details>
  <summary><strong>Why do my local records not appear after I sign in?</strong></summary>
  Signed-out records are stored in this browser's `localStorage`; signed-in views subscribe to Firestore. The application currently does not merge or migrate local records into the cloud automatically.
</details>

<details>
  <summary><strong>Why is voice or cloud data unavailable offline?</strong></summary>
  The PWA caches app assets and local records remain in the browser, but Gemini requests, Google APIs, authentication, and Firestore sync need a network connection.
</details>

<details>
  <summary><strong>Which command runs the checks?</strong></summary>
  Use `npm run lint` for the configured TypeScript check and `npm run build` for the Vite production build. No `test` script is currently defined.
</details>

## About the developer

<div align="center">
  <img src="docs/images/project-nipa-mark.svg" width="48" height="48" alt="Project NIPA mark" />
  <p><strong>Designed and built by Noman Karim</strong></p>
  <a href="https://github.com/nomankarim8">
    <img src="https://img.shields.io/badge/GitHub-@nomankarim8-111827?style=for-the-badge&logo=github&logoColor=10B981" alt="Visit Noman Karim's GitHub profile" />
  </a>
  <p><em>Build thoughtfully. Make the everyday a little easier.</em></p>
</div>

---

<div align="center">
  <strong>PROJECT NIPA</strong><br />
  <sub>Voice · Vision · Everyday momentum</sub><br /><br />
  Made with care by <a href="https://github.com/nomankarim8">Noman Karim</a><br />
  <a href="#top">↑ Back to top</a>
</div>
