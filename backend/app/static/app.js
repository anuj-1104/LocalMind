/**
 * LocalMind Studio — Google NotebookLM Full Interactive Logic
 * Features:
 * - Session Chat History Loading & Switching
 * - Real-Time Glowing Typing Cursor
 * - Interactive Citation Excerpt Popover
 * - Collapsible Sources & Studio Sidebars
 * - Animated Audio Overview Player Simulation
 * - Full Google NotebookLM Material 3 Dark Theme
 */

// Global Application State
const state = {
  token: localStorage.getItem("localmind_token") || null,
  user: null,
  workspaces: [],
  currentWorkspace: null,
  documents: [],
  selectedDocIds: new Set(),
  chatSessions: [],
  sessionId: null,
  isStreaming: false,
  isPlayingAudio: false,
  audioInterval: null,
  audioSeconds: 0,
};

// Configure Marked.js for GFM Tables and line breaks
if (window.marked) {
  const renderer = new marked.Renderer();
  renderer.table = function(header, body) {
    return `<div class="table-container"><table><thead>${header}</thead><tbody>${body}</tbody></table></div>`;
  };
  marked.setOptions({
    renderer: renderer,
    gfm: true,
    breaks: true,
    pedantic: false
  });
}

// Initialize Mermaid.js
if (window.mermaid) {
  mermaid.initialize({
    startOnLoad: false,
    theme: "dark",
    securityLevel: "loose",
    themeVariables: {
      darkMode: true,
      background: "#131314",
      primaryColor: "#a8c7fa",
      primaryTextColor: "#e3e3e3",
      primaryBorderColor: "#37393b",
      lineColor: "#8ab4f8",
      secondaryColor: "#1e1f20",
      tertiaryColor: "#282a2c"
    }
  });
}

// Sanitize Mermaid code to ensure error-free rendering
function sanitizeMermaid(raw) {
  if (!raw) return "";
  let text = raw.trim();
  // Strip markdown code fences
  const match = text.match(/```(?:mermaid)?\s*([\s\S]*?)```/i);
  if (match) {
    text = match[1].trim();
  }
  // Strip introductory text before diagram keywords
  const startIdx = text.search(/^(graph|flowchart|mindmap|sequenceDiagram|classDiagram|stateDiagram|erDiagram|gantt|pie|gitGraph)\b/m);
  if (startIdx !== -1) {
    text = text.substring(startIdx).trim();
  } else if (!text.startsWith("graph ") && !text.startsWith("flowchart ")) {
    text = "graph TD\n" + text;
  }
  // Escape unquoted parentheses inside node labels e.g. [LocalMind (v1.0)] -> ["LocalMind (v1.0)"]
  text = text.replace(/\[([^"\]\n]+?\([^\)\n]+?\)[^"\]\n]*?)\]/g, '["$1"]');
  return text;
}


// Universal API Helper
async function api(path, options = {}) {
  const headers = options.headers || {};
  if (state.token) {
    headers["Authorization"] = `Bearer ${state.token}`;
  }
  if (!options.isFormData && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  const res = await fetch(path, { ...options, headers });
  if (!res.ok) {
    let errDetail = "API Error";
    try {
      const err = await res.json();
      errDetail = err.message || err.detail || JSON.stringify(err);
    } catch (_) {
      errDetail = await res.text();
    }
    throw new Error(errDetail);
  }
  return res.json();
}

// ===========================================================================
// Authentication & User Setup
// ===========================================================================
async function initAuth() {
  if (state.token) {
    try {
      const meRes = await api("/api/auth/me");
      state.user = meRes.data;
      updateUserUI();
      return;
    } catch (e) {
      state.token = null;
      localStorage.removeItem("localmind_token");
    }
  }

  // Automatic Local Desktop Researcher Login/Register
  try {
    const loginPayload = { email: "desktop_user@localmind.ai", password: "LocalDesktopPassword123!" };
    try {
      const loginRes = await api("/api/auth/login", {
        method: "POST",
        body: JSON.stringify(loginPayload),
      });
      state.token = loginRes.data.access_token;
      state.user = loginRes.data.user;
    } catch (_) {
      const regRes = await api("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({
          name: "Anuj Dalvadi",
          email: "desktop_user@localmind.ai",
          password: "LocalDesktopPassword123!",
        }),
      });
      state.token = regRes.data.access_token;
      state.user = regRes.data.user;
    }
    localStorage.setItem("localmind_token", state.token);
    updateUserUI();
  } catch (err) {
    console.error("Auth init failed:", err);
  }
}

function updateUserUI() {
  if (state.user) {
    const initials = (state.user.name || "AD").split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase();
    const avatar = document.getElementById("homeUserAvatar");
    if (avatar) avatar.textContent = initials;
  }
}

// ===========================================================================
// Routing: Home Dashboard <-> Studio Workspace
// ===========================================================================
function showHomeView() {
  document.getElementById("viewHome").style.display = "block";
  document.getElementById("viewStudio").style.display = "none";
  state.currentWorkspace = null;
  window.location.hash = "";
  loadHomeNotebooks();
}

