/**
 * Haptic & Vibration feedback service.
 * Provides tactile feedback when AI generation completes, on slide transitions,
 * and on long-press interactions across Chat, Workspaces, and Studio tools.
 */
import { Platform, Vibration } from 'react-native';
import { useSettingsStore } from '../store/settingsStore';

export const hapticFeedback = {
  /**
   * Satisfying tactile bump pattern when AI finishes generating a response in Chat or Workspace.
   * Default active unless user explicitly disabled it in Settings.
   */
  responseComplete: () => {
    try {
      const enabled = useSettingsStore.getState().hapticsEnabled !== false;
      if (!enabled) return;

      if (Platform.OS === 'android') {
        // Crisp dual-pulse completion haptic pattern: pause 0ms, vibrate 35ms, wait 50ms, vibrate 40ms
        Vibration.vibrate([0, 35, 50, 40]);
      } else {
        Vibration.vibrate();
      }
    } catch {
      // Ignore vibration errors gracefully
    }
  },

  /**
   * Tactile vibration cue when navigating or swiping between slides in Studio Slides/Flashcards.
   */
  slideChange: () => {
    try {
      const enabled = useSettingsStore.getState().hapticsEnabled !== false;
      if (!enabled) return;

      if (Platform.OS === 'android') {
        // Distinct 28ms tactile slide click
        Vibration.vibrate(28);
      } else {
        Vibration.vibrate();
      }
    } catch {
      // Ignore vibration errors gracefully
    }
  },

  /**
   * Distinct, firm haptic pulse on long-press (e.g. copying messages, opening context menus).
   */
  longPress: () => {
    try {
      const enabled = useSettingsStore.getState().hapticsEnabled !== false;
      if (!enabled) return;

      if (Platform.OS === 'android') {
        // Firm 45ms long-press pulse
        Vibration.vibrate(45);
      } else {
        Vibration.vibrate();
      }
    } catch {
      // Ignore vibration errors gracefully
    }
  },

  /**
   * Subtle micro-click for responsive button/tab interactions.
   */
  lightTick: () => {
    try {
      const enabled = useSettingsStore.getState().hapticsEnabled !== false;
      if (!enabled) return;

      if (Platform.OS === 'android') {
        Vibration.vibrate(15);
      }
    } catch {
      // Ignore vibration errors gracefully
    }
  },

  /**
   * Medium click (used by message long-press and card actions).
   */
  mediumClick: () => {
    try {
      const enabled = useSettingsStore.getState().hapticsEnabled !== false;
      if (!enabled) return;

      if (Platform.OS === 'android') {
        Vibration.vibrate(40);
      } else {
        Vibration.vibrate();
      }
    } catch {
      // Ignore vibration errors gracefully
    }
  },

  /**
   * Test vibration pattern for settings screen.
   */
  testVibration: () => {
    try {
      if (Platform.OS === 'android') {
        Vibration.vibrate([0, 30, 40, 30]);
      } else {
        Vibration.vibrate();
      }
    } catch {
      // Ignore vibration errors gracefully
    }
  },
};
