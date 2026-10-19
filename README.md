<div align="center">

# 🎥 Vilo — Enterprise Real-Time Meeting Platform

<p align="center">
  <strong>Ultra-low latency real-time video conferencing, AI intelligence, and rich collaboration</strong>
</p>

[![React](https://img.shields.io/badge/Frontend-React%2019%20%2B%20Vite-61dafb.svg)](https://react.dev/)
[![Node.js](https://img.shields.io/badge/Backend-Node.js%20%2B%20Express-339933.svg)](https://nodejs.org/)
[![Socket.IO](https://img.shields.io/badge/RealTime-Socket.IO%204.8-010101.svg)](https://socket.io/)
[![WebRTC](https://img.shields.io/badge/Video-WebRTC%20Mesh-333333.svg)](https://webrtc.org/)
[![Google Gemini](https://img.shields.io/badge/AI-Gemini%202.5%20Flash-4285F4.svg)](https://ai.google.dev/)
[![License](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

</div>

---

## 🌟 Overview

**Vilo** is a modern, responsive, zero-cost-ready video conferencing platform built for high-performance virtual collaboration. It combines WebRTC peer-to-peer mesh media, robust Socket.IO signaling, real-time role-based moderation, live bilingual captions, breakout rooms, and AI-powered meeting summaries without requiring paid video infrastructure.

---

## 🚀 Key Feature Highlights

### 💬 1. Real-Time Chat & Floating Emoji Reactions
- **In-Meeting Chat**: Real-time messaging with timestamping, unread count badge when drawer is closed, sound chime notifications, and 2,000-character counter.
- **Security & Reliability**: Backend rate-limiting (10 msgs / 5 sec window) and HTML/script entity sanitization to prevent XSS. Private direct messaging with room isolation.
- **Emoji Reactions**: Floating animated reactions (👍, ❤️, 😂, 👏, 🎉, 🚀) with rate limiting (6 reactions / 3 sec) and reduced-motion accessibility support.

### 🛡️ 2. Waiting Room & Host Moderation
- **Waiting Room**: Dynamic host toggle (`waitingRoomEnabled`) to admit or reject participants individually or in bulk. Rejected participants are securely blocked from bypassing socket rooms.
- **Host Controls**: Host transfer privilege delegation, participant removal with permanent re-entry prevention for that session, meeting locking, remote mute requests, and screen-share permission toggling.
- **Audit Logging**: In-memory and database logging of critical moderation events.

### 📶 3. Network Quality & Auto-Reconnection
- **Live Stats Polling**: Local and remote WebRTC metrics polling (`pc.getStats()`) measuring Round-Trip Time (RTT), jitter, and packet loss.
- **Status Badges**: Visual indicator (Good, Fair, Poor, Disconnected) displayed directly on participant video tiles.
- **Auto-Reconnection**: Grace period for temporary socket drops with bounded exponential backoff retries, restoring meeting room state and hand-raise status.

### 📅 4. Meeting Scheduler & Email Reminders
- **Future Scheduling**: Schedule meetings with custom title, agenda, timezone, and invitee lists.
- **Calendar Invitations**: Automatic ICS calendar generation with Vilo branding.
- **Email Delivery**: Integrates seamlessly with transactional SMTP, Brevo, Gmail App Passwords, or Resend. Operates non-blockingly with honest fallback logging if email credentials are unconfigured.

### 🔴 5. In-Browser Recording & Transcripts
- **Host-Controlled Recording**: Synchronized `REC` indicator broadcast to all meeting attendees.
- **Browser-Side MediaRecorder**: Captures combined screen/camera streams locally without requiring expensive media servers. Downloadable as `.webm` / `.mp4`.
- **Searchable Transcripts**: Auto-generated speech transcripts with timestamps and speaker attribution, exportable as plain text.

### 🗣️ 6. Bilingual Live Captions (Hindi & English)
- **Speech Recognition Engine**: Real-time speech-to-text supporting both English (`en-US`) and Hindi (`hi-IN`).
- **Live Overlay**: Customizable font sizing (`S`, `M`, `L`), language selector, smooth auto-scroll, and Unicode-safe real-time socket stream (`caption:stream`).

### 🤖 7. AI Meeting Assistant (Google Gemini 2.5 Flash)
- **Automatic Meeting Summaries**: Generates executive summaries, key discussion points, and extracted action items with deadlines from meeting transcripts.
- **Zero-Cost Safeguards**: Powered by Google Gemini 2.5 Flash free tier. Operates in a clean disabled state with user guidance if `GEMINI_API_KEY` is omitted.

### 🔀 8. Breakout Rooms
- **Room Lifecycle**: Host can create breakout rooms, auto-distribute or manually assign participants, configure duration timers, and broadcast announcements into all active rooms.
- **Attendee Controls**: Seamless room transitions and one-click return to the main meeting room. Host can close all breakout rooms and recall all participants simultaneously.

### 🔔 9. Google Meet-Style Notification Sounds
- **Audio Chimes**: Soft, synthesized Web Audio API sound notifications for participant join, leave, and hand-raise events.
- **Smart Throttling & Deduplication**: Unique event IDs prevent duplicate audio playback and filter out self-triggered actions.

---

## 🛠️ Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 19, Vite, Tailwind CSS, Lucide React, Web Audio API, Web Speech API |
| **Backend** | Node.js, Express.js, Socket.IO 4.8, WebRTC Signaling Mesh |
| **Database** | MongoDB (Mongoose) with In-Memory MemoryStore Fallback |
| **Authentication** | Firebase Client & Admin SDK |
| **AI Processing** | Google Gemini 2.5 Flash (`@google/genai`) |
| **Email/Calendar** | Nodemailer (SMTP/Brevo/Gmail), ICS Generator |

---

## ⚙️ Environment Configuration

Copy `.env.example` to `.env` in the root directory:

```bash
cp .env.example .env
```

### Essential Variables:

```env
# Application Ports & URLs
PORT=3001
CLIENT_URL=http://localhost:3001
VITE_SOCKET_URL=http://localhost:3001
VITE_API_URL=/api

# Database (Optional - in-memory fallback active if absent)
MONGO_URI=mongodb://localhost:27017/vilo-meeting-platform

# Firebase Authentication (Optional)
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
FIREBASE_PROJECT_ID=
FIREBASE_CLIENT_EMAIL=
FIREBASE_PRIVATE_KEY=

# Google Gemini AI (Optional - for AI Meeting Summaries)
GEMINI_API_KEY=your_gemini_api_key_here

# Email Invitations (Optional - SMTP / Brevo / Gmail)
EMAIL_FROM="vilo@app.com"
EMAIL_FROM_NAME="Vilo Meetings"
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your_email@gmail.com
SMTP_PASS=your_app_password
SMTP_SECURE=false
```

---

## 🚦 Getting Started Locally

### 1. Install Dependencies
```bash
npm install
```

### 2. Run the Unified Development Server
```bash
npm run dev
# or
node server.js
```

The unified Express server serves the API, Socket.IO real-time engine, and Vite frontend simultaneously on:
👉 **http://localhost:3001**

---

## 🧪 Automated Testing & Verification

The platform includes full automated integration suites covering all 14 phases.

### Run Comprehensive Upgrade Test Suite (22 Tests)
```bash
node scratch/test_complete_upgrade.js
```
*Validates room join, real-time chat rate limits, script sanitization, emoji broadcast, waiting room toggles, host transfer, participant eviction, WebRTC quality metrics, recording indicator, Hindi/English live captions, and breakout room lifecycle.*

### Run Notification Sound Acceptance Suite (9 Tests)
```bash
node scratch/test_sound_system.js
```
*Validates audio event deduplication, rapid burst throttling, category toggles, room isolation, and graceful audio fallback.*

### Run Production Build Validation
```bash
npm run build
```

---

## 📡 Socket.IO Real-Time Event Architecture

| Event | Direction | Description |
|---|---|---|
| `join-meeting` | Client ➔ Server | Authenticates participant, applies waiting room gate, emits `user-joined` |
| `chat:send` / `send-chat-message` | Client ➔ Server | Rate-limited, sanitized real-time text message broadcast |
| `reaction:send` / `send-reaction` | Client ➔ Server | Rate-limited floating emoji reaction broadcast |
| `toggle-waiting-room` | Host ➔ Server | Toggles waiting room gate on or off at runtime |
| `transfer-host` | Host ➔ Server | Delegates host authority to another participant |
| `remove-participant` | Host ➔ Server | Evicts participant and blocks reconnection |
| `network-quality-update` | Client ➔ Server | Ingests WebRTC RTT and packet loss stats |
| `recording:start` / `recording:stop` | Host ➔ Server | Broadcasts meeting-wide `REC` indicator |
| `caption:send` | Client ➔ Server | Streams bilingual speech recognition tokens |
| `breakout:create-rooms` | Host ➔ Server | Initializes logical breakout subdivisions |
| `breakout:broadcast-message` | Host ➔ Server | Emits host announcement into all active breakouts |

---

## 💡 Free-Tier & Deployment Architecture

- **Zero Video Infrastructure Costs**: Standard WebRTC peer-to-peer mesh handles media streams directly between clients, eliminating expensive SFU/MCU server costs.
- **In-Memory Graceful Fallback**: If MongoDB is unavailable, Vilo automatically switches to an in-memory datastore so meetings, chat, and participants work immediately out-of-the-box.
- **Graceful Degradation**: Optional third-party services (AI summaries, SMTP email delivery) gracefully degrade without throwing unhandled exceptions or breaking core meeting video features when keys are not provided.
- **Deployment**: Ready for deployment on free-tier platforms such as Render, Railway, Fly.io, or any VPS running Node.js 18+.

---

## 📄 License
MIT License. Built with ❤️ for open, accessible collaboration.
