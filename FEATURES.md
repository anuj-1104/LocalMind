# LocalMind AI — Complete End-to-End Feature Inventory (`FEATURES.md`)

**Architecture**: Sovereign Air-Gapped Mobile Client (`LocalMindMobile`) + Asynchronous Workstation Backend (`LocalMindAI-backend`) + Distribution Portal (`website`)  
**Standard**: 100% Traceability across UI, Business Logic, API Contracts, and Persistence Layer  

---

## 1. Module: Authentication & Session Management

| Feature ID | Feature Name | Location / Route | Sub-Features & Capabilities | Expected Result |
| :--- | :--- | :--- | :--- | :--- |
| **AUTH-01** | Splash Boot & Hydration | `SplashScreen.tsx` / `RootNavigator.tsx` | - Typewriter animated logo branding.<br>- Hydrates auth token from Android Keystore (`react-native-keychain`).<br>- Verifies onboarding status (`@localmind_has_onboarded`).<br>- Evaluates offline bypass flag (`isOfflineMode`). | Smoothly routes to `MainDrawer` if token exists, or `WelcomeScreen` / `OnboardingScreen` after 1.2s delay without layout flicker. |
| **AUTH-02** | Onboarding Carousel | `OnboardingScreen.tsx` (`AuthNavigator`) | - 3-step feature walkthrough (Private SLM, Document RAG, Air-Gap).<br>- Horizontal paging with animated dot indicators.<br>- "Skip" action and "Get Started" CTA.<br>- Sets `@localmind_has_onboarded` in `settingsStore`. | Persists completion flag to `AsyncStorage` and navigates directly to `WelcomeScreen`. |
| **AUTH-03** | Welcome Landing | `WelcomeScreen.tsx` (`AuthNavigator`) | - Sovereign AI feature value props.<br>- "Sign In" button (navigates to `Login`).<br>- "Create Account" button (navigates to `Register`).<br>- "Continue Offline" bypass button. | Routes to chosen authentication path; "Continue Offline" immediately sets `isOfflineMode = true` and unlocks local UI. |
| **AUTH-04** | User Registration | `RegisterScreen.tsx` (`AuthNavigator`) | - Input fields: Full Name, Email, Password, Confirm Password.<br>- Live password strength meter (Weak/Medium/Strong).<br>- Password match validation.<br>- API Mutation: `POST /api/auth/register`.<br>- Error shake feedback and helper text. | Creates user account in `db.users`, returns JWT access/refresh tokens, stores them in Keystore, and transitions into `MainDrawer`. |
| **AUTH-05** | User Login | `LoginScreen.tsx` (`AuthNavigator`) | - Email and password input fields.<br>- "Fill Demo Credentials" one-tap helper.<br>- Password visibility eye toggle.<br>- API Mutation: `POST /api/auth/login`.<br>- Rate limiting feedback handling (`HTTP 429 Retry-After`). | Validates credentials, saves tokens to Keychain, caches profile in `UserRepository`, routes to `HomeScreen`. |
| **AUTH-06** | Token Refresh & Interceptor | `api/client.ts` (`axios`) | - Axios 401 response interceptor.<br>- Queues concurrent failing requests during refresh.<br>- Calls `POST /api/auth/refresh`.<br>- Automatically retries original requests with fresh bearer token. | Seamless session continuation without kicking user to login if refresh token is valid. |
| **AUTH-07** | Secure Logout | `ProfileScreen.tsx` / `authStore.ts` | - API Call: `POST /api/auth/logout`.<br>- Adds refresh token `jti` to `db.revoked_tokens` blacklist.<br>- Clears tokens from Android Keystore.<br>- Resets `useAuthStore` and TanStack Query cache. | Rejects revoked tokens on backend, purges client memory, and safely redirects user to `WelcomeScreen`. |

---

## 2. Module: Core Navigation, Drawers & Tab Bar

