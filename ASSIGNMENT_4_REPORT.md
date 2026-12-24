# Assignment #4: Web Application and API Testing — ReviewPilot

**Course:** Advanced Web Technologies (CSC337)  
**Project:** ReviewPilot (MERN-Stack AI Review Manager)  
**CLO-04:** Apply testing, monitoring, security, and deployment practices for web applications.

---

## 1. Unit Testing (Backend Jest & Frontend Vitest + React Testing Library)

### Backend Unit Tests (`tests/unit/`)
- [tests/unit/aiService.test.js](tests/unit/aiService.test.js): Tests `sanitizeSecrets()` (redacting Gemini `AIzaSy...`, `AQ....`, Bearer tokens, and query API keys) and `buildPrompt()` (prompt construction with business profile, rating, and tone settings).
- [tests/unit/googleCrypto.test.js](tests/unit/googleCrypto.test.js): Tests `getConfigurationStatus()` and `encryptToken()` / `decryptToken()` AES-256-GCM round-trip encryption.
- [tests/unit/middleware.test.js](tests/unit/middleware.test.js): Tests `requireIdempotency` (`MISS` on first POST, `HIT` on replay, skipping GET requests) and `authRateLimiter` headers.

### Frontend Unit Tests (`client/src/test/`)
Configured with **Vitest**, **React Testing Library**, **@testing-library/jest-dom**, **@testing-library/user-event**, and **jsdom** in [client/vite.config.js](client/vite.config.js):
- [client/src/test/Spinner.test.jsx](client/src/test/Spinner.test.jsx): Verifies spinner wrapper and element rendering.
- [client/src/test/ProtectedRoute.test.jsx](client/src/test/ProtectedRoute.test.jsx): Verifies loading spinner, unauthenticated redirect to `/login`, role-mismatch redirect to `/dashboard`, and authorized rendering.
- [client/src/test/Sidebar.test.jsx](client/src/test/Sidebar.test.jsx): Verifies standard navigation items, admin-only `Audit Logs` visibility, user profile badge, and logout flow.
- [client/src/test/LoginPage.test.jsx](client/src/test/LoginPage.test.jsx): Verifies empty-form validation, successful login redirect to `/dashboard`, 401 error message handling, and Forgot Password modal opening.

**Run commands:**
```bash
npm run test:unit
npm --prefix client test
```

---

## 2. Integration Testing (Supertest + Express + MongoDB)

Implemented in [tests/integration/authAndReviews.test.js](tests/integration/authAndReviews.test.js) using **Supertest** against the full Express app (`server.js`) and an isolated `ReviewPilotTestDB` database:
1. **Health & OpenAPI Spec:** Verifies `GET /` returns `200` with `dbStatus: 'connected'` and `GET /api/docs.json` serves the OpenAPI 3.0.3 spec.
2. **Authentication Flow:** Verifies unauthenticated `GET /api/auth/me` returns `401`, user registration sets `HttpOnly` cookie (`201`), wrong password returns `401`, valid login returns `200`, and authenticated `/api/auth/me` returns user profile.
3. **Review Lifecycle & Anti-IDOR:** Creates a business and review (`201`), enforces approval before send (`400`), edits reply draft (`200`), approves (`200`), verifies `409` when Google Business Profile is not connected, verifies cross-user anti-IDOR (`403`), and deletes review (`200`).
4. **Validation & Edge Cases:** Verifies invalid review payload returns `400`, malformed MongoDB ObjectId returns `400`, and unknown routes return `404`.
5. **Businesses, Analytics & Notifications:** Verifies listing businesses (`200`), global & business analytics (`200`), creating notifications (`201`), marking as read (`200`), and deleting (`200`).

**Run command:**
```bash
npm run test:integration
```

---

## 3. API Testing (Swagger UI & Postman)

### Swagger UI
- OpenAPI 3.0.3 specification defined in [config/swagger.js](config/swagger.js) and mounted in [server.js](server.js).
- **Interactive Swagger UI:** `http://localhost:5000/api-docs`
- **Raw OpenAPI JSON:** `http://localhost:5000/api/docs.json`

