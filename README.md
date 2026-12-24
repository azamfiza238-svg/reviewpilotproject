# 🚀 ReviewPilot — AI-Powered Google Business Review Manager

> A full-stack MERN application that centralizes Google Business Profile review management and automates customer review responses using Google Gemini AI and customizable brand tones.

---

## ✨ Features

- **🏢 Multi-Business Profile Management**
  - Manage multiple business locations from a single unified dashboard.
  - Link managed Google locations and monitor synced review counts and ratings.

- **🤖 AI-Drafted Customer Replies (Google Gemini)**
  - Seamlessly integrates with Google Gemini (`gemini-3.5-flash-lite`, `gemini-3.5-flash`) and OpenAI (`gpt-4o-mini`, `gpt-4o`) providers.
  - Tailors replies based on reviewer rating, sentiment, customer name, and specific comments.
  - Context-aware smart template fallback ensures replies can still be drafted if no API key is provided or during rate limits.

- **🎛️ Configurable AI Response Settings per Business**
  - **Tone of Voice:** Professional, Friendly, Formal, or Casual.
  - **Automated AI Drafting:** Toggle to automatically draft replies the moment new reviews arrive.
  - **Custom Instructions:** Inject custom guidelines (e.g. mention loyalty programs, dietary options, or direct support emails for negative feedback).
  - **Multi-Language Support:** English, Spanish, French, German, Urdu, Arabic.
  - **Reply Length:** Custom length slider (150 – 600 characters).

- **🔄 Google Business Profile Integration**
  - Authorize a Google account with OAuth and select a managed Business Profile location.
  - Manually sync reviews from that authorized location and publish user-approved replies to Google. Sync is on demand; this integration does not promise realtime updates.
  - Account and location lookups are cached and throttled, with bounded retries for transient errors and quota responses. This reduces repeated requests but does not bypass Google quota limits or API approval requirements.
  - OAuth tokens are encrypted at rest; sample/manual reviews are never presented as live Google reviews.
  - The Dashboard has a shortcut to add a managed location, and ReviewPilot emails the account owner after Google authorization succeeds.

- **🗄️ Database Review Management**
  - Add business details directly to the owner's MongoDB-backed profile list, or import a managed Google Business Profile location.
  - Select a registered business and use **Fetch Reviews** to read only its existing MongoDB review records. This action does not call Google APIs or create reviews.
  - Google review synchronization remains a separate, on-demand action and requires the appropriate Google Business Profile API access.

- **📡 Authenticated Live Updates**
  - Server-Sent Events refresh review counts, analytics, and notifications for the authenticated owner when new reviews are persisted.
  - Google review sync remains on demand; SSE reports ReviewPilot events and is not a claim of live Google review ingestion.

- **⭐ Review Lifecycle Management**
  - Filter reviews by Business, Sentiment (Positive / Neutral / Negative), and Status (Pending, Generated, Edited, Approved, Sent).
  - Keyword search across reviewer names and comments.
  - "Bulk Generate Pending" action to draft replies for all unhandled reviews in one click.
  - View full **AI Generation Logs** (exact prompt, model, tokens used, latency in milliseconds).

- **📊 Comprehensive Analytics & Sentiment Breakdown**
  - Real-time sentiment distribution bar (Positive %, Neutral %, Negative %).
  - Star rating distribution chart (1★ through 5★ breakdown).
  - Reply Rate percentage & Average Rating calculation.
  - AI assistant performance monitoring (total generations, token usage, average generation speed).

- **📋 Audit Trail & Webhook Monitoring**
  - Complete immutable audit logs for all security and operational actions.
  - Real-time Webhook event logger (`review.created`, `review.replied`, `review.approved`, `business.created`).
  - Inspect JSON event payloads directly from the UI.

- **🔐 Authentication & User Account Settings**
  - JWT-based authentication with bcrypt password hashing.
  - In-app profile modal to update user name, email, and change password.

---

## 🛠️ Tech Stack

- **Backend:** Node.js, Express 5, Mongoose 9, MongoDB Atlas, JSON Web Token (JWT), bcryptjs, express-validator, Helmet, Morgan.
- **AI Engine:** Google Gemini REST API (`gemini-3.5-flash-lite`, `gemini-3.5-flash`) or OpenAI REST API (`gpt-4o-mini`, `gpt-4o`).
- **Frontend:** React 19, Vite 8, Recharts 3, React Router 7, React Hot Toast, Axios.
- **Design System:** Custom dark theme with CSS custom properties, responsive grid, and custom modals.