| Feature ID | Feature Name | Location / Route | Sub-Features & Capabilities | Expected Result |
| :--- | :--- | :--- | :--- | :--- |
| **NAV-01** | Root Auth Gate | `RootNavigator.tsx` | - Evaluates `isAuthenticated` and `isOfflineMode`.<br>- Conditional screen rendering: `AuthNavigator` vs `MainDrawer`. | Prevents unauthenticated access to main app routes while preserving offline functionality. |
| **NAV-02** | Bottom Tab Navigation | `MainTabs.tsx` (`MainTabs`) | - 4 primary tabs: Home, Workspaces, AI Chat, Documents.<br>- Active sliding pill indicator behind focused tab.<br>- Platform safe-area bottom padding adaptation.<br>- Android `tabBarHideOnKeyboard = true`.<br>- Light haptic tick on tab selection. | Instant switching between primary domains; tab bar remains accessible without cutting off screen content. |
| **NAV-03** | Custom Navigation Drawer | `CustomDrawerContent.tsx` (`MainDrawer`) | - Displays active user profile (name, email, avatar).<br>- Real-time server connectivity badge with ping latency.<br>- Navigation links: Research Studio, Voice Assistant, Semantic Search, Server Connection, Profile, Admin.<br>- Light/Dark theme quick switch pill. | Slides smoothly from left edge (80dp swipe trigger); opens target detail screens in `MainStackNavigator`. |
| **NAV-04** | Master Detail Stack | `MainStack.tsx` (`MainStackNavigator`) | - Native stack transitions across all 15 detail screens.<br>- Deep link parameter passing (`documentId`, `workspaceId`, `sessionId`, `initialPrompt`).<br>- Dynamic screen title and back navigation header. | Smooth 60 FPS native fragment push/pop transitions on Android. |

---

## 3. Module: Home & NotebookLM Studio Dashboard

| Feature ID | Feature Name | Location / Route | Sub-Features & Capabilities | Expected Result |
| :--- | :--- | :--- | :--- | :--- |
| **HOME-01** | Studio Header & Greeting | `HomeScreen.tsx` (`Home`) | - Dynamic time-of-day greeting ("Good morning / afternoon / evening").<br>- User name display from `useLocalUser`.<br>- Server connectivity status pill with latency badge.<br>- Notification bell shortcut. | Renders personalized header; tapping connection pill navigates to `ServerConnectionScreen`. |
| **HOME-02** | Audio Overview Hero | `HomeScreen.tsx` | - Google NotebookLM style audio card.<br>- Animated audio waveform visualizer.<br>- "Generate Audio Overview" button.<br>- TTS narration controls (Play, Pause, Stop). | Synthesizes an audio briefing of recent documents and animates waveforms in sync with speech. |
| **HOME-03** | Recent Documents Carousel | `HomeScreen.tsx` | - Horizontal carousel displaying recently uploaded/indexed files.<br>- Shows file extension icon, title, size, and status badge.<br>- Empty state when no documents exist.<br>- Tap card navigation to `DocumentDetailScreen`. | Immediate access to recent knowledge files with live processing state reflection. |
| **HOME-04** | Studio Quick Actions | `HomeScreen.tsx` | - 4 action cards: Audio Overview, Document Summary, Study Quiz, Flashcards.<br>- Tap triggers contextual workflow or studio modal. | Routes directly into `WorkspaceChatScreen` or `SlidesScreen` with target action pre-selected. |
| **HOME-05** | Active Workspaces Shelf | `HomeScreen.tsx` | - Horizontal chips for top workspaces.<br>- Displays workspace name and document count.<br>- "+ Create Workspace" shortcut chip. | Quick-switches workspace context or opens workspace creator modal. |
| **HOME-06** | Pull-to-Refresh | `HomeScreen.tsx` | - Native `RefreshControl` tied to `useAppData` query refetch. | Re-queries `/api/documents`, `/api/workspaces`, and `/health` with tactile feedback. |

---

## 4. Module: Conversational AI & SSE Streaming Chat

