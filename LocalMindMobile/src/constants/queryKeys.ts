/** React Query query keys (centralized; prevents key-drift). */
export const queryKeys = {
  me: ['me'] as const,
  conversations: ['conversations'] as const,
  documents: {
    all: ['documents'] as const,
    detail: (id: string) => ['documents', id] as const,
  },
  workspaces: {
    all: ['workspaces'] as const,
    detail: (id: string) => ['workspaces', id] as const,
    documents: (id: string) => ['workspaces', id, 'documents'] as const,
  },
  metrics: ['metrics'] as const,
  models: ['models'] as const,
  diagnostics: ['diagnostics'] as const,
  snapshots: ['snapshots'] as const,
  search: ['search'] as const,
};