async function openNotebook(workspaceId) {
  const ws = state.workspaces.find(w => (w.id || w._id) === workspaceId);
  if (!ws) {
    showHomeView();
    return;
  }

  state.currentWorkspace = ws;
  window.location.hash = `notebook/${workspaceId}`;

  document.getElementById("viewHome").style.display = "none";
  document.getElementById("viewStudio").style.display = "flex";

  document.getElementById("studioWorkspaceTitle").value = ws.name;
  document.getElementById("zeroStateTitle").textContent = ws.name;
  document.getElementById("zeroStateDesc").textContent = ws.description || "Grounded analysis across your attached sources. Ask questions or generate studio artifacts.";

  // Load Notebook Sources, Sessions & History
  await loadStudioDocuments();
  await loadSessionsForCurrentWorkspace();
  await loadStudioMemories();
}

// ===========================================================================
// Home Dashboard: Grid & Search
// ===========================================================================
async function loadHomeNotebooks() {
  try {
    const res = await api("/api/workspaces");
    state.workspaces = res.data || [];
    renderNotebookCards(state.workspaces);
    document.getElementById("homeNotebookCount").textContent = `${state.workspaces.length} notebooks`;
  } catch (err) {
    console.error("Failed to load notebooks:", err);
  }
}

function renderNotebookCards(workspaces) {
  const grid = document.getElementById("notebooksGrid");
  const newCard = document.getElementById("btnCardCreateNotebook");
  grid.innerHTML = "";
  grid.appendChild(newCard);

  workspaces.forEach(ws => {
    const wsId = ws.id || ws._id;
    const docCount = (ws.document_ids || []).length;
    const dateStr = ws.updated_at ? new Date(ws.updated_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "Recently updated";

    const card = document.createElement("div");
    card.className = "notebook-card";
    card.innerHTML = `
      <button class="btn-card-delete" title="Delete Notebook">🗑️</button>
      <div>
        <div class="notebook-card-icon">📓</div>
        <div class="notebook-card-title">${escapeHtml(ws.name)}</div>
        <div class="notebook-card-desc">${escapeHtml(ws.description || "No description")}</div>
      </div>
      <div class="notebook-card-footer">
        <div class="source-badge-pill">
          <span>📄</span>
          <span>${docCount} source${docCount === 1 ? "" : "s"}</span>
        </div>
        <div class="notebook-card-date">${dateStr}</div>
      </div>
    `;

    card.addEventListener("click", () => openNotebook(wsId));

    card.querySelector(".btn-card-delete").addEventListener("click", async (e) => {
      e.stopPropagation();
      if (confirm(`Delete notebook "${ws.name}"? This action cannot be undone.`)) {
        try {
          await api(`/api/workspaces/${wsId}`, { method: "DELETE" });
          await loadHomeNotebooks();
        } catch (err) {
          alert(`Failed to delete notebook: ${err.message}`);
        }
      }
    });

    grid.appendChild(card);
  });
}

// Live Search Filter
document.getElementById("homeSearchInput").addEventListener("input", (e) => {
  const query = e.target.value.toLowerCase().trim();
  if (!query) {
    renderNotebookCards(state.workspaces);
    return;
  }
  const filtered = state.workspaces.filter(ws =>
    (ws.name || "").toLowerCase().includes(query) ||
    (ws.description || "").toLowerCase().includes(query)
  );
  renderNotebookCards(filtered);
});

// ===========================================================================
// Studio Workspace: Sources Panel
// ===========================================================================
async function loadStudioDocuments() {
  if (!state.currentWorkspace) return;
  const wsId = state.currentWorkspace.id || state.currentWorkspace._id;
  const container = document.getElementById("studioSourcesList");

  try {
    const res = await api(`/api/workspaces/${wsId}/documents`);
    state.documents = res.data || [];
    state.selectedDocIds = new Set(state.documents.map(d => d.id || d._id));

    document.getElementById("sourcesBadgeCount").textContent = `(${state.documents.length})`;
    updateSourcesBatchBar();

    if (state.documents.length === 0) {
      container.innerHTML = `
        <div style="text-align: center; color: var(--md-sys-color-on-surface-muted); padding: 3rem 1rem; font-size: 0.85rem;">
          No sources attached yet.<br>Click <strong>Add source</strong> to ground this notebook.
        </div>`;
      return;
    }

    container.innerHTML = "";
    state.documents.forEach(doc => {
      const docId = doc.id || doc._id;
      const fileType = (doc.file_type || "txt").toLowerCase();
      const chunksStr = doc.total_chunks !== undefined ? `${doc.total_chunks} chunks` : "ready";

      const card = document.createElement("div");
      card.className = "source-card selected";
      card.innerHTML = `
        <input type="checkbox" class="source-item-check" data-id="${docId}" checked style="accent-color: var(--md-sys-color-primary); margin-top: 0.2rem; cursor: pointer;" />
        <div style="flex: 1; min-width: 0;">
          <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 0.25rem;">
            <span class="source-icon-badge ${fileType}">${fileType}</span>
            <button class="btn-card-delete btn-remove-doc" style="position: static; opacity: 1; padding: 0;" title="Remove">✕</button>
          </div>
          <div style="font-size: 0.88rem; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;" title="${escapeHtml(doc.original_filename)}">
            ${escapeHtml(doc.original_filename)}
          </div>
          <div style="font-size: 0.75rem; color: var(--md-sys-color-on-surface-muted); margin-top: 0.2rem;">
            ${chunksStr}
          </div>
        </div>
      `;

      // Checkbox Toggle
      const check = card.querySelector(".source-item-check");
      check.addEventListener("change", (e) => {
        e.stopPropagation();
        if (check.checked) {
          state.selectedDocIds.add(docId);
          card.classList.add("selected");
        } else {
          state.selectedDocIds.delete(docId);
          card.classList.remove("selected");
        }
        updateSourcesBatchBar();
      });

      // View details / Chunks
      card.addEventListener("click", () => inspectDocChunks(docId, doc.original_filename));

      // Remove Document
      card.querySelector(".btn-remove-doc").addEventListener("click", async (e) => {
        e.stopPropagation();
        if (confirm(`Remove "${doc.original_filename}" from this notebook?`)) {
          await api(`/api/workspaces/${wsId}/documents/${docId}`, { method: "DELETE" });
          await loadStudioDocuments();
        }
      });

      container.appendChild(card);
    });
  } catch (err) {
    console.error("Failed to load documents:", err);
  }
}

function updateSourcesBatchBar() {
  const count = state.selectedDocIds.size;
  document.getElementById("selectedCountLabel").textContent = `${count} selected`;
  document.getElementById("selectAllSources").checked = count === state.documents.length && count > 0;
  
  const indicator = document.getElementById("inputSourcesIndicator");
  if (indicator) {
    indicator.textContent = `${count} of ${state.documents.length} sources`;
  }
}

// Chunks Inspector Modal
async function inspectDocChunks(docId, filename) {
  const modal = document.getElementById("modalDocChunks");
  document.getElementById("docChunksViewerTitle").textContent = filename;
  const list = document.getElementById("docChunksList");
  const meta = document.getElementById("docChunksMeta");
  list.innerHTML = "<p style='color: var(--md-sys-color-on-surface-muted); text-align: center;'>Loading vectorized chunks...</p>";
  modal.classList.add("active");

  try {
    const res = await api(`/api/documents/${docId}/chunks`);
    const chunks = res.data || [];
    meta.textContent = `Document ID: ${docId} • Total Chunks: ${chunks.length}`;

    if (chunks.length === 0) {
      list.innerHTML = "<p style='color: var(--md-sys-color-on-surface-muted); text-align: center;'>No chunk vectors found.</p>";
      return;
    }

    list.innerHTML = "";
    chunks.forEach((c, idx) => {
      const page = c.page_number || idx + 1;
      const item = document.createElement("div");
      item.style.cssText = "background: var(--md-sys-color-surface); border: 1px solid var(--md-sys-color-outline); border-radius: 12px; padding: 0.85rem;";
      item.innerHTML = `
        <div style="font-size: 0.75rem; font-weight: 700; color: var(--md-sys-color-primary); margin-bottom: 0.35rem;">
          Chunk #${c.chunk_index !== undefined ? c.chunk_index + 1 : idx + 1} • Page ${page}
        </div>
        <div style="font-family: var(--font-mono); font-size: 0.82rem; line-height: 1.5; color: var(--md-sys-color-on-surface); white-space: pre-wrap;">
          ${escapeHtml(c.text || "")}
        </div>
      `;
      list.appendChild(item);
    });
  } catch (err) {
    list.innerHTML = `<p style='color: #f43f5e; text-align: center;'>Error: ${err.message}</p>`;
  }
}

// ===========================================================================
// Chat Sessions & History Management
// ===========================================================================
async function loadSessionsForCurrentWorkspace() {
  if (!state.currentWorkspace) return;
  const wsId = state.currentWorkspace.id || state.currentWorkspace._id;
  const select = document.getElementById("chatSessionSelect");
  select.innerHTML = '<option value="">➕ New Conversation</option>';

  try {
    const res = await api("/api/chat/sessions");
    const allSessions = res.data || [];
    // Filter sessions matching this workspace
    state.chatSessions = allSessions.filter(s => {
      const sWsId = s.workspace_id ? (s.workspace_id.id || s.workspace_id._id || s.workspace_id) : null;
      return String(sWsId) === String(wsId);
    });

    state.chatSessions.forEach(s => {
      const opt = document.createElement("option");
      const id = s.id || s._id;
      opt.value = id;
      opt.textContent = s.title || "Untitled Conversation";
      select.appendChild(opt);
    });

    // If there is an existing session, load the most recent one!
    if (state.chatSessions.length > 0) {
      const mostRecent = state.chatSessions[0];
      const recentId = mostRecent.id || mostRecent._id;
      select.value = recentId;
      await loadSessionMessages(recentId);
    } else {
      resetChatToZeroState();
    }
  } catch (err) {
    console.error("Failed to load chat sessions:", err);
  }
}

async function loadSessionMessages(sessionId) {
  state.sessionId = sessionId;
  const historyContainer = document.getElementById("studioChatHistory");
  historyContainer.innerHTML = "<p style='color: var(--md-sys-color-on-surface-muted); text-align: center; padding: 2rem;'>Loading chat history...</p>";

  try {
    const res = await api(`/api/chat/sessions/${sessionId}/messages`);
    const messages = res.data || [];

    if (messages.length === 0) {
      resetChatToZeroState();
      return;
    }

    historyContainer.innerHTML = "";
    for (const m of messages) {
      const card = appendChatBubble(m.role === "user" ? "user" : "ai", m.content);
      await postProcessBubble(card);
    }
    scrollChatToBottom();
  } catch (err) {
    historyContainer.innerHTML = `<p style='color: #f43f5e; text-align: center;'>Error loading messages: ${err.message}</p>`;
  }
}

function resetChatToZeroState() {
  const container = document.getElementById("studioChatHistory");
  container.innerHTML = "";
  const zeroState = document.getElementById("chatZeroState");
  if (zeroState) {
    container.appendChild(zeroState);
    zeroState.style.display = "block";
  }
  state.sessionId = null;
  const select = document.getElementById("chatSessionSelect");
  if (select) select.value = "";
}

// ===========================================================================
// Chat & Real-Time Glowing Typewriter SSE Streaming
// ===========================================================================
async function sendStudioChatMessage(text) {
  if (!text.trim() || state.isStreaming) return;
  const input = document.getElementById("studioChatInput");
  input.value = "";
  input.style.height = "auto";

  // Hide zero-state
  const zeroState = document.getElementById("chatZeroState");
  if (zeroState) zeroState.style.display = "none";

  const wsId = state.currentWorkspace ? (state.currentWorkspace.id || state.currentWorkspace._id) : null;

  // Append user message
  appendChatBubble("user", text);

  // Prepare Assistant bubble with blinking cursor
  const assistantBubble = appendChatBubble("ai", "");
  const contentEl = assistantBubble.querySelector(".bubble-text");
  contentEl.innerHTML = '<span class="typing-cursor"></span>';

  state.isStreaming = true;
  document.getElementById("btnStudioSend").disabled = true;

  let fullResponse = "";
  let sources = [];

  try {
    const payload = {
      message: text,
      workspace_id: wsId,
      session_id: state.sessionId,
      stream: true,
    };

    const res = await fetch("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: state.token ? `Bearer ${state.token}` : "",
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) throw new Error(`Stream error: ${res.statusText}`);

    const reader = res.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop();

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (line.startsWith("event: delta")) {
          const nextLine = lines[++i] || "";
          if (nextLine.startsWith("data:")) {
            const data = JSON.parse(nextLine.slice(5).trim());
            fullResponse += data.text || "";
            // Keep typing cursor actively glowing at the end of the streaming text!
            contentEl.innerHTML = renderMarkdown(fullResponse) + '<span class="typing-cursor"></span>';
            scrollChatToBottom();
          }
        } else if (line.startsWith("event: sources")) {
          const nextLine = lines[++i] || "";
          if (nextLine.startsWith("data:")) {
            const data = JSON.parse(nextLine.slice(5).trim());
            sources = data.sources || [];
          }
        } else if (line.startsWith("event: done")) {
          const nextLine = lines[++i] || "";
          if (nextLine.startsWith("data:")) {
            const data = JSON.parse(nextLine.slice(5).trim());
            if (data.session_id) {
              state.sessionId = data.session_id;
              // Refresh session dropdown if new session was created
              loadSessionsForCurrentWorkspace();
            }
          }
        }
      }
    }

    // Stream finished: remove typing cursor and render final markdown
    contentEl.innerHTML = renderMarkdown(fullResponse);
    await postProcessBubble(assistantBubble);

    // Attach Interactive Citation Badges
    if (sources && sources.length > 0) {
      const tray = document.createElement("div");
      tray.style.cssText = "margin-top: 0.75rem; padding-top: 0.5rem; border-top: 1px solid var(--md-sys-color-outline); display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem;";
      tray.innerHTML = `<span style="font-size: 0.72rem; color: var(--md-sys-color-on-surface-muted);">Grounding Citations:</span>`;
      sources.forEach((s, idx) => {
        const pill = document.createElement("span");
        pill.className = "citation-badge";
        pill.textContent = `[${idx + 1}] ${s.original_filename || "Document"}`;
        
        // Interactive Citation Popover on click/hover
        pill.addEventListener("click", (e) => {
          showCitationPopover(e, s);
        });

        tray.appendChild(pill);
      });
      assistantBubble.querySelector(".bubble-content-box").appendChild(tray);
    }
  } catch (err) {
    contentEl.innerHTML = `<p style="color: #f43f5e;">Error: ${err.message}</p>`;
  } finally {
    state.isStreaming = false;
    document.getElementById("btnStudioSend").disabled = false;
    scrollChatToBottom();
  }
}