| Feature ID | Feature Name | Location / Route | Sub-Features & Capabilities | Expected Result |
| :--- | :--- | :--- | :--- | :--- |
| **CHAT-01** | Multi-Turn Conversational UI | `ChatScreen.tsx` (`Chat`) | - Inverted chat message list rendering `UserMessage` and `AssistantMessage`.<br>- Auto-scroll on new message entry.<br>- Formatted markdown typography with inline math and tables. | Displays rich conversational thread with distinct user and assistant bubble aesthetics. |
| **CHAT-02** | Token-by-Token SSE Streaming | `ChatScreen.tsx` / `api/chat.ts` | - Server-Sent Events over HTTP POST via `react-native-sse`.<br>- Delta event listener appends chunks to message state in real time.<br>- Bypasses GZip compression via `_NoSSECompressionMiddleware`. | Instantaneous Time-to-First-Token (<350ms) with smooth animated cursor rendering. |
| **CHAT-03** | Mid-Flight Stream Stop | `ChatScreen.tsx` / `api/chat.ts` | - Dynamic "Stop Generating" button appears during generation.<br>- Calls `POST /api/chat/stop` with `client_id`.<br>- Halts backend Ollama generation thread immediately. | Streaming terminates cleanly, cursor disappears, and generated message prefix is saved to local DB. |
| **CHAT-04** | Air-Gapped Offline Fallback Chat | `ChatScreen.tsx` / `offlineAiEngine.ts` | - Activates when offline (`isConnected === false`).<br>- Performs on-device feature hashing retrieval over cached chunks.<br>- Emits simulated token stream with offline notice badge. | Enables continuous Q&A over local documents even when completely disconnected from host server. |
| **CHAT-05** | Document Context Attachment | `ChatScreen.tsx` | - Attachment pill drawer listing user documents.<br>- Select single or multiple docs as grounded context.<br>- Dispatches `document_id` in chat request payload. | Restricts LLM response grounding to selected documents with cited page numbers. |
| **CHAT-06** | Source Citation Drawer | `ChatScreen.tsx` | - Renders source pills on assistant messages carrying citations.<br>- Tap pill opens bottom sheet showing document name, page number, and similarity score.<br>- Tap citation jumps to document viewer at cited page. | Transparent citation provenance verifying response grounding. |
| **CHAT-07** | Markdown Code Syntax & Copy | `CodeBlock.tsx` | - Formatted code blocks with language tag (Python, JS, SQL, etc.).<br>- One-tap "Copy Code" action with clipboard feedback.<br>- Horizontal scrolling for long code lines. | Formats programming code with high readability and instant clipboard copy. |
| **CHAT-08** | Speech-to-Text Dictation | `ChatScreen.tsx` / `speech.ts` | - Microphone button triggers `@react-native-voice/voice`.<br>- Real-time speech transcription injected into input field.<br>- Audio amplitude indicator during recording. | Hands-free voice input transcription directly into chat composer. |
| **CHAT-09** | Text-to-Speech Narration | `ChatScreen.tsx` / `tts.ts` | - Speaker button on assistant messages triggers system TTS.<br>- Reads response aloud with word-level highlighting (`TtsHighlightText.tsx`).<br>- Play/Stop toggle. | Synchronized voice narration of AI answers. |
| **CHAT-10** | Message Actions Menu | `ChatScreen.tsx` | - Long-press message opens action sheet.<br>- Actions: Copy Text, Read Aloud, Delete Message, Share. | Allows granular message management and external sharing. |

---

## 5. Module: Conversation History & Session Management

| Feature ID | Feature Name | Location / Route | Sub-Features & Capabilities | Expected Result |
| :--- | :--- | :--- | :--- | :--- |
| **HIST-01** | Conversation History List | `ChatsScreen.tsx` (`Chats`) | - Fetches historical sessions from `localDb` / `api/chat/sessions`.<br>- Grouped by date (Today, Yesterday, Previous 7 Days, Older).<br>- Displays session title, last message preview, and relative timestamp. | Comprehensive chronological history of user interactions. |
| **HIST-02** | Real-Time History Search | `ChatsScreen.tsx` | - Instant search filter by session title or message content.<br>- Clear search input action.<br>- Empty state when no matches found. | Real-time list filtering as user types query. |
| **HIST-03** | Resume Conversation | `ChatsScreen.tsx` | - Tap conversation row navigates to `ChatScreen` with `conversationId` and `sessionId`.<br>- Hydrates full message history from `localDb.chatMessages`. | Restores past conversation state seamlessly. |
| **HIST-04** | Delete Conversation | `ChatsScreen.tsx` | - Swipe row or action sheet "Delete" action.<br>- Calls `DELETE /api/chat/sessions/{id}` on backend.<br>- Deletes session and associated messages in `localDb`. | Removes conversation from both server and local storage with confirmation prompt. |
| **HIST-05** | New Chat Action | `ChatsScreen.tsx` | - Floating Action Button (FAB) "+ New Chat". | Clears active session state and opens clean `ChatScreen`. |

---

## 6. Module: Knowledge Base & Document Management