---

## 📂 Project Structure

```
Reviewpilot/
├── config/
│   └── db.js                       # Mongoose connection with resilient retry logic
├── controllers/
│   ├── analyticsController.js      # Aggregations, snapshots, overview
│   ├── auditLogController.js       # Audit logs & webhook event queries
│   ├── authController.js           # Register, login, profile & password updates
│   ├── businessController.js       # Business CRUD, settings, Google sync
│   ├── notificationController.js   # In-app notifications
│   └── reviewController.js         # Reviews CRUD, AI drafting, publish, delete
├── middleware/
│   ├── auth.js                     # JWT verification & role authorization
│   ├── errorHandler.js             # Global error handler
│   └── validate.js                 # express-validator rules
├── models/
│   ├── AiGenerationLog.js          # AI prompt, tokens, duration, status
│   ├── AnalyticsSnapshot.js        # Time-series business analytics
│   ├── AuditLog.js                 # System action audit trail
│   ├── Business.js                 # Business profiles
│   ├── GoogleConnection.js         # OAuth credentials & sync state
│   ├── GoogleOAuthState.js         # Short-lived, one-time OAuth state
│   ├── Notification.js             # In-app alerts
│   ├── ResponseSetting.js          # Per-business AI tone & auto-reply config
│   ├── Review.js                   # Customer reviews & response status
│   ├── User.js                     # User accounts & roles
│   └── WebhookEvent.js             # Webhook event delivery logs
├── routes/
│   ├── analyticsRoutes.js
│   ├── auditLogRoutes.js
│   ├── authRoutes.js
│   ├── businessRoutes.js
│   ├── notificationRoutes.js
│   └── reviewRoutes.js
├── services/
│   ├── aiService.js                # Gemini API integration & template fallback
│   └── googleBusinessProfile.js    # Google OAuth, encrypted tokens, GBP API calls
├── utils/
│   └── webhook.js                  # Asynchronous webhook logger
├── server.js                       # Express app entrypoint
├── client/                         # React + Vite frontend
│   ├── src/
│   │   ├── api/                    # Axios instance with auth interceptors
│   │   ├── components/             # Sidebar, TopBar, ProtectedRoute, Spinner
│   │   ├── context/                # AuthContext
│   │   ├── pages/                  # Dashboard, Businesses, Reviews, Analytics, etc.
│   │   └── App.jsx                 # Routes & layout definition
│   └── package.json
└── package.json
```

---

## ⚙️ Quick Start

### 1. Prerequisites
- **Node.js**: v18+ (Node v20+ recommended)
- **MongoDB Atlas** account or local MongoDB instance

> **Windows PowerShell Execution Policy Note:**
> If you encounter `npm.ps1 cannot be loaded because running scripts is disabled`, run commands using `cmd /c "npm ..."` or enable script execution in PowerShell:
> ```powershell
> Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
> ```

### 2. Environment Variables (`.env`)
Create or edit `.env` in the project root:

```env
PORT=5000
NODE_ENV=development

# MongoDB Atlas connection string
MONGO_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/ReviewPilotDB?retryWrites=true&w=majority

# JWT Authentication
JWT_SECRET=your_super_secret_jwt_key_here
JWT_EXPIRES_IN=7d

# Google Gemini API Key (optional — falls back to smart templates if omitted)
GEMINI_API_KEY=your_gemini_api_key_here

# Google Business Profile OAuth (required for live review sync and publishing)
GOOGLE_CLIENT_ID=your_oauth_client_id
GOOGLE_CLIENT_SECRET=your_oauth_client_secret
GOOGLE_REDIRECT_URI=http://localhost:5000/api/businesses/google/callback
# Generate with: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
GOOGLE_TOKEN_ENCRYPTION_KEY=64_character_hex_key
```

Configure an OAuth client in Google Cloud, enable the Business Profile Account Management, Business Information, and Business Profile APIs, and add the exact redirect URI above. Google must approve your project for the Business Profile APIs; OAuth credentials alone do not guarantee access. Keep the encryption key stable and back it up securely: changing it makes stored tokens unreadable. Without these settings, the app will clearly report that the live integration is unavailable.

For Google connection confirmation emails to reach users' inboxes, configure SMTP using `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, and `EMAIL_FROM`. In development without SMTP, ReviewPilot uses an Ethereal test inbox and logs a preview link instead of delivering to the user's mailbox.