// Post-process bubble to render any in-chat Mermaid diagrams
let mermaidCounter = 0;
async function postProcessBubble(card) {
  if (!window.mermaid || !card) return;
  const mermaidBlocks = card.querySelectorAll("pre code.language-mermaid, pre code.lang-mermaid");
  for (const block of mermaidBlocks) {
    const pre = block.closest("pre");
    const rawCode = block.textContent;
    const cleanCode = sanitizeMermaid(rawCode);
    const chartId = `mermaid_chart_${Date.now()}_${++mermaidCounter}`;
    try {
      const { svg } = await mermaid.render(chartId, cleanCode);
      const div = document.createElement("div");
      div.className = "mermaid-chart-card";
      div.innerHTML = `
        <div class="mermaid-chart-header">
          <span>🗺️ Concept Architecture Graph</span>
        </div>
        ${svg}
      `;
      pre.replaceWith(div);
    } catch (err) {
      console.warn("Could not render in-chat Mermaid diagram:", err);
    }
  }
}


function showCitationPopover(event, source) {
  const popover = document.getElementById("citationPopover");
  const rect = event.target.getBoundingClientRect();
  
  popover.style.display = "block";
  popover.style.left = `${Math.min(window.innerWidth - 380, Math.max(10, rect.left - 50))}px`;
  popover.style.top = `${rect.bottom + 8}px`;

  popover.innerHTML = `
    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.35rem;">
      <span style="font-weight: 700; color: var(--md-sys-color-primary);">📄 ${escapeHtml(source.original_filename)}</span>
      <button id="btnClosePopover" style="background: transparent; border: none; color: var(--md-sys-color-on-surface-muted); cursor: pointer;">✕</button>
    </div>
    <div style="color: var(--md-sys-color-on-surface-variant); font-size: 0.78rem; margin-bottom: 0.5rem;">
      Grounded chunk referenced in answer above.
    </div>
    <button id="btnPopoverInspect" class="btn-pill-primary" style="padding: 0.3rem 0.7rem; font-size: 0.75rem;">
      🔍 View All Chunks
    </button>
  `;

  document.getElementById("btnClosePopover").addEventListener("click", () => {
    popover.style.display = "none";
  });

  document.getElementById("btnPopoverInspect").addEventListener("click", () => {
    popover.style.display = "none";
    if (source.document_id) inspectDocChunks(source.document_id, source.original_filename);
  });
}