| Feature ID | Feature Name | Location / Route | Sub-Features & Capabilities | Expected Result |
| :--- | :--- | :--- | :--- | :--- |
| **DOC-01** | Document Library Explorer | `FilesScreen.tsx` (`Files`) | - Displays list of uploaded documents.<br>- Unified model merging backend documents and local offline files.<br>- Displays file icon, title, byte size, chunk count, and status badge. | Clean, searchable overview of user's knowledge base. |
| **DOC-02** | Native File Picker Upload | `FilesScreen.tsx` / `fileService.ts` | - Native document picker supporting PDF, DOCX, TXT, CSV.<br>- Computes file checksum and copies file to app upload cache.<br>- Dispatches multipart upload: `POST /api/documents/upload`. | File uploads cleanly with progress indicator. |
| **DOC-03** | Upload Progress Polling | `FilesScreen.tsx` | - Background polling (`GET /api/documents/{id}`) with exponential backoff.<br>- Dynamic status states: `UPLOADING` $\to$ `PROCESSING` $\to$ `ANALYZED` / `FAILED`. | Real-time status updates as backend parses, chunks, and indexes document. |
| **DOC-04** | Document Actions Sheet | `FilesScreen.tsx` | - 3-dots action sheet per document.<br>- Actions: "Ask AI", "View Document", "Read Summary", "Download", "Delete". | Quick access to document tools without leaving file explorer. |
| **DOC-05** | Document Deletion | `FilesScreen.tsx` | - Confirmation dialog prevents accidental deletion.<br>- Calls `DELETE /api/documents/{id}`.<br>- Cleans up local cached file and chunks in `localDb`. | Deletes document metadata, vector index entries, and local files. |
| **DOC-06** | Document Search & Filter | `FilesScreen.tsx` | - Search bar filters documents by name and extension.<br>- Filter chips: All, PDF, DOCX, TXT. | Rapidly narrows file list in large document collections. |

---

## 7. Module: Document Inspection, Deep Analytics & Viewer

| Feature ID | Feature Name | Location / Route | Sub-Features & Capabilities | Expected Result |
| :--- | :--- | :--- | :--- | :--- |
| **VIEW-01** | Document Metadata Card | `DocumentDetailScreen.tsx` (`DocumentDetail`) | - Displays file name, type badge, total pages, chunk count, and upload date.<br>- File size formatted in KB/MB. | Clear high-level summary of document structure. |
| **VIEW-02** | AI Executive Summary | `DocumentDetailScreen.tsx` | - Fetches or generates executive summary via `GET /api/documents/{id}/summary`.<br>- Markdown rendered output.<br>- TTS read aloud action. | Concisely summarizes document contents in bullet points. |
| **VIEW-03** | Entity & Keyword Extraction | `DocumentDetailScreen.tsx` | - Calls `GET /api/documents/{id}/entities`.<br>- Displays interactive entity pills (People, Organizations, Locations, Concepts). | Highlights key entities extracted during document parsing. |
| **VIEW-04** | Table Extraction View | `DocumentDetailScreen.tsx` | - Calls `GET /api/documents/{id}/tables`.<br>- Renders extracted tabular data with horizontal scroll. | Preserves and displays document tables without formatting loss. |
| **VIEW-05** | Targeted Document Q&A | `DocumentDetailScreen.tsx` | - Inline question input or "Ask LocalMind" button.<br>- Calls `POST /api/documents/{id}/ask`.<br>- Displays direct answer with source page citation. | Instant answers grounded exclusively in the single active document. |
| **VIEW-06** | In-App PDF Viewer | `DocumentViewerScreen.tsx` (`DocumentViewer`) | - On-device PDF rendering via `react-native-pdf`.<br>- Page indicator pill (e.g., "Page 4 of 18").<br>- Jump-to-page navigation and pinch-to-zoom.<br>- Text fallback view for non-PDF or failed renders. | Full in-app document reading experience without external PDF viewer app redirect. |

---

## 8. Module: Workspaces & Domain Studio

| Feature ID | Feature Name | Location / Route | Sub-Features & Capabilities | Expected Result |
| :--- | :--- | :--- | :--- | :--- |
| **WS-01** | Knowledge Domain Grid | `WorkspacesScreen.tsx` (`Workspaces`) | - Bento cards for knowledge domains (e.g. Legal, Medical, Research).<br>- Displays workspace title, description, document count, and chunk count.<br>- Tap card opens `WorkspaceChatScreen`. | Organized categorization of documents into distinct knowledge repositories. |
| **WS-02** | Create Workspace Sheet | `WorkspacesScreen.tsx` | - Bottom sheet modal with Name, Description, and Tag selector.<br>- API Call: `POST /api/workspaces`.<br>- Form validation for non-empty title. | Creates new workspace record and refreshes grid immediately. |
| **WS-03** | Workspace Document Management | `WorkspaceChatScreen.tsx` | - Document attachment modal within workspace.<br>- Attach or detach existing documents via `POST /api/workspaces/{id}/documents`. | Dynamically scopes RAG retrieval context to attached workspace documents. |
| **WS-04** | Studio Prompt Action Chips | `WorkspaceChatScreen.tsx` | - Studio action chips: "Generate Summary", "Generate Quiz", "Study Flashcards", "Mind Map".<br>- Dispatches specialized system prompt over all workspace documents. | Synthesizes multi-document study materials with one tap. |
| **WS-05** | Workspace Audio Nebula Orb | `WorkspaceChatScreen.tsx` | - Floating voice orb modal (`AudioOrbVisualizer.tsx`).<br>- Allows continuous hands-free voice Q&A over workspace documents. | Ambient voice interaction grounded in workspace context. |
| **WS-06** | Delete Workspace | `WorkspacesScreen.tsx` | - Confirmation dialog.<br>- Calls `DELETE /api/workspaces/{id}`.<br>- Detaches documents without deleting underlying files. | Removes workspace while preserving raw documents. |

