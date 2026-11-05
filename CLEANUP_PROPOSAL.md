# LocalMind AI — Comprehensive Unused & Duplicate Code Audit (`CLEANUP_PROPOSAL.md`)

**Audit Date**: 2026-11-02  
**Lead Auditor**: Senior Full-Stack Engineer + QA Lead + Product Designer  
**Status**: 🛑 **AWAITING USER APPROVAL — ZERO FILES OR LINES DELETED**  

---

## 1. Feature Overlap & Duplication Analysis

### Comparison 1: `ChatScreen.tsx` vs `ChatsScreen.tsx` vs `WorkspaceChatScreen.tsx`
| Screen | File Path | Lines | Architectural Purpose | Overlap / Duplication Identified | Recommendation |
| :--- | :--- | :---: | :--- | :--- | :--- |
| **`ChatScreen`** | `src/screens/ChatScreen.tsx` | 3,130 | Active general conversation UI. | Duplicates 70%+ of SSE event handling, token delta parsing, TTS speech narration, voice dictation, and modal actions present in `WorkspaceChatScreen`. | **Merge Core**: Extract shared chat logic into `<ChatEngine />` component and `useChatStream` hook. Keep distinct route wrappers. |
| **`WorkspaceChatScreen`** | `src/screens/WorkspaceChatScreen.tsx` | 2,715 | Active workspace-scoped RAG chat UI. | Duplicates bubble rendering, keyboard listeners, audio orb modal, and message deletion action sheets from `ChatScreen`. | **Merge Core**: Share chat rendering components; preserve workspace-specific prompt action chips. |
| **`ChatsScreen`** | `src/screens/ChatsScreen.tsx` | 238 | Session history list & manager. | **No duplication with ChatScreen**. Distinct role: lists historical sessions with date grouping and deletion. | **Keep as is**: Essential navigation anchor for past conversations. |

### Comparison 2: `SearchScreen.tsx` vs `ResearchScreen.tsx`
| Screen | File Path | Lines | Architectural Purpose | Overlap / Duplication Identified | Recommendation |
| :--- | :--- | :--- | :--- | :--- |
| **`SearchScreen`** | `src/screens/SearchScreen.tsx` | 688 | Instant passage retrieval across vector embeddings. | Overlaps in prompt suggestion chips, similarity threshold filtering, and audio TTS narration with `ResearchScreen`. | **Keep Both, Share Components**: User intent is distinct (quick lookup vs. in-depth multi-source synthesis). Share audio wave and suggestion chip components. |
| **`ResearchScreen`** | `src/screens/ResearchScreen.tsx` | 1,531 | Autonomous multi-source research lab. | Contains autonomous progress stepper, depth modes (1-5), and 4-tab briefing explorer. | **Keep**: Flagship feature for deep document synthesis. |

---

## 2. Numbered Catalog of Unused & Duplicate Code

| ID | Tier | Category | Item & Location | Evidence & Why It Is Unused / Duplicated | Risk Level | Recommendation |
| :---: | :---: | :---: | :--- | :--- | :---: | :--- |
| **CL-01** | Mobile | Dependency | `@fontsource/inter` (`LocalMindMobile/package.json`) | Web-only CSS font package. Bare React Native loads `.ttf` binaries directly from `assets/fonts/Inter-*.ttf`, not CSS font imports. | **Low** | **Remove package** |
| **CL-02** | Mobile | Component | `src/components/Premium.tsx` | Legacy grab-bag file containing `PressableScale`, `ActionSheet`, `StatusChip` which are already implemented in `PressableScale.tsx`, `Chip.tsx`, and `BottomSheet.tsx`. | **Low** | **Merge & Remove** |
| **CL-03** | Mobile | Component | `src/components/AudioChatModal.tsx` | Duplicate modal overlay around `AudioOrbVisualizer`. `VoiceNotesScreen` and `WorkspaceChatScreen` already embed `AudioOrbVisualizer` directly. | **Medium** | **Merge into AudioOrbVisualizer** |
| **CL-04** | Mobile | Component | `src/components/Misc.tsx` | Legacy miscellaneous barrel with `SearchBar`, `ConfirmDialog`, `Badge`. `HeaderBar.tsx` and custom modals supersede these. | **Low** | **Consolidate into design system** |
| **CL-05** | Backend | Router | `routers/stream_router.py` | Legacy prototype router. All real streaming is handled directly by `routers/chat_router.py` via `POST /api/chat`. | **Low** | **Remove router & unmount from main.py** |
| **CL-06** | Backend | Router | `routers/automation_router.py` | Standalone task automation router. Mobile client only contains mocked task types in `useTasks`; no real scheduled automation engine exists. | **Medium** | **Deprecate or Keep for future extension** |
| **CL-07** | Backend | Router | `routers/user_graph_router.py` | Knowledge graph endpoint (`/api/user-graph`). Mobile client has zero production queries or screens consuming graph node data. | **Medium** | **Keep as optional headless API** |
| **CL-08** | Backend | Schema | `web_search: bool` in `schemas/chat_schema.py` | Unused legacy field. Marked deprecated in schema comments because sovereign air-gapped mode strictly disables external web search. | **Low** | **Remove dead field** |
| **CL-09** | Backend | Database | Unused cursor helpers in `sqlite_collection.py` | Raw legacy methods (`drop_collection`, unused aggregation stubs) from early Mongo adapter prototypes. | **Low** | **Clean up dead stubs** |
| **CL-10** | Website | Component | `RagPipeline.tsx` vs `EndToEndRagVisualizer.tsx` | Duplicate 3D visualizers representing the exact same hybrid RAG chunking and vector retrieval process. | **Low** | **Merge into single canonical visualizer** |
| **CL-11** | Website | Asset | Unused legacy screenshot assets in `website/public/` | Redundant static PNG mocks superseded by production screenshots. | **Low** | **Prune unused public assets** |

---

## 3. Protocol Notice

> [!CAUTION]
> **No code has been removed.** The system is in a **HARD PAUSE** waiting for user instructions.
> Reply with:
> - `"approve"` $\to$ removes all low/medium risk items (`CL-01` through `CL-11`).
> - `"approve 1, 2, 4, 5, 8, 10"` $\to$ removes only the selected IDs.
> - `"keep 6, 7"` $\to$ preserves specified items and removes the rest.