### Postman Collection
- Import [postman/ReviewPilot_API.postman_collection.json](postman/ReviewPilot_API.postman_collection.json) into Postman.
- Includes 5 folders (**Health & Docs**, **Authentication & Authorization**, **Businesses & Analytics**, **Reviews & Validation Edge Cases**, **Notifications**) with automated `pm.test(...)` assertions for status codes, JSON structure, authentication (`401`), validation errors (`400`), and edge cases (`404`, invalid ObjectId).

---

## 4. End-to-End (E2E) Testing (Playwright + Network Mocking)

Implemented in [tests/e2e/reviewpilot.spec.js](tests/e2e/reviewpilot.spec.js) with [playwright.config.js](playwright.config.js):
1. **Full Auth & Navigation Workflow:** Seeds a test user via API, signs in through the `/login` UI, verifies redirect to `/dashboard`, navigates across `/businesses`, `/reviews`, `/analytics`, `/notifications`, logs out, and opens the Forgot Password modal.
2. **Mocked AI Review Workflow (`page.route`):** Intercepts `/api/auth/me`, `/api/businesses`, `/api/reviews`, and `/api/reviews/*/generate-reply` with deterministic mock responses to validate the Reviews UI without depending on external Gemini API quotas.

**Run command (with backend on `:5000` and client on `:3000`):**
```bash
npm run test:e2e
```

---

## 5. Test Coverage & CI Integration

### Latest Observed Coverage Summary
- **Backend Jest (`npm run test:coverage`):** **4/4 suites passed (13/13 tests)**
  - Overall: `35.18%` Statements | `14.34%` Branches | `22.27%` Functions | `37.13%` Lines
  - High coverage in `server.js` (`91.78%`) and route definitions (`85%–100%` across most routes).
  - **Untested / Low-Coverage Areas:** `services/aiService.js` (`11.46%` — live Gemini API call paths), `services/realtimeService.js` (`19.04%` — SSE streaming), `utils/webhook.js` (`11.53%` — outbound webhook signing/delivery), and `routes/realtimeRoutes.js` (`58.33%`).
- **Frontend Vitest (`npm --prefix client run test:coverage`):** **4/4 files passed (12/12 tests)**
  - Overall (scoped): `26.98%` Statements | `28.12%` Branches | `19.29%` Functions | `27.12%` Lines
  - `Spinner.jsx` (`100%`), `ProtectedRoute.jsx` (`100%`), `Sidebar.jsx` (`100%` stmts / `83.33%` branches).
  - **Untested / Low-Coverage Areas:** `TopBar.jsx` (`0%`), `AuthContext.jsx` (`0%` — mocked in component unit tests), and `LoginPage.jsx` forgot/reset modal submission branches (`42.99%`).

### CI Pipeline (`.github/workflows/ci.yml`)
Created [.github/workflows/ci.yml](.github/workflows/ci.yml) with two jobs running on `push` and `pull_request` to `main`/`master`:
1. **`lint-build-and-test`:** Spins up a `mongo:7` service container, installs backend & client dependencies, runs `npm run lint`, `npm run build`, `npm run test:node`, `npm run test:coverage`, and `npm --prefix client run test:coverage`, and uploads `coverage/` + `client/coverage/` artifacts.
2. **`e2e-playwright`:** Runs after `lint-build-and-test`, installs Chromium, starts backend + Vite dev server, executes `npm run test:e2e`, and uploads `playwright-report/`.

---

## Deliverables Checklist for Submission
- [x] Unit, Integration, and E2E test scripts (`tests/`, `client/src/test/`)
- [x] Postman Collection (`postman/ReviewPilot_API.postman_collection.json`)
- [x] Swagger UI (`/api-docs` via `config/swagger.js`)
- [x] Coverage Reports (`coverage/lcov-report/index.html`, `client/coverage/index.html`)
- [x] CI Pipeline (`.github/workflows/ci.yml`)
- [ ] **Screenshots to capture before submitting:**
  1. Swagger UI at `http://localhost:5000/api-docs` (start server with `npm run server`)
  2. Postman Collection Runner results after importing `postman/ReviewPilot_API.postman_collection.json`
  3. Backend Jest & Frontend Vitest coverage HTML reports in browser
  4. GitHub Actions workflow run green checkmarks after pushing to GitHub