---

## 9. Module: Autonomous Deep Research Studio

| Feature ID | Feature Name | Location / Route | Sub-Features & Capabilities | Expected Result |
| :--- | :--- | :--- | :--- | :--- |
| **RES-01** | Research Topic Input & Presets | `ResearchScreen.tsx` (`Research`) | - Prompt input with quick topic suggestion chips.<br>- Form validation for non-empty research topic. | Pre-fills research query or accepts custom topic. |
| **RES-02** | Research Depth Mode Selector | `ResearchScreen.tsx` | - Visual slider / segmented selector: Quick (1 source), Comprehensive (3 sources), Deep (5 sources). | Sets depth parameter controlling RAG candidate expansion and synthesis iterations. |
| **RES-03** | Autonomous Progress Stepper | `ResearchScreen.tsx` | - Live animated stepper during synthesis (Searching $\to$ Extracting $\to$ Reranking $\to$ Synthesizing). | Real-time feedback during multi-stage research computation. |
| **RES-04** | 4-Tab Studio Briefing Explorer | `ResearchScreen.tsx` | - Segmented tabs: Briefing, Sources, Perspectives, Detailed Report.<br>- Markdown rendered synthesis with citations. | Structured, multi-faceted research report delivery. |
| **RES-05** | Research TTS Narration & Bridges | `ResearchScreen.tsx` | - Audio waveform narration of executive briefing.<br>- 1-click bridges: "Chat in Studio", "Create AI Slides", "Copy Markdown", "Share". | Seamlessly transitions research findings into interactive chat or slide deck. |

---

## 10. Module: Global Semantic Vector Search

| Feature ID | Feature Name | Location / Route | Sub-Features & Capabilities | Expected Result |
| :--- | :--- | :--- | :--- | :--- |
| **SRCH-01** | Semantic Search Bar | `SearchScreen.tsx` (`Search`) | - Search input with instant clear icon.<br>- Suggested query pills for quick discovery.<br>- Calls `POST /api/search/global` or `localRag.search`. | Executes dense semantic search across all indexed chunks in knowledge base. |
| **SRCH-02** | Similarity Threshold Slider | `SearchScreen.tsx` | - Interactive slider adjusting minimum cosine similarity threshold ($0.0 - 1.0$).<br>- Real-time result filtering based on score cutoff. | Allows user to calibrate precision vs. recall dynamically. |
| **SRCH-03** | Ranked Result Cards | `SearchScreen.tsx` | - Displays matching passages with document title, page number, and similarity badge (e.g. "94% match").<br>- Keyword highlight in excerpt snippet. | Clear relevance ranking of retrieved evidence. |
| **SRCH-04** | Search Result Actions | `SearchScreen.tsx` | - Actions: Copy Snippet, Read Aloud (TTS), Jump to Document, Open in Chat. | Immediately acts on discovered information. |

---

## 11. Module: Cosmic Nebula Audio Assistant & Voice Notes

