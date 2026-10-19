<div align="center">

# 🎥 Vilo - Real-Time Meeting Platform

<p align="center">
  <strong>Ultra-low latency real-time video meetings & enterprise collaboration</strong>
</p>

</div>

---

## ✨ Features

- 📹 **HD Video & Audio**: Real-time WebRTC multi-party calls with adaptive bitrate.
- 🔒 **Secure Authentication**: Firebase Google Authentication integration.
- 👥 **Real-Time Participant Presence**: Accurate live participant counting with WebSocket synchronization.
- 💬 **In-Call Real-Time Chat**: Public and private direct messaging during meetings.
- 🖥️ **Screen Sharing**: High-resolution screen and audio sharing.
- 🛡️ **Host Moderation**: Waiting room, passcode protection, participant muting, co-host controls, and meeting lock.
- 🎙️ **Live Transcription & Recording**: On-device speech-to-text and media recording.
- 🎨 **Modern Dark Theme UI**: Sleek, modern design with smooth animations.

---

## 🚀 Getting Started

### 1. Prerequisites
- **Node.js** (v18 or higher)
- **MongoDB** (optional; defaults to in-memory store if not connected)

### 2. Install Dependencies
```bash
npm install
```

### 3. Environment Setup
Copy `.env.example` to `.env`:
```env
PORT=3001
CLIENT_URL=http://localhost:3001
VITE_SOCKET_URL=http://localhost:3001
VITE_API_URL=/api
```

### 4. Run the Application
```bash
npm run dev
# or
node server.js
```

Open your browser at: [http://localhost:3001](http://localhost:3001)

---

## 🛠️ Tech Stack
- **Frontend**: React 19, Tailwind CSS, Lucide Icons, Vite
- **Backend**: Express.js, Socket.IO, WebRTC Signaling
- **Authentication**: Firebase Admin & Client SDK
- **Database**: MongoDB (Mongoose) + In-Memory Fallback Persistence
