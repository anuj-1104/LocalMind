/** Permission hooks — notifications, microphone. */
import {useCallback} from 'react';
import {ensureNotificationPermission} from '../services/notificationService';
import {speechService} from '../services/speech';

export function useNotificationPermission() {
  return useCallback(async (): Promise<boolean> => ensureNotificationPermission(), []);
}

export function useMicrophonePermission() {
  return useCallback(async (): Promise<boolean> => speechService.requestPermission(), []);
}