| Feature ID | Feature Name | Location / Route | Sub-Features & Capabilities | Expected Result |
| :--- | :--- | :--- | :--- | :--- |
| **VOICE-01** | Cosmic Nebula Voice Orb | `VoiceNotesScreen.tsx` (`VoiceNotes`) | - GPU-accelerated canvas/SVG orb with counter-rotating smoke filaments.<br>- Dynamic visual states: `idle`, `listening`, `thinking`, `speaking`. | High-polish ambient voice interaction inspired by Siri / ChatGPT Voice. |
| **VOICE-02** | Real-Time Voice Dictation | `VoiceNotesScreen.tsx` / `speech.ts` | - Tap hero mic button starts recording via `@react-native-voice/voice`.<br>- Live transcription text streams onto card.<br>- Recording elapsed time counter. | Captures spoken voice notes accurately with zero cloud leakage. |
| **VOICE-03** | AI Voice Note Summarizer | `VoiceNotesScreen.tsx` | - Tap "Summarize Voice Note" button.<br>- Calls `POST /api/voice/summarize` or `OfflineAiEngine`.<br>- Extracts key takeaways, action items, and executive summary. | Condenses spoken stream of consciousness into structured action items. |
| **VOICE-04** | Note Playback & Export | `VoiceNotesScreen.tsx` | - TTS playback with word highlighting.<br>- Save note to `localDb` or share via system share sheet. | Preserves voice thoughts in personal knowledge base. |

---

## 12. Module: Presentation Slides & Flashcard Study Mode

| Feature ID | Feature Name | Location / Route | Sub-Features & Capabilities | Expected Result |
| :--- | :--- | :--- | :--- | :--- |
| **SLIDE-01** | AI Slide Deck Generator | `SlidesScreen.tsx` (`Slides`) | - Generates 5-10 slide presentation deck from document, workspace, or topic.<br>- Structured title, bullet points, key takeaways, and speaker notes. | Creates visual story presentation from dense text. |
| **SLIDE-02** | Story Presentation Mode | `SlidesScreen.tsx` | - Horizontal swipe card navigation.<br>- Instagram/Snapchat style top story progress bars.<br>- Auto-advance play/pause timer. | Smooth, engaging presentation delivery. |
| **SLIDE-03** | 3D Flashcard Study Flip | `SlidesScreen.tsx` | - Toggle "Study Flashcard Mode".<br>- Tap card triggers 3D perspective flip animation.<br>- Front: Question / Concept; Back: Explanation / Answer.<br>- "Mastered" checkmark toggle. | Interactive active-recall study tool for exam and briefing preparation. |
| **SLIDE-04** | Slide Narration & Share | `SlidesScreen.tsx` | - TTS narration of slide speaker notes.<br>- Share deck text as formatted Markdown. | Enables hands-free review and easy distribution. |

---

## 13. Module: User Profile, Appearance & Preferences

| Feature ID | Feature Name | Location / Route | Sub-Features & Capabilities | Expected Result |
| :--- | :--- | :--- | :--- | :--- |
| **PROF-01** | Profile Identity Display | `ProfileScreen.tsx` (`Profile`) | - Displays user avatar initials, full name, email, and user role.<br>- Reads from `useLocalUser` and `useMe`. | Validates user identity and role-based permissions. |
| **PROF-02** | Appearance Theme Switcher | `ProfileScreen.tsx` / `themeStore.ts` | - 3-way toggle: Light, Dark, System Default.<br>- Persisted in `AsyncStorage` (`@localmind_theme_mode`).<br>- Dynamic palette reconfiguration via `useTheme`. | Immediate theme transition without restart; adheres to WCAG AA contrast standards. |
| **PROF-03** | Voice & TTS Preferences | `ProfileScreen.tsx` | - TTS Speech Rate slider ($0.75\times$ to $1.5\times$) via `SpeedSlider.tsx`.<br>- Pitch and language preference selector.<br>- Test voice synthesis button. | Customizes voice narration speed and accent. |
| **PROF-04** | Local Storage & Cache Cleaner | `ProfileScreen.tsx` | - Displays local chunk count, message count, and document count.<br>- "Clear Cache" button flushes temporary embeddings and caches. | Reclaims device storage without deleting core user conversations. |
| **PROF-05** | Account Logout Dialog | `ProfileScreen.tsx` | - Confirmation dialog.<br>- Executes secure logout, revokes backend JWT, and navigates to `WelcomeScreen`. | Safe logout with zero lingering credentials. |

---

## 14. Module: System Administration, Diagnostics & Telemetry