// Hide popover on outside click
document.addEventListener("click", (e) => {
  const popover = document.getElementById("citationPopover");
  if (popover && !popover.contains(e.target) && !e.target.classList.contains("citation-badge")) {
    popover.style.display = "none";
  }
});

function appendChatBubble(role, text) {
  const history = document.getElementById("studioChatHistory");
  const card = document.createElement("div");
  card.className = "chat-bubble-card";

  const isAi = role === "ai";
  const avatarClass = isAi ? "ai" : "user";
  const avatarLabel = isAi ? "✨" : "You";
  const senderName = isAi ? "NotebookLM" : "You";

  card.innerHTML = `
    <div class="bubble-avatar ${avatarClass}">${avatarLabel}</div>
    <div class="bubble-content-box">
      <div class="bubble-sender">${senderName}</div>
      <div class="bubble-text">${renderMarkdown(text)}</div>
    </div>
  `;

  history.appendChild(card);
  scrollChatToBottom();
  return card;
}

function scrollChatToBottom() {
  const history = document.getElementById("studioChatHistory");
  history.scrollTop = history.scrollHeight;
}

function renderMarkdown(txt) {
  if (!txt) return "";
  if (window.marked) return marked.parse(txt);
  return `<p>${escapeHtml(txt).replace(/\n/g, "<br>")}</p>`;
}

