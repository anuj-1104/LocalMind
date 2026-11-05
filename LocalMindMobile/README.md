# 🚀 LocalMind Mobile — Production-Ready AI & Knowledge Assistant

> **Private, Offline-First Mobile AI Brain for Android.**  
> Powered by React Native 0.75, TypeScript, Ollama acceleration, local SQLite vector storage, and offline inference resilience.

---

## 📌 Table of Contents
1. [Architecture & Overview](#1-architecture--overview)
2. [Prerequisites & Requirements](#2-prerequisites--requirements)
3. [Environment Configuration](#3-environment-configuration)
4. [Installation](#4-installation)
5. [Running the Application](#5-running-the-application)
6. [Offline-First & Local AI Engine](#6-offline-first--local-ai-engine)
7. [Backend & Ollama Server Setup](#7-backend--ollama-server-setup)
8. [Debugging & Troubleshooting](#8-debugging--troubleshooting)
9. [Building Release APK & AAB](#9-building-release-apk--aab)
10. [Scripts & Quality Standards](#10-scripts--quality-standards)

---

## 1. Architecture & Overview

LocalMind Mobile operates under a **zero-cloud-dependency, offline-first philosophy**. User documents, notes, chat transcripts, and embeddings stay stored on the user's device.

```
LocalMindMobile/
├── src/
│   ├── api/             # Centralized HTTP client, SSE streaming, Ollama endpoints
│   ├── components/      # Design system: AppText, Button, Card, Toast, ErrorBoundary, etc.
│   ├── config/          # Environment variables & constants
│   ├── context/         # QueryClient, NetworkStatus, ToastProvider
│   ├── navigation/      # Native Stack, Bottom Tabs, Drawer, Deep Linking
│   ├── screens/         # Onboarding, Welcome, Chat, Files, Workspaces, Admin, etc.
│   ├── services/        # SQLite (localDb.ts), OfflineAiEngine, Speech/TTS, Keychain
│   ├── store/           # Zustand state management (authStore, settingsStore, themeStore)
│   ├── theme/           # Semantic tokens (colors, typography, spacing, elevations)
│   ├── types/           # Strong TypeScript interfaces & DTOs
│   └── utils/           # Formatters, validators, logger, markdown parsers
```

### Key Technical Capabilities:
- **Offline AI Engine:** Local rule-based and intent reasoning engine running without network.
- **Server Model Priority:** When connected to an active Ollama/LocalMind server, routes directly to models like `qwen2.5:3b`.
- **SQLite Vector & Message Storage:** Complete local schema (`users`, `conversations`, `messages`, `documents`, `chunks`, `voice_notes`).
- **Crash Resilience:** React `ErrorBoundary` fallback screen and non-intrusive animated `OfflineBanner`.
- **Secure Persistence:** Tokens and server credentials stored via `react-native-keychain`.

---

## 2. Prerequisites & Requirements

Ensure your development environment meets the following specifications:

| Dependency | Minimum Version | Recommended Version |
| :--- | :--- | :--- |
| **Node.js** | `>= 18.x` | `20.x LTS` |
| **npm** | `>= 9.x` | `10.x+` |
| **Java Development Kit (JDK)** | `JDK 17` | `Microsoft OpenJDK 17` |
| **Android Studio** | Hedgehog (2023.1.1)+ | Ladybug (2024.2)+ |
| **Android SDK Build-Tools** | `34.0.0` or `35.0.0` | `35.0.0` |
| **Android NDK** | `26.1.10909125` | `26.1.10909125` |
| **Platform Tools (ADB)** | `35.x` | Latest platform-tools |

---

## 3. Environment Configuration

1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. Configure your server endpoints:
   - **Android Emulator:** `http://10.0.2.2:8000/` (maps to host computer `localhost:8000`).
   - **Physical Device (Same Wi-Fi):** `http://<YOUR_HOST_LAN_IP>:8000/` (e.g., `http://192.168.1.15:8000/`).

---

## 4. Installation

Clone and install all dependencies:

```bash
cd LocalMindMobile
npm install
```

Verify that all dependencies and type bindings resolve cleanly:

```bash
npm run typecheck
```

---

## 5. Running the Application

### A. Start the Metro Bundler
```bash
npm start
```
*(Optionally use `npm start -- --reset-cache` if clearing cache)*

### B. Launch on Android Emulator or Physical Device
Make sure your emulator is booted or physical device is connected (`adb devices` shows `device`).

```bash
npm run android
```

---

## 6. Offline-First & Local AI Engine

- **Launch Offline:** On the Welcome screen, tap **"Continue in Offline Mode"** to bypass cloud authentication.
- **Local Engine (`OfflineAiEngine`):** Processes summaries, Q&A, and search tasks against locally indexed document chunks.
- **Offline Banner:** When internet or server disconnects, an animated banner slides down:
  > *"You're offline — Local AI & cached data available"*
  Without interrupting ongoing tasks or flashing aggressive modal dialogs.

---

## 7. Backend & Ollama Server Setup

To connect LocalMind Mobile to an Ollama server running locally on your PC:

1. **Start Ollama with external binding:**
   ```bash
   # Windows PowerShell
   $env:OLLAMA_HOST = "0.0.0.0"
   ollama serve
   ```
2. **Pull the model:**
   ```bash
   ollama pull qwen2.5:3b
   ```
3. **In the Mobile App:**
   - Go to **Drawer Menu > Server Connection**
   - Enter `http://10.0.2.2:8000` (for emulator) or `http://192.168.x.x:8000` (for physical device)
   - Tap **"Probe & Connect"**
   - Once connected, all chat and document embeddings automatically use server-accelerated inference.

---

## 8. Debugging & Troubleshooting

### Common Scenarios:
1. **ADB Device Offline / Disconnected:**
   ```bash
   adb kill-server
   adb server nodaemon   # or adb start-server
   adb devices
   ```
2. **Port Reverse for Physical USB Testing:**
   ```bash
   adb reverse tcp:8081 tcp:8081  # Metro
   adb reverse tcp:8000 tcp:8000  # Backend server
   ```
3. **Android Gradle Build Cache Issues:**
   ```bash
   cd android
   ./gradlew clean
   cd ..
   npm run android
   ```

---

## 9. Building Release APK & AAB

### Generate Android Debug APK:
```bash
npm run build:android:debug
# Output: android/app/build/outputs/apk/debug/app-debug.apk
```

### Generate Production Release APK:
```bash
npm run build:android:release
# Output: android/app/build/outputs/apk/release/app-release.apk
```

### Generate Production Android App Bundle (.aab) for Google Play:
```bash
cd android
./gradlew bundleRelease
# Output: android/app/build/outputs/bundle/release/app-release.aab
```

---

## 10. Scripts & Quality Standards

```bash
npm run typecheck       # Enforces TypeScript zero-error guarantee
npm run lint            # Runs ESLint code style and rules check
npm test                # Executes Jest unit tests
npm run start           # Launches React Native Metro bundler
npm run android         # Compiles and deploys to target device
```

---

*LocalMind AI — Private. Powerful. Fully Local.*
