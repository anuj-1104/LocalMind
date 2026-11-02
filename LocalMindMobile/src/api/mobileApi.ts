/** Voice, Tasks and Mobile-feature API modules — 100% Server-driven via backend endpoints. */
import {apiClient, unwrap} from './client';
import {ENDPOINTS} from '../constants/endpoints';
import type {ApiResponse} from '../types/api';
import type {TranscriptionResponse, VoiceNoteData} from '../types/api-models';

/* ------------------------------------------------------------------ */
/* Voice                                                               */
/* ------------------------------------------------------------------ */

export const VoiceApi = {
  async transcribe(localPath: string, name: string): Promise<TranscriptionResponse> {
    const form = new FormData();
    form.append('file', {uri: localPath, name, type: 'audio/*'} as unknown as Blob);
    const res = await apiClient.post<ApiResponse<TranscriptionResponse>>(
      ENDPOINTS.voice.transcribe,
      form,
    );
    return unwrap(res);
  },
  async synthesize(text: string, voice: string): Promise<{uri: string}> {
    const res = await apiClient.post(ENDPOINTS.voice.synthesize, {text, voice}, {responseType: 'arraybuffer'});
    return {uri: res.data};
  },
  /** Sync a voice note (STT transcription) to the backend for an AI summary. */
  async syncNote(transcription: string): Promise<VoiceNoteData> {
    const res = await apiClient.post<ApiResponse<VoiceNoteData>>(ENDPOINTS.mobile.notesSync, {
      transcription,
    });
    return unwrap(res);
  },
  /** Ask any spoken question to the backend AI and receive a spoken-optimized answer. */
  async askVoice(
    question: string,
    workspaceId?: string,
  ): Promise<{answer: string; ai_summary: string; transcription: string; id: string}> {
    const res = await apiClient.post<
      ApiResponse<{answer: string; ai_summary: string; transcription: string; id: string}>
    >(ENDPOINTS.mobile.voiceAsk, {
      question,
      workspace_id: workspaceId,
    });
    return unwrap(res);
  },
};

export const MobileApi = {};