| Feature ID | Feature Name | Location / Route | Sub-Features & Capabilities | Expected Result |
| :--- | :--- | :--- | :--- | :--- |
| **ADMIN-01**| RBAC Role Gate | `AdminScreen.tsx` (`Admin`) | - Role-gated screen (`role === "admin"`).<br>- Non-admin users see friendly "Admin access required" error state. | Protects sensitive workstation controls from standard users. |
| **ADMIN-02**| Subsystem Telemetry Meters | `AdminScreen.tsx` / `monitoring.ts` | - Calls `GET /api/admin/metrics`.<br>- Real-time meters for Host CPU load, RAM allocation, and Disk space. | Live server health monitoring from mobile phone. |
| **ADMIN-03**| Ollama Model Diagnostics | `AdminScreen.tsx` | - Calls `GET /api/admin/diagnostics`.<br>- Probes local Ollama instance status, active model (`qwen2.5`), and inference latency. | Confirms local SLM availability and readiness. |
| **ADMIN-04**| Database Snapshots & Optimize | `AdminScreen.tsx` | - "+ Create Snapshot" triggers `sqlite3.backup` on server.<br>- "Optimize Vector Index" defragments and re-indexes FAISS/NumPy vectors.<br>- "Clear Server Cache" flushes query and embedding caches. | Maintenance actions to keep server running at peak performance. |

---

## 15. Module: Server Connectivity, Discovery & Pairing

| Feature ID | Feature Name | Location / Route | Sub-Features & Capabilities | Expected Result |
| :--- | :--- | :--- | :--- | :--- |
| **CONN-01**| Server Host IP Configuration | `ServerConnectionScreen.tsx` | - Input field for Host Server IP and Port (e.g. `http://192.168.1.100:8000`).<br>- Persists `apiBaseUrl` in `settingsStore`. | Points mobile API client to target workstation. |
| **CONN-02**| Quick Preset Buttons | `ServerConnectionScreen.tsx` | - Presets: "Android Emulator (`10.0.2.2:8000`)", "Localhost (`127.0.0.1:8000`)", "Current LAN IP". | One-tap configuration for common development and production environments. |
| **CONN-03**| Real-Time Latency Ping Probe | `ServerConnectionScreen.tsx` | - "Test Connection" button dispatches `GET /health`.<br>- Measures exact round-trip ping latency in milliseconds.<br>- Green/Amber/Red status indicator dot. | Verifies network reachability and latency before proceeding. |
| **CONN-04**| QR Code Pairing Scanner | `ServerConnectionScreen.tsx` | - Camera scan QR code generated by backend terminal launcher (`launcher.py`).<br>- Automatically parses IP and pairs app. | Frictionless device pairing without manual IP typing. |

---

## 16. Module: Air-Gapped Offline Fallback Engine

| Feature ID | Feature Name | Location / Route | Sub-Features & Capabilities | Expected Result |
| :--- | :--- | :--- | :--- | :--- |
| **OFF-01** | Real-Time Connectivity Listener | `context/NetworkStatus.tsx` | - Monitors `@react-native-community/netinfo`.<br>- Emits online/offline state changes to store. | Reacts instantaneously to network drops. |
| **OFF-02** | Slide-Down Offline Banner | `components/OfflineBanner.tsx` | - Animated top banner slides down when offline.<br>- Reassuring message: "Offline Mode Active — Local AI Ready". | Non-disruptive notification that system is operating in air-gapped mode. |
| **OFF-03** | In-Memory Flate Decompressor | `services/documentParser.ts` | - Pure JS decompression via `fflate`.<br>- Decompresses PDF FlateDecode streams and DOCX XML archives in Hermes memory. | Extracts text from uploaded files completely offline without native OS tools. |
| **OFF-04** | Feature-Hashing Vectorizer | `services/localEmbeddings.ts` | - Generates 512-dimensional L2-normalized sparse-hash vectors using character 3-grams.<br>- Fast, deterministic cosine similarity calculation. | Provides lexical-semantic document retrieval without downloading heavy ML models. |
| **OFF-05** | Offline Local RAG Engine | `services/localRag.ts` | - 500-word rolling chunking with 50-word overlap.<br>- Computes TF-IDF and cosine similarity scores on device.<br>- Retrieves top-5 relevant passages for any query. | Delivers grounded answers and summaries offline. |

---

## 17. Module: Native Android Hardware Acceleration & Services

| Feature ID | Feature Name | Location / Route | Sub-Features & Capabilities | Expected Result |
| :--- | :--- | :--- | :--- | :--- |
| **NAT-01** | Qualcomm Hexagon DSP NPU Libs | `android/app/src/main/assets/ggml-hexagon/` | - Bundled `libggml-htp-v69.so` through `v81.so`.<br>- Enables hardware-accelerated tensor math on Snapdragon processors. | Reduces CPU thermal throttling and accelerates local inference. |
| **NAT-02** | Notification Listener Service | `LocalMindNotificationListener.kt` | - Intercepts device system notifications.<br>- Filters ongoing/system alerts and emits events to JavaScript. | Captures device notifications for AI task tracking. |
| **NAT-03** | Android Keystore Token Bridge | `react-native-keychain` | - Encrypts and stores JWT tokens inside Android hardware security module. | Credentials cannot be extracted even from rooted devices. |
| **NAT-04** | Dynamic Navigation Bar Padding | `MainTabs.tsx` / `Screen.tsx` | - Detects Android 3-button navigation vs. gesture bar insets via `react-native-safe-area-context`. | Bottom UI elements never overlap with system navigation bars. |

