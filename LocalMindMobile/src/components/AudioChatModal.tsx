/**
 * AudioChatModal — Modern Full-Screen Voice & Audio Assistant Interface.
 * Styled after flagship AI voice experiences:
 *  - Atmospheric multi-stop deep violet/indigo gradient canvas
 *  - Fluid, multi-layered ethereal glowing neural orb (AudioOrbVisualizer)
 *  - Real-time speech transcription & streaming AI voice response
 *  - Live status indicators: Listening, Thinking, Speaking, Idle
 *  - Frosted glass action controls (Reset, Glowing Mic Orb, Close)
 *  - 100% offline and air-gapped local AI processing
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Modal,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  View,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from './AppText';
import { Icon } from './Icon';
import { Markdown } from './Markdown';
import { AudioOrbVisualizer, AudioOrbState } from './AudioOrbVisualizer';
import { speechService } from '../services/speech';
import { speakText, stopSpeaking, subscribeTtsState } from '../services/tts';
import { VoiceApi } from '../api';
import { hapticFeedback } from '../services/hapticService';

export interface AudioChatModalProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  onSendMessage?: (text: string) => Promise<string | void>;
  initialQuery?: string;
}

export const AudioChatModal: React.FC<AudioChatModalProps> = ({
  visible,
  onClose,
  title = 'LocalMind',
  subtitle = 'Air-Gapped Voice Assistant',
  onSendMessage,
  initialQuery = '',
}) => {
  const insets = useSafeAreaInsets();

  // State management
  const [orbState, setOrbState] = useState<AudioOrbState>('idle');
  const [transcript, setTranscript] = useState(initialQuery);
  const [aiResponse, setAiResponse] = useState('');
  const [activeSpeaker, setActiveSpeaker] = useState<'user' | 'ai'>('user');

  // Synchronize orbState with real-time TTS playback
  useEffect(() => {
    const unsub = subscribeTtsState(s => {
      if (!s.isSpeaking && orbState === 'speaking') {
        setOrbState('idle');
      }
    });
    return () => unsub();
  }, [orbState]);

  // Mic button pulse animation
  const micPulse = useRef(new Animated.Value(1)).current;

  // Cleanup on close
  const handleClose = useCallback(() => {
    hapticFeedback.lightTick();
    speechService.stop().catch(() => {});
    stopSpeaking().catch(() => {});
    setOrbState('idle');
    onClose();
  }, [onClose]);

  // Pulse animation for mic button when listening
  useEffect(() => {
    let anim: Animated.CompositeAnimation | null = null;
    if (orbState === 'listening') {
      anim = Animated.loop(
        Animated.sequence([
          Animated.timing(micPulse, {
            toValue: 1.14,
            duration: 600,
            useNativeDriver: true,
          }),
          Animated.timing(micPulse, {
            toValue: 1,
            duration: 600,
            useNativeDriver: true,
          }),
        ]),
      );
      anim.start();
    } else {
      micPulse.setValue(1);
    }
    return () => anim?.stop();
  }, [micPulse, orbState]);

  // Handle AI execution after speech finishes
  const executeQuery = useCallback(
    async (text: string) => {
      const cleanText = text.trim();
      if (!cleanText) {
        setOrbState('idle');
        return;
      }

      setOrbState('thinking');
      setActiveSpeaker('ai');

      try {
        let replyText = '';
        if (onSendMessage) {
          const res = await onSendMessage(cleanText);
          if (typeof res === 'string' && res.trim() && res !== 'Spoken query processed with workspace context.') {
            replyText = res;
          }
        }

        if (!replyText) {
          const res = await VoiceApi.askVoice(cleanText);
          replyText = res?.answer || res?.ai_summary || 'I answered your question.';
        }

        setAiResponse(replyText);
        setOrbState('speaking');
        await speakText(replyText, 'voice_chat_reply');
        setOrbState('idle');
      } catch (e) {
        setAiResponse('Unable to complete request. Please try again.');
        setOrbState('idle');
      }
    },
    [onSendMessage],
  );

  // Toggle listening
  const toggleListening = useCallback(async () => {
    hapticFeedback.mediumClick();

    if (orbState === 'speaking') {
      await stopSpeaking();
      setOrbState('idle');
      return;
    }

    if (orbState === 'listening') {
      await speechService.stop();
      setOrbState('idle');
      if (transcript.trim()) {
        void executeQuery(transcript);
      }
      return;
    }

    const granted = await speechService.requestPermission();
    if (!granted) {
      return;
    }

    setTranscript('');
    setActiveSpeaker('user');
    setOrbState('listening');

    speechService.register({
      onListeningChange: listening => {
        if (!listening) {
          // Finished listening
        }
      },
      onPartialResult: text => {
        if (text) {
          setTranscript(text);
        }
      },
      onResult: async text => {
        const finalText = text || transcript;
        setTranscript(finalText);
        setOrbState('thinking');
        void executeQuery(finalText);
      },
      onError: () => {
        setOrbState('idle');
      },
    });

    try {
      await speechService.start();
    } catch {
      setOrbState('idle');
    }
  }, [executeQuery, orbState, transcript]);

  // Reset conversation
  const handleReset = useCallback(() => {
    hapticFeedback.lightTick();
    speechService.stop().catch(() => {});
    stopSpeaking().catch(() => {});
    setTranscript('');
    setAiResponse('');
    setOrbState('idle');
    setActiveSpeaker('user');
  }, []);

  const toggleListeningRef = useRef(toggleListening);
  toggleListeningRef.current = toggleListening;

  // Auto-start listening on mount if visible
  useEffect(() => {
    if (visible) {
      const timer = setTimeout(() => {
        void toggleListeningRef.current();
      }, 350);
      return () => clearTimeout(timer);
    } else {
      speechService.stop().catch(() => {});
      stopSpeaking().catch(() => {});
      setOrbState('idle');
    }
  }, [visible]);

  // Derived status banner text
  const getStatusText = () => {
    switch (orbState) {
      case 'listening':
        return "I'm listening...";
      case 'thinking':
        return 'Thinking...';
      case 'speaking':
        return 'Speaking...';
      default:
        return 'Tap microphone to speak';
    }
  };

  if (!visible) {
    return null;
  }

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent={false}
      onRequestClose={handleClose}
      statusBarTranslucent>
      <View style={styles.container}>
        <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />

        {/* ── Immersive Multi-Stop Atmospheric Gradient ── */}
        <LinearGradient
          colors={['#1F1138', '#140A26', '#0A0514']}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={StyleSheet.absoluteFillObject}
        />

        {/* ── Top App Bar ── */}
        <View style={[styles.topBar, { paddingTop: Math.max(insets.top, 20) }]}>
          {/* Back Button */}
          <Pressable
            onPress={handleClose}
            style={({ pressed }) => [styles.circleBtn, pressed && styles.btnPressed]}
            accessibilityLabel="Close voice mode">
            <Icon name="chevron-left" size={26} color="#E2E8F0" />
          </Pressable>

          {/* Assistant Title & Identity */}
          <View style={styles.headerTitleWrap}>
            <AppText style={styles.headerTitle} weight="bold">
              {title}
            </AppText>
            <AppText style={styles.headerSubtitle} weight="medium">
              {subtitle}
            </AppText>
          </View>

          {/* Reset / Options Button */}
          <Pressable
            onPress={handleReset}
            style={({ pressed }) => [styles.circleBtn, pressed && styles.btnPressed]}
            accessibilityLabel="Reset conversation">
            <Icon name="reload" size={20} color="#CBD5E1" />
          </Pressable>
        </View>

        {/* ── Status Banner Above Orb ── */}
        <View style={styles.statusSection}>
          <AppText style={styles.statusText} weight="medium">
            {getStatusText()}
          </AppText>
        </View>

        {/* ── Center Luminous Neural Fluid Orb ── */}
        <View style={styles.orbContainer}>
          <AudioOrbVisualizer state={orbState} size={250} />
        </View>

        {/* ── Live Transcript / Response Subtitle Section ── */}
        <View style={styles.transcriptContainer}>
          <ScrollView
            contentContainerStyle={styles.transcriptScrollContent}
            showsVerticalScrollIndicator={false}>
            {activeSpeaker === 'user' && transcript ? (
              <AppText style={styles.userTranscriptText} align="center" weight="medium">
                "{transcript}"
              </AppText>
            ) : activeSpeaker === 'ai' && aiResponse ? (
              <View style={styles.aiMarkdownWrapper}>
                <Markdown
                  content={aiResponse}
                  baseColor="#F1F5F9"
                />
              </View>
            ) : (
              <AppText style={styles.placeholderText} align="center">
                Ask a question about your documents, summarize notes, or talk naturally.
              </AppText>
            )}
          </ScrollView>
        </View>

        {/* ── Bottom Controls Bar ── */}
        <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom + 16, 32) }]}>
          {/* Left: Refresh / Restart button */}
          <Pressable
            onPress={handleReset}
            style={({ pressed }) => [styles.controlSideBtn, pressed && styles.btnPressed]}
            accessibilityLabel="Restart">
            <Icon name="reload" size={24} color="#CBD5E1" />
          </Pressable>

          {/* Center: Hero Pulsing Voice Mic Button */}
          <View style={styles.micButtonWrap}>
            {orbState === 'listening' && (
              <Animated.View
                style={[
                  styles.micGlowRing,
                  {
                    transform: [{ scale: micPulse }],
                  },
                ]}
              />
            )}
            <Pressable
              onPress={() => void toggleListening()}
              style={({ pressed }) => [
                styles.micHeroBtn,
                pressed && styles.btnPressed,
              ]}
              accessibilityLabel={orbState === 'listening' ? 'Stop listening' : 'Start speaking'}>
              <LinearGradient
                colors={
                  orbState === 'listening'
                    ? ['#A78BFA', '#7C3AED', '#6D28D9']
                    : orbState === 'speaking'
                    ? ['#34D399', '#059669', '#047857']
                    : ['#8B5CF6', '#6366F1', '#4F46E5']
                }
                start={{ x: 0.1, y: 0.1 }}
                end={{ x: 0.9, y: 0.9 }}
                style={styles.micGradient}>
                <Icon
                  name={
                    orbState === 'listening'
                      ? 'microphone'
                      : orbState === 'speaking'
                      ? 'volume-high'
                      : 'microphone-outline'
                  }
                  size={30}
                  color="#FFFFFF"
                />
              </LinearGradient>
            </Pressable>
          </View>

          {/* Right: Cancel / Close Button */}
          <Pressable
            onPress={handleClose}
            style={({ pressed }) => [styles.controlSideBtn, pressed && styles.btnPressed]}
            accessibilityLabel="Close audio assistant">
            <Icon name="close" size={24} color="#CBD5E1" />
          </Pressable>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0B0815',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  circleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnPressed: {
    opacity: 0.75,
    transform: [{ scale: 0.96 }],
  },
  headerTitleWrap: {
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 17,
    color: '#FFFFFF',
    letterSpacing: 0.4,
  },
  headerSubtitle: {
    fontSize: 12,
    color: '#A78BFA',
    marginTop: 2,
    letterSpacing: 0.2,
  },
  statusSection: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 18,
    marginBottom: 10,
    paddingHorizontal: 24,
  },
  statusText: {
    fontSize: 20,
    color: '#F1F5F9',
    letterSpacing: 0.3,
  },
  orbContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 260,
  },
  transcriptContainer: {
    minHeight: 100,
    maxHeight: 185,
    marginHorizontal: 24,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 20,
    borderCurve: 'continuous',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  transcriptScrollContent: {
    alignItems: 'stretch',
    justifyContent: 'center',
    flexGrow: 1,
    width: '100%',
  },
  aiMarkdownWrapper: {
    width: '100%',
  },
  userTranscriptText: {
    fontSize: 16,
    lineHeight: 25,
    color: '#F8FAFC',
    letterSpacing: 0.2,
  },
  aiResponseText: {
    fontSize: 15,
    lineHeight: 24,
    color: '#E2E8F0',
    letterSpacing: 0.2,
  },
  placeholderText: {
    fontSize: 14,
    lineHeight: 22,
    color: '#94A3B8',
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-evenly',
    paddingHorizontal: 36,
  },
  controlSideBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  micButtonWrap: {
    width: 82,
    height: 82,
    alignItems: 'center',
    justifyContent: 'center',
  },
  micGlowRing: {
    position: 'absolute',
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(168, 85, 247, 0.28)',
    borderWidth: 2,
    borderColor: 'rgba(192, 132, 252, 0.45)',
  },
  micHeroBtn: {
    width: 66,
    height: 66,
    borderRadius: 33,
    overflow: 'hidden',
    shadowColor: '#8B5CF6',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 16,
    elevation: 8,
  },
  micGradient: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