function escapeHtml(s) {
  const map = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return String(s || "").replace(/[&<>"']/g, m => map[m]);
}

// ===========================================================================
// Right Panel: Studio Artifacts (Audio Overview, Mind-Map, Briefing, Memory)
// ===========================================================================

// 1. Audio Overview Player Simulation
async function generateAudioOverview() {
  if (!state.currentWorkspace) return;
  const wsId = state.currentWorkspace.id || state.currentWorkspace._id;
  const playerWidget = document.getElementById("audioPlayerWidget");
  const resultDiv = document.getElementById("audioOverviewResult");
  playerWidget.style.display = "block";
  resultDiv.innerHTML = "<span style='color: var(--md-sys-color-secondary);'>🎙️ Synthesizing 2-host Deep Dive conversation...</span>";

  const prompt = (
    "Generate a lively 2-host podcast discussion (Host 1: Alex, Host 2: Jordan) reviewing the main insights from this notebook. " +
    "Format as dialogue with [Alex] and [Jordan] tags. Focus on what makes this research unique and groundbreaking."
  );

  try {
    const res = await api(`/api/workspaces/${wsId}/ask`, {
      method: "POST",
      body: JSON.stringify({ question: prompt }),
    });

    const dialogue = res.data ? res.data.answer : "Could not synthesize audio overview.";
    resultDiv.innerHTML = `
      <div style="font-weight: 700; color: #fff; margin-bottom: 0.35rem;">🎧 Podcast Transcript</div>
      <div>${renderMarkdown(dialogue)}</div>
    `;

    // Start simulated playback
    toggleAudioPlayback(true);
  } catch (err) {
    resultDiv.innerHTML = `<span style='color: #f43f5e;'>Failed: ${err.message}</span>`;
  }
}

function toggleAudioPlayback(forcePlay = false) {
  const playerWidget = document.getElementById("audioPlayerWidget");
  const btn = document.getElementById("btnPlayPauseAudio");
  const timer = document.getElementById("audioTimer");

  if (forcePlay || !state.isPlayingAudio) {
    state.isPlayingAudio = true;
    playerWidget.classList.add("audio-playing");
    btn.textContent = "⏸";

    clearInterval(state.audioInterval);
    state.audioInterval = setInterval(() => {
      state.audioSeconds++;
      const mins = Math.floor(state.audioSeconds / 60);
      const secs = String(state.audioSeconds % 60).padStart(2, "0");
      timer.textContent = `${mins}:${secs} / 2:30`;

      if (state.audioSeconds >= 150) {
        toggleAudioPlayback(false);
        state.audioSeconds = 0;
      }
    }, 1000);
  } else {
    state.isPlayingAudio = false;
    playerWidget.classList.remove("audio-playing");
    btn.textContent = "▶";
    clearInterval(state.audioInterval);
  }
}

// 2. Concept Mind-Map Generator (Mermaid.js with Zoom & Pan)
let currentMindmapScale = 1.0;

async function generateStudioMindmap() {
  if (!state.currentWorkspace) return;
  const wsId = state.currentWorkspace.id || state.currentWorkspace._id;
  const container = document.getElementById("studioMindmapArea");
  container.style.display = "flex";
  container.style.flexDirection = "column";
  container.innerHTML = "<span style='color: var(--md-sys-color-primary); font-size: 0.8rem; text-align: center; padding: 1rem;'>Building concept architecture graph with Ollama...</span>";

  try {
    const res = await api(`/api/workspaces/${wsId}/mindmap`, { method: "POST" });
    const rawCode = res.data ? res.data.mermaid : "";
    const cleanCode = sanitizeMermaid(rawCode);

    if (!cleanCode) {
      container.innerHTML = "<span style='color: var(--md-sys-color-on-surface-muted); font-size: 0.8rem;'>No mind-map data generated.</span>";
      return;
    }

    const chartId = `studio_map_${Date.now()}`;
    const { svg } = await mermaid.render(chartId, cleanCode);

    currentMindmapScale = 1.0;
    container.innerHTML = `
      <div style="width: 100%; display: flex; align-items: center; justify-content: space-between; margin-bottom: 0.5rem; padding-bottom: 0.35rem; border-bottom: 1px solid var(--md-sys-color-outline);">
        <span style="font-size: 0.75rem; color: var(--md-sys-color-primary); font-weight: 700;">Interactive Graph</span>
        <div style="display: flex; gap: 0.3rem;">
          <button id="btnZoomInMap" class="panel-toggle-btn" title="Zoom In" style="padding: 0.15rem 0.4rem; font-size: 0.8rem;">🔍+</button>
          <button id="btnZoomOutMap" class="panel-toggle-btn" title="Zoom Out" style="padding: 0.15rem 0.4rem; font-size: 0.8rem;">🔍-</button>
          <button id="btnResetMap" class="panel-toggle-btn" title="Reset Zoom" style="padding: 0.15rem 0.4rem; font-size: 0.8rem;">⟲</button>
        </div>
      </div>
      <div id="mindmapSvgWrapper" style="width: 100%; overflow: auto; display: flex; justify-content: center; transform-origin: top center; transition: transform 0.15s;">
        ${svg}
      </div>
    `;

    document.getElementById("btnZoomInMap").addEventListener("click", () => {
      currentMindmapScale += 0.2;
      document.getElementById("mindmapSvgWrapper").style.transform = `scale(${currentMindmapScale})`;
    });
    document.getElementById("btnZoomOutMap").addEventListener("click", () => {
      currentMindmapScale = Math.max(0.4, currentMindmapScale - 0.2);
      document.getElementById("mindmapSvgWrapper").style.transform = `scale(${currentMindmapScale})`;
    });
    document.getElementById("btnResetMap").addEventListener("click", () => {
      currentMindmapScale = 1.0;
      document.getElementById("mindmapSvgWrapper").style.transform = `scale(1.0)`;
    });
  } catch (err) {
    console.error("Failed to render mind-map:", err);
    container.innerHTML = `<span style='color: #f43f5e; font-size: 0.8rem;'>Failed: ${err.message}</span>`;
  }
}

// 3. Executive Briefing Document
async function generateStudioBriefing() {
  if (!state.currentWorkspace) return;
  const wsId = state.currentWorkspace.id || state.currentWorkspace._id;
  const container = document.getElementById("studioBriefingArea");
  container.style.display = "block";
  container.innerHTML = "<span style='color: var(--md-sys-color-primary); font-size: 0.8rem;'>Synthesizing comprehensive briefing...</span>";

  try {
    const res = await api(`/api/workspaces/${wsId}/summarize`, {
      method: "POST",
      body: JSON.stringify({ document_ids: Array.from(state.selectedDocIds) }),
    });

    const summary = res.data ? res.data.answer : "No summary available.";
    container.innerHTML = `
      <div style="background: var(--md-sys-color-surface-container); border: 1px solid var(--md-sys-color-outline); border-radius: 12px; padding: 0.85rem; max-height: 280px; overflow-y: auto;" class="bubble-text">
        ${renderMarkdown(summary)}
      </div>
    `;
  } catch (err) {
    container.innerHTML = `<span style='color: #f43f5e; font-size: 0.8rem;'>Failed: ${err.message}</span>`;
  }
}

// 4. Memory Vault
async function loadStudioMemories() {
  const container = document.getElementById("studioMemoryList");
  container.innerHTML = "<span style='color: var(--md-sys-color-on-surface-muted); font-size: 0.75rem;'>Loading memories...</span>";

  try {
    const res = await api("/api/memories");
    const memories = res.data || [];

    if (memories.length === 0) {
      container.innerHTML = "<span style='color: var(--md-sys-color-on-surface-muted); font-size: 0.75rem;'>No personal facts stored. Click + Add Fact.</span>";
      return;
    }

    container.innerHTML = "";
    memories.slice(0, 4).forEach(m => {
      const item = document.createElement("div");
      item.style.cssText = "background: var(--md-sys-color-surface); border: 1px solid var(--md-sys-color-outline); border-radius: 8px; padding: 0.5rem 0.7rem; font-size: 0.78rem;";
      item.innerHTML = `
        <div style="font-weight: 700; color: var(--md-sys-color-primary); margin-bottom: 0.15rem;">${escapeHtml(m.title)}</div>
        <div style="color: var(--md-sys-color-on-surface-variant);">${escapeHtml(m.content)}</div>
      `;
      container.appendChild(item);
    });
  } catch (err) {
    container.innerHTML = `<span style='color: #f43f5e; font-size: 0.75rem;'>Failed: ${err.message}</span>`;
  }
}

// 5. Mobile Offline Export
async function exportMobileOfflineJson() {
  if (!state.currentWorkspace) return;
  const wsId = state.currentWorkspace.id || state.currentWorkspace._id;
  try {
    const res = await api(`/api/workspaces/${wsId}/offline-index`);
    const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `offline_index_${wsId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  } catch (err) {
    alert(`Export failed: ${err.message}`);
  }
}

// ===========================================================================
// Event Wiring & Bootstrapping
// ===========================================================================
document.addEventListener("DOMContentLoaded", async () => {
  await initAuth();
  await loadHomeNotebooks();

  // URL Hash routing on load
  const hash = window.location.hash;
  if (hash && hash.startsWith("#notebook/")) {
    const wsId = hash.replace("#notebook/", "");
    openNotebook(wsId);
  } else {
    showHomeView();
  }

  // Back to Notebooks Button
  document.getElementById("btnBackToHome").addEventListener("click", showHomeView);

  // Collapsible Sidebars Toggle
  document.getElementById("btnToggleSources").addEventListener("click", () => {
    document.getElementById("panelSources").classList.toggle("collapsed");
  });
  document.getElementById("btnToggleStudio").addEventListener("click", () => {
    document.getElementById("panelStudio").classList.toggle("collapsed");
  });

  // Session Selector Switching
  document.getElementById("chatSessionSelect").addEventListener("change", async (e) => {
    const sId = e.target.value;
    if (sId) {
      await loadSessionMessages(sId);
    } else {
      resetChatToZeroState();
    }
  });

  // New Session Button
  document.getElementById("btnNewSession").addEventListener("click", () => {
    resetChatToZeroState();
  });

  // New Notebook Modal
  const modalNewNotebook = document.getElementById("modalNewNotebook");
  document.getElementById("btnCardCreateNotebook").addEventListener("click", () => {
    modalNewNotebook.classList.add("active");
  });
  document.getElementById("btnCloseNewNotebookModal").addEventListener("click", () => {
    modalNewNotebook.classList.remove("active");
  });
  document.getElementById("btnSubmitCreateNotebook").addEventListener("click", async () => {
    const name = document.getElementById("inputNewNotebookName").value.trim();
    const desc = document.getElementById("inputNewNotebookDesc").value.trim();
    if (!name) return alert("Please enter a notebook name.");

    try {
      const res = await api("/api/workspaces", {
        method: "POST",
        body: JSON.stringify({ name, description: desc }),
      });
      modalNewNotebook.classList.remove("active");
      document.getElementById("inputNewNotebookName").value = "";
      document.getElementById("inputNewNotebookDesc").value = "";
      await loadHomeNotebooks();
      const newWsId = res.data ? res.data.id || res.data._id : null;
      if (newWsId) openNotebook(newWsId);
    } catch (err) {
      alert(`Failed to create notebook: ${err.message}`);
    }
  });

  // Studio Title Inline Renaming
  document.getElementById("studioWorkspaceTitle").addEventListener("change", async (e) => {
    if (!state.currentWorkspace) return;
    const wsId = state.currentWorkspace.id || state.currentWorkspace._id;
    const newName = e.target.value.trim();
    if (newName) {
      await api(`/api/workspaces/${wsId}`, {
        method: "PUT",
        body: JSON.stringify({ name: newName }),
      });
      state.currentWorkspace.name = newName;
      document.getElementById("zeroStateTitle").textContent = newName;
    }
  });

  // Add Sources Modal
  const modalAddSources = document.getElementById("modalAddSources");
  const openSourceModal = () => modalAddSources.classList.add("active");
  document.getElementById("btnStudioAddSource").addEventListener("click", openSourceModal);
  document.getElementById("btnInputAttach").addEventListener("click", openSourceModal);
  document.getElementById("btnCloseAddSourcesModal").addEventListener("click", () => {
    modalAddSources.classList.remove("active");
  });

  // Modal Tabs (File vs Text)
  const tabFileBtn = document.getElementById("modalTabFileBtn");
  const tabTextBtn = document.getElementById("modalTabTextBtn");
  const paneFile = document.getElementById("modalPaneFile");
  const paneText = document.getElementById("modalPaneText");

  tabFileBtn.addEventListener("click", () => {
    tabFileBtn.style.background = "var(--md-sys-color-surface-container-highest)";
    tabFileBtn.style.color = "var(--md-sys-color-on-surface)";
    tabTextBtn.style.background = "transparent";
    tabTextBtn.style.color = "var(--md-sys-color-on-surface-variant)";
    paneFile.style.display = "block";
    paneText.style.display = "none";
  });
  tabTextBtn.addEventListener("click", () => {
    tabTextBtn.style.background = "var(--md-sys-color-surface-container-highest)";
    tabTextBtn.style.color = "var(--md-sys-color-on-surface)";
    tabFileBtn.style.background = "transparent";
    tabFileBtn.style.color = "var(--md-sys-color-on-surface-variant)";
    paneText.style.display = "block";
    paneFile.style.display = "none";
  });

  // File Upload (Drag & Drop)
  const dropZone = document.getElementById("modalDropZone");
  const fileInput = document.getElementById("modalFileInput");
  const uploadStatus = document.getElementById("modalUploadStatus");

  dropZone.addEventListener("click", () => fileInput.click());
  dropZone.addEventListener("dragover", (e) => { e.preventDefault(); dropZone.style.borderColor = "var(--md-sys-color-primary)"; });
  dropZone.addEventListener("dragleave", () => { dropZone.style.borderColor = "var(--md-sys-color-outline)"; });
  dropZone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropZone.style.borderColor = "var(--md-sys-color-outline)";
    if (e.dataTransfer.files.length) handleSourceFileUpload(e.dataTransfer.files[0]);
  });
  fileInput.addEventListener("change", () => {
    if (fileInput.files.length) handleSourceFileUpload(fileInput.files[0]);
  });

  async function handleSourceFileUpload(file) {
    if (!state.currentWorkspace) return;
    const wsId = state.currentWorkspace.id || state.currentWorkspace._id;
    uploadStatus.style.display = "block";
    uploadStatus.textContent = `Uploading & vectorizing ${file.name}...`;

    const formData = new FormData();
    formData.append("file", file);
    formData.append("workspace_id", wsId);

    try {
      const res = await api("/api/documents/upload", {
        method: "POST",
        body: formData,
        isFormData: true,
      });
      const docId = res.data ? res.data.id || res.data._id : null;
      if (docId) {
        await api(`/api/workspaces/${wsId}/documents/${docId}`, { method: "POST" });
      }
      uploadStatus.textContent = "Source grounded successfully!";
      setTimeout(() => {
        modalAddSources.classList.remove("active");
        uploadStatus.style.display = "none";
        loadStudioDocuments();
      }, 1000);
    } catch (err) {
      uploadStatus.textContent = `Failed: ${err.message}`;
    }
  }

  // Paste Text Source
  document.getElementById("btnSubmitPasteSource").addEventListener("click", async () => {
    if (!state.currentWorkspace) return;
    const wsId = state.currentWorkspace.id || state.currentWorkspace._id;
    const title = document.getElementById("modalPasteTitle").value.trim() || "Notes.txt";
    const content = document.getElementById("modalPasteContent").value.trim();
    if (!content) return alert("Content cannot be empty.");

    try {
      const res = await api("/api/documents/text", {
        method: "POST",
        body: JSON.stringify({ filename: title, content, workspace_id: wsId }),
      });
      const docId = res.data ? res.data.id || res.data._id : null;
      if (docId) {
        await api(`/api/workspaces/${wsId}/documents/${docId}`, { method: "POST" });
      }
      modalAddSources.classList.remove("active");
      document.getElementById("modalPasteTitle").value = "";
      document.getElementById("modalPasteContent").value = "";
      await loadStudioDocuments();
    } catch (err) {
      alert(`Failed to save: ${err.message}`);
    }
  });

  // Select all sources
  document.getElementById("selectAllSources").addEventListener("change", (e) => {
    const checked = e.target.checked;
    document.querySelectorAll(".source-item-check").forEach(cb => {
      cb.checked = checked;
      const card = cb.closest(".source-card");
      if (card) {
        if (checked) card.classList.add("selected");
        else card.classList.remove("selected");
      }
    });
    if (checked) {
      state.selectedDocIds = new Set(state.documents.map(d => d.id || d._id));
    } else {
      state.selectedDocIds.clear();
    }
    updateSourcesBatchBar();
  });

  // Studio Chat Input Bar
  const studioInput = document.getElementById("studioChatInput");
  studioInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendStudioChatMessage(studioInput.value);
    }
  });
  document.getElementById("btnStudioSend").addEventListener("click", () => {
    sendStudioChatMessage(studioInput.value);
  });

  // Zero-State Quick Prompt Chips
  document.querySelectorAll(".zero-chip-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const prompt = btn.getAttribute("data-prompt");
      sendStudioChatMessage(prompt);
    });
  });

  // Audio Overview Action & Simulation Player
  document.getElementById("btnGenerateAudioOverview").addEventListener("click", generateAudioOverview);
  document.getElementById("btnPlayPauseAudio").addEventListener("click", () => toggleAudioPlayback());

  // Mindmap, Briefing & Offline Export
  document.getElementById("btnTriggerMindmap").addEventListener("click", generateStudioMindmap);
  document.getElementById("btnTriggerBriefing").addEventListener("click", generateStudioBriefing);
  document.getElementById("btnTriggerOfflineExport").addEventListener("click", exportMobileOfflineJson);

  // Add Memory Modal
  const modalAddMemory = document.getElementById("modalAddMemory");
  document.getElementById("btnStudioAddMemory").addEventListener("click", () => {
    modalAddMemory.classList.add("active");
  });
  document.getElementById("btnCloseMemoryModal").addEventListener("click", () => {
    modalAddMemory.classList.remove("active");
  });
  document.getElementById("btnSubmitMemoryFact").addEventListener("click", async () => {
    const title = document.getElementById("inputMemoryTitle").value.trim();
    const content = document.getElementById("inputMemoryContent").value.trim();
    if (!content) return alert("Please enter fact content.");

    try {
      await api("/api/memories", {
        method: "POST",
        body: JSON.stringify({ title: title || "Personal Fact", content }),
      });
      modalAddMemory.classList.remove("active");
      document.getElementById("inputMemoryTitle").value = "";
      document.getElementById("inputMemoryContent").value = "";
      await loadStudioMemories();
    } catch (err) {
      alert(`Failed to save memory: ${err.message}`);
    }
  });

  // Close Doc Chunks Modal
  document.getElementById("btnCloseDocChunksModal").addEventListener("click", () => {
    document.getElementById("modalDocChunks").classList.remove("active");
  });
});