---

## 18. Module: Host Backend Services & API Gateway

| Feature ID | Feature Name | Location / Route | Sub-Features & Capabilities | Expected Result |
| :--- | :--- | :--- | :--- | :--- |
| **BACK-01**| SSE Zero-Compression Bypass | `main.py` (`_NoSSECompressionMiddleware`) | - Intercepts requests with `Accept: text/event-stream`.<br>- Strips `Accept-Encoding: gzip` so GZip middleware does not buffer chunks. | Guarantees instant streaming chunk delivery to mobile client. |
| **BACK-02**| Auth Rate Limiter | `routers/auth_router.py` | - Sliding-window in-memory IP rate limiter (20 requests / minute).<br>- Emits `HTTP 429` with `Retry-After` header when limit exceeded. | Protects authentication endpoints from brute-force dictionary attacks. |
| **BACK-03**| IDOR Multi-Tenant Isolation | `routers/document_router.py`, `chat_router.py` | - All document, chunk, workspace, and chat database queries filter strictly by authenticated `user_id`. | Guarantees complete data privacy and isolation between users. |
| **BACK-04**| Two-Stage Grounded RAG Pipeline | `services/rag_service.py` | - Stage 1: Dense vector search (`FAISS` / `NumpyFlatIP`) + Sparse `BM25Okapi`.<br>- Merged via Reciprocal Rank Fusion ($k=60$).<br>- Stage 2: Cross-Encoder reranking (`ms-marco-MiniLM-L-6-v2`). | High-precision passage retrieval with document/page citations. |
| **BACK-05**| Ollama SLM Inference Controller | `services/ollama_service.py` | - Dispatches generation prompts to local Ollama (`qwen2.5:1.5b` / `3b`).<br>- CPU core affinity (`DEFAULT_NUM_THREAD = 8`).<br>- Degenerative repetition loop breaker (`_has_repetition_loop`). | Fast, coherent natural language generation without runaway repetitions. |

---

## 19. Module: Custom SQLite Document Database & Backup Engine

| Feature ID | Feature Name | Location / Route | Sub-Features & Capabilities | Expected Result |
| :--- | :--- | :--- | :--- | :--- |
| **DB-01** | SQLite Document Collection API | `sqlite_collection.py` | - High-speed MongoDB-compatible API adapter (`.find()`, `.insert_one()`, `.update_one()`, `.delete_many()`).<br>- Hybrid model: extracted indexed SQL columns + JSON payload storage. | Serverless, zero-maintenance document persistence on standard SQLite. |
| **DB-02** | WAL Mode & Concurrency | `sqlite_collection.py` | - Initialized with `PRAGMA journal_mode=WAL;` and `PRAGMA synchronous=NORMAL;`. | Enables simultaneous non-blocking concurrent reads during active write transactions. |
| **DB-03** | Startup Transactional Backup | `database.py` | - Executes online snapshot (`sqlite3.backup`) on server boot.<br>- Stores dated backups in `backups/localmind_YYYYMMDD_HHMMSS.db.bak`.<br>- Retains 7 most recent snapshots automatically. | Prevents database corruption and guarantees point-in-time recovery. |

---

## 20. Module: Web Distribution & LAN Discovery Portal

| Feature ID | Feature Name | Location / Route | Sub-Features & Capabilities | Expected Result |
| :--- | :--- | :--- | :--- | :--- |
| **WEB-01** | Web Distribution Landing | `website/src/` | - Modern React 19 landing page built with Vite, Tailwind CSS v4, and Three.js 3D animations.<br>- Showcases sovereign AI architecture and feature highlights. | Engaging web portal for project presentation. |
| **WEB-02** | Direct LAN APK Download | `main.py` (`/download/apk`) | - Serves production-signed `Localmind.apk` directly over LAN HTTP.<br>- Mobile devices can download APK via browser or QR code. | Zero-friction installation on any Android phone connected to the same Wi-Fi network. |