### 3. MongoDB Atlas IP Whitelist
If you see a connection warning, ensure your public IP address is allowed in MongoDB Atlas:
1. Open [MongoDB Atlas Dashboard](https://cloud.mongodb.com/).
2. Navigate to **Security** -> **Network Access**.
3. Click **Add IP Address**.
4. Choose **Add Current IP Address** or enter `0.0.0.0/0` (Allow Access from Anywhere).

### 4. Install Dependencies
```bash
# Root dependencies
npm install

# Client dependencies
cd client
npm install
cd ..
```

### 5. Running the Application

**Run Backend Server:**
```bash
npm run server
# or
node server.js
```
*API will run at `http://localhost:5000` (Health check: `http://localhost:5000/`)*

**Run Frontend Client:**
```bash
npm run client
# or
cd client && npm run dev
```
*Frontend will open at `http://localhost:3000`*

**Build Frontend for Production:**
```bash
npm run build
```

---

## 📡 API Reference Overview

| Resource | Method | Endpoint | Description |
| :--- | :--- | :--- | :--- |
| **Auth** | `POST` | `/api/auth/register` | Register new user account |
| **Auth** | `POST` | `/api/auth/login` | Authenticate user & get JWT token |
| **Auth** | `GET` | `/api/auth/me` | Fetch active user profile |
| **Auth** | `PUT` | `/api/auth/profile` | Update profile information |
| **Auth** | `PUT` | `/api/auth/change-password` | Change user password |
| **Businesses** | `GET` | `/api/businesses` | List user businesses with stats |
| **Businesses** | `POST` | `/api/businesses` | Add a business profile owned by the authenticated user |
| **Businesses** | `GET` | `/api/businesses/google/setup-status` | Check required Google OAuth configuration (names only; protected) |
| **Businesses** | `POST` | `/api/businesses/google/connect` | Start Google OAuth before importing a managed location |
| **Businesses** | `GET` | `/api/businesses/google/locations` | List locations managed by the connected account |
| **Businesses** | `POST` | `/api/businesses/google/import` | Add a verified Google location as a business |
| **Businesses** | `GET/PUT` | `/api/businesses/:id/settings` | Get / Update AI tone & auto-reply config |
| **Businesses** | `POST` | `/api/businesses/:id/sync-reviews` | Sync authorized Google location reviews |
| **Businesses** | `POST` | `/api/businesses/:id/google-connect` | Start Google OAuth authorization |
| **Businesses** | `GET` | `/api/businesses/google/callback` | Google OAuth callback |
| **Businesses** | `GET` | `/api/businesses/:id/google-locations` | List managed Google locations |
| **Businesses** | `POST` | `/api/businesses/:id/google-location` | Link a managed location |
| **Businesses** | `POST` | `/api/businesses/:id/google-disconnect` | Revoke Google connection |
| **Reviews** | `GET` | `/api/reviews` | List reviews with filters & keyword search |
| **Reviews** | `GET` | `/api/reviews?businessId={id}` | Fetch stored reviews for an owned business |
| **Reviews** | `POST` | `/api/reviews` | Manually add review (auto-reply if enabled) |
| **Reviews** | `POST` | `/api/reviews/:id/generate-reply` | Generate AI reply via Gemini / smart template |
| **Reviews** | `PATCH` | `/api/reviews/:id/edit-reply` | Edit reply content |
| **Reviews** | `PATCH` | `/api/reviews/:id/approve` | Approve reply draft |
| **Reviews** | `PATCH` | `/api/reviews/:id/send` | Publish reply to Google Profile |
| **Reviews** | `DELETE`| `/api/reviews/:id` | Delete review record |
| **Reviews** | `POST` | `/api/reviews/bulk-generate` | Generate AI replies for all pending reviews |
| **Reviews** | `GET` | `/api/reviews/:id/logs` | Fetch AI prompt & token usage logs |
| **Analytics** | `GET` | `/api/analytics/overview/all` | Cross-business summary for dashboard |
| **Analytics** | `GET` | `/api/analytics/:businessId` | Detailed ratings & sentiment breakdown |
| **Audit Logs** | `GET` | `/api/audit-logs` | Query system audit trail |
| **Audit Logs** | `GET` | `/api/audit-logs/webhooks` | Query webhook event delivery logs |

---

## 📄 License
ISC
