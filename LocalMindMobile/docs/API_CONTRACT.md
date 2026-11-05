# API Contract Reference

All endpoints are relative to the configurable server URL (stored securely; default
`http://10.0.2.2:8000/`). Every REST response uses the envelope:

```json
{ "success": bool, "data": T | null, "message": string | null,
  "error": { "code": string, "message": string } | null, "request_id": string | null }
```

## Auth
- `POST api/auth/register` `{email,password,name}` → `LoginResponse{access_token,token_type,user}`
- `POST api/auth/login` `{email,password}` → `LoginResponse`
- `POST api/auth/refresh` `{refresh_token}` → `{access_token,refresh_token}`
- `GET api/auth/me` → `UserResponse{id,email,name,role,is_active,created_at}`
- `POST api/auth/logout` → `{success:true}`

## Chat
- `POST api/chat/message` `{session_id,message,workspace_id}` → `ChatResponse{session_id,response,uses_rag,sources}`
- `GET api/chat/sessions` → `[ConversationInfo{id,title,created_at,updated_at,user_id}]`
- `GET api/chat/sessions/{id}/messages` → `[ChatMessageDetail{id,session_id,role,content,created_at}]`
- `DELETE api/chat/sessions/{id}`
- **SSE** `api/stream/chat` `{session_id,message}` → `event: delta`/`data:{"text":..}`, `event: error`, `event: done`
- **SSE** `api/stream/documents/{id}` `{question}` → same event shape
- **SSE** `api/stream/workspaces/{id}` `{question,document_ids,summarize}` → `data:{"text":..}` or `data:{"detail":..}`
- **WS** `ws/chat?token=` (http→ws, https→wss)

## AI
- `POST api/ai/query` `{message,mode,document_ids,allow_groq,allow_web,allow_document_external_processing}` → `AIQueryResponse`
- `POST api/ai/research` `{query,depth,max_sources,allow_groq}` → `ResearchResponse`
- `POST api/ai/research/compare` `{document_id,focus_topic}` → `ResearchCompareResponse`
- `POST api/ai/agents/run` `{agent_name,prompt,document_id}` → `AgentRunResponse`
- `GET api/ai/tools` → `[AgentTool]`
- `POST api/ai/consent` `{document_id,provider,consent_granted}`
- `POST api/ai/data/analyze` `{document_id,sample_rows:500}` → `DataAnalyzeResponse`
- `POST api/ai/data/query` `{document_id,query}` → `DataQueryResponse`

## Documents
- `POST api/documents/upload` (multipart `file`)
- `POST api/documents/text` `{title,text}`
- `GET api/documents` → `[DocumentInfo]`
- `GET api/documents/{id}/status` → `DocumentStatus{document_id,status,status_message,progress,total_chunks}`
- `POST api/documents/batch-status` `{document_ids}`
- `POST api/documents/{id}/ask` `{question,top_k:5,similarity_threshold:0.35}` → `AskDocumentResponse`
- `POST api/documents/compare` `{document_ids,comparison_topic}`
- `POST api/documents/{id}/extract-entities`, `extract-tables`
- `GET api/documents/{id}/export` → `DocumentExportResponse`
- `DELETE api/documents/{id}`

## Search
- `POST api/search` `{query,top_k:5,similarity_threshold:0.35,document_type}` → `SearchResponse`
- `POST api/search/documents`
- `GET api/search/vector-stats` → `VectorStats`
- `POST api/search/vector-optimize`

## Memory / Voice / Tasks
- `POST api/memory` `{key,value,category}` • `GET api/memory` • `DELETE api/memory/{id}`
- `POST api/voice/transcribe` (multipart `file`), `POST api/voice/synthesize` `{text,voice}`
- `POST api/tasks` `{title,description,priority,due_date}` • `GET api/tasks` • `PUT api/tasks/{id}` `{status}`

## Monitoring / Devices / Workspaces
- `GET api/monitoring/server` → `ServerMetrics`; `GET api/models`; `POST api/models/pull` `{model_name}`
- `POST api/devices/register` `{device_id,device_name,platform,push_token}`; `GET api/devices`
- Workspaces: `GET/POST api/workspaces`, `GET/DELETE api/workspaces/{id}`, `POST api/workspaces/{id}/documents/{docId}`, `GET api/workspaces/{id}/offline-index`

## Mobile / Health / Admin
- `POST api/mobile/notes/sync` `{transcription}` → `{transcription,ai_summary,created_at}`
- `POST api/mobile/notifications/sync` `{notifications:[{app,title,text,timestamp}]}`
- `POST api/mobile/geofence/extract` `{prompt}` → `{task,location}`
- `GET api/health`, `GET api/health/ollama`, `GET ready` (raw)
- `GET api/admin/dashboard`, `GET api/admin/diagnostics`, `POST api/admin/snapshot/create`, `GET api/admin/snapshot/list`

## Streaming SSE event shapes
- Chat/document/workspace streams emit `data:` frames. Chat frames are preceded by an
  `event:` line (`delta` / `error` / `done`). Workspace frames embed `{"text":...}` or
  `{"detail":...}` directly in `data:`.

## Errors & Refresh
- 401 → single refresh attempt via `POST api/auth/refresh` then retry original request once.
- Failures surface user-friendly messages; chat/stream failures fall back to REST.
