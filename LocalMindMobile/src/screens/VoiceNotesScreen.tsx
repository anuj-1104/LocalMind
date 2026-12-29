/**
 * VoiceNotesScreen — Flagship Air-Gapped Audio Assistant & Voice Notes.
 * Re-imagined with the modern ambient voice UI:
 *  - Atmospheric multi-stop deep violet gradient background
 *  - Ethereal pulsating luminous fluid orb (AudioOrbVisualizer)
 *  - Real-time speech-to-text dictation & AI summary generation
 *  - Speech playback with TTS sync
 *  - High-touch ergonomic controls (Clear, Hero Mic Button, Back/Close)
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Pressable,
  ScrollView,
  Share,
  StatusBar,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import LinearGradient from 'react-native-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '../components/AppText';
import { Icon } from '../components/Icon';
import { Markdown } from '../components/Markdown';
import { AudioOrbVisualizer, AudioOrbState } from '../components/AudioOrbVisualizer';
import { VoiceApi } from '../api';
import { toUserFacingError } from '../api/client';
import { speechService } from '../services/speech';
import { speakText, stopSpeaking, subscribeTtsState } from '../services/tts';
import { showLocalNotification } from '../services/notificationService';
import { useAppNavigation } from '../hooks/useAppNavigation';
import { useNavigation } from '@react-navigation/native';
import { hapticFeedback } from '../services/hapticService';
import * as UI from '../components/ui';
import { useSettingsStore } from '../store/settingsStore';

export const VoiceNotesScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const appNav = useAppNavigation();
  const navigation = useNavigation();
  const useNewDesign = useSettingsStore(s => s.useNewDesign);
  const PressableComp = useNewDesign ? UI.PressableScale : Pressable;
  const { height: windowHeight, width: windowWidth } = useWindowDimensions();
  const isCompact = windowHeight < 720 || windowWidth < 360;
  const orbSize = isCompact ? 180 : 240;

  // Voice & AI states
  const [orbState, setOrbState] = useState<AudioOrbState>('idle');
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [transcription, setTranscription] = useState('');
  const [summary, setSummary] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Hero mic button pulse animation
  const micPulse = useRef(new Animated.Value(1)).current;

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      speechService.stop().catch(() => {});
      stopSpeaking().catch(() => {});
    };
  }, []);

  // Recording elapsed timer
  useEffect(() => {
    let timer: NodeJS.Timeout | null = null;
    if (orbState === 'listening') {
      setRecordingSeconds(0);
      timer = setInterval(() => {
        setRecordingSeconds(s => s + 1);
      }, 1000);
    } else {
      setRecordingSeconds(0);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [orbState]);

  const formatSeconds = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${mins < 10 ? '0' : ''}${mins}:${rem < 10 ? '0' : ''}${rem}`;
  };

  // Synchronize orbState with real-time TTS playback
  useEffect(() => {
    const unsub = subscribeTtsState(s => {
      if (!s.isSpeaking && orbState === 'speaking') {
        setOrbState('idle');
      }
    });
    return () => unsub();
  }, [orbState]);

  // Mic button pulse animation when listening
  useEffect(() => {
    let anim: Animated.CompositeAnimation | null = null;
    if (orbState === 'listening') {
      anim = Animated.loop(
        Animated.sequence([
          Animated.timing(micPulse, {
            toValue: 1.15,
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

  // Ask question to AI and speak answer aloud
  const askVoiceQuestion = useCallback(async (spokenText: string) => {
    const text = spokenText.trim();
    if (!text) {
      setOrbState('idle');
      return;
    }

    setSyncing(true);
    setOrbState('thinking');
    setError(null);

    try {
      const res = await VoiceApi.askVoice(text);
      const answer = res?.answer || res?.ai_summary;
      if (answer) {
        setSummary(answer);
        setOrbState('speaking');
        await speakText(answer, 'voice_answer');
        setOrbState('idle');
      } else {
        setOrbState('idle');
      }
    } catch (e) {
      setError(toUserFacingError(e));
      setOrbState('idle');
    } finally {
      setSyncing(false);
    }
  }, []);

  // Toggle voice recording
  const toggleRecording = useCallback(async () => {
    if (orbState === 'speaking') {
      hapticFeedback.lightTick();
      await stopSpeaking();
      setOrbState('idle');
      return;
    }

    if (orbState === 'listening') {
      hapticFeedback.lightTick();
      await speechService.stop();
      setOrbState('idle');
      if (transcription.trim()) {
        void askVoiceQuestion(transcription);
      }
      return;
    }

    const granted = await speechService.requestPermission();
    if (!granted) {
      showLocalNotification('Microphone', 'Permission required for voice input.', 'ERROR');
      return;
    }

    hapticFeedback.mediumClick();
    setTranscription('');
    setSummary('');
    setError(null);
    setOrbState('listening');

    speechService.register({
      onListeningChange: listening => {
        if (!listening) {
          // Finished listening
        }
      },
      onPartialResult: text => {
        if (text) {
          setTranscription(text);
        }
      },
      onResult: async text => {
        const finalText = text || transcription;
        setTranscription(finalText);
        setOrbState('thinking');
        void askVoiceQuestion(finalText);
      },
      onError: () => {
        setOrbState('idle');
      },
    });

    try {
      await speechService.start();
    } catch (e) {
      setError(toUserFacingError(e));
      setOrbState('idle');
    }
  }, [askVoiceQuestion, orbState, transcription]);

  // Toggle TTS speech playback for summary
  const handleToggleSpeak = async () => {
    if (!summary) return;
    hapticFeedback.lightTick();
    if (orbState === 'speaking') {
      await stopSpeaking();
      setOrbState('idle');
    } else {
      setOrbState('speaking');
      await speakText(summary, 'voice_note_summary');
      setOrbState('idle');
    }
  };

  const copyText = (text: string) => {
    hapticFeedback.lightTick();
    Clipboard.setString(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const shareText = async (text: string, title: string) => {
    hapticFeedback.lightTick();
    try {
      await Share.share({ title, message: text });
    } catch {}
  };

  const handleReset = () => {
    hapticFeedback.lightTick();
    speechService.stop().catch(() => {});
    stopSpeaking().catch(() => {});
    setTranscription('');
    setSummary('');
    setError(null);
    setOrbState('idle');
  };

  // Status text above orb
  const getStatusText = () => {
    switch (orbState) {
      case 'listening':
        return `I'm listening... (${formatSeconds(recordingSeconds)})`;
      case 'thinking':
        return 'LocalMind is thinking...';
      case 'speaking':
        return 'Speaking answer...';
      default:
        return 'Tap microphone to ask anything';
    }
  };

  return (
    <UI.ErrorBoundary name="VoiceNotesScreen">
    <View style={styles.container}>
      <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />

      {/* ── Immersive Multi-Stop Atmospheric Gradient ── */}
      <LinearGradient
        colors={['#0F172A', '#0B0F19', '#0B0F19']}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={StyleSheet.absoluteFillObject}
      />

      {/* ── Top App Bar ── */}
      <View style={[styles.topBar, { paddingTop: Math.max(insets.top, 20) }]}>
        {/* Back Button */}
        <PressableComp
          onPress={() => navigation.goBack()}
          style={styles.circleBtn}
          accessibilityLabel="Back">
          <Icon name="chevron-left" size={26} color="#E2E8F0" />
        </PressableComp>

        {/* Assistant Title & Identity */}
        <View style={styles.headerTitleWrap}>
          <AppText style={styles.headerTitle} weight="bold">
            LocalMind
          </AppText>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
            <AppText style={styles.headerSubtitle} weight="medium">
              Voice Assistant
            </AppText>
            {useNewDesign && (
              <UI.Badge
                label="Air-Gapped"
                tone="violet"
                size="sm"
              />
            )}
          </View>
        </View>

        {/* Reset / Clear Button */}
        <PressableComp
          onPress={handleReset}
          style={styles.circleBtn}
          accessibilityLabel="Reset note">
          <Icon name="reload" size={20} color="#CBD5E1" />
        </PressableComp>
      </View>

      {/* ── Status Text Banner ── */}
      <View style={styles.statusSection}>
        <AppText style={styles.statusText} weight="medium">
          {getStatusText()}
        </AppText>
      </View>

      {/* ── Center Fluid Glowing Orb ── */}
      <View style={[styles.orbContainer, isCompact && { minHeight: 190 }]}>
        <AudioOrbVisualizer state={orbState} size={orbSize} />
      </View>

      {/* ── Transcription & AI Summary Section ── */}
      <View style={styles.contentSection}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}>
          {summary ? (
            <View style={styles.summaryBox}>
              <View style={styles.summaryBadgeRow}>
                <View style={styles.aiBadge}>
                  <Icon name="creation" size={13} color="#C4BAFF" />
                  <AppText style={styles.aiBadgeText} weight="bold">
                    AI ANSWER
                  </AppText>
                </View>
                <View style={styles.actionChipRow}>
                  <PressableComp
                    onPress={() => void handleToggleSpeak()}
                    style={styles.actionChip}>
                    <Icon
                      name={orbState === 'speaking' ? 'volume-off' : 'volume-high'}
                      size={15}
                      color="#E2E8F0"
                    />
                    <AppText style={styles.actionChipText} weight="medium">
                      {orbState === 'speaking' ? 'Stop' : 'Listen'}
                    </AppText>
                  </PressableComp>
                  <PressableComp
                    onPress={() => copyText(summary)}
                    style={styles.actionChip}>
                    <Icon name={copied ? 'check' : 'content-copy'} size={14} color="#E2E8F0" />
                    <AppText style={styles.actionChipText} weight="medium">
                      {copied ? 'Copied' : 'Copy'}
                    </AppText>
                  </PressableComp>
                  <PressableComp
                    onPress={() => void shareText(summary, 'LocalMind Voice AI Response')}
                    style={styles.actionChip}>
                    <Icon name="share-variant-outline" size={14} color="#E2E8F0" />
                    <AppText style={styles.actionChipText} weight="medium">
                      Share
                    </AppText>
                  </PressableComp>
                </View>
              </View>

              <View style={styles.summaryMarkdownWrap}>
                <Markdown content={summary} baseColor="#E2E8F0" />
              </View>

              {/* Chat with note button */}
              <PressableComp
                onPress={() => {
                  hapticFeedback.lightTick();
                  appNav.openChat(
                    `Regarding our spoken voice conversation:\nQuestion: "${transcription}"\nAnswer: "${summary}"\n\nCan you explain more about this?`,
                  );
                }}
                style={styles.chatWithNoteBtn}>
                <Icon name="chat-processing-outline" size={16} color="#FFFFFF" />
                <AppText style={styles.chatWithNoteText} weight="bold">
                  Continue in Chat
                </AppText>
              </PressableComp>
            </View>
          ) : transcription ? (
            <View style={styles.transcriptionBox}>
              <AppText style={styles.transcriptionText} weight="medium" align="center">
                "{transcription}"
              </AppText>
              {syncing && (
                <AppText style={styles.syncingText} weight="medium" align="center">
                  ✨ LocalMind is thinking and preparing answer...
                </AppText>
              )}
            </View>
          ) : (
            <View style={styles.placeholderContainer}>
              <AppText style={styles.placeholderText} align="center">
                Ask any question or converse naturally.
                {'\n'}LocalMind will answer and speak the response aloud.
              </AppText>
              <View style={styles.chipsRow}>
                {[
                  'What is LocalMind AI?',
                  'Can you help with career anxiety?',
                  'Explain quantum physics simply',
                ].map((chipPrompt, idx) => (
                  <PressableComp
                    key={idx}
                    onPress={() => {
                      hapticFeedback.lightTick();
                      setTranscription(chipPrompt);
                      void askVoiceQuestion(chipPrompt);
                    }}
                    style={styles.suggestionChip}>
                    <Icon name="creation" size={13} color="#C4BAFF" />
                    <AppText style={styles.suggestionChipText} weight="medium">
                      {chipPrompt}
                    </AppText>
                  </PressableComp>
                ))}
              </View>
            </View>
          )}

          {error && (
            <View style={styles.errorBanner}>
              <Icon name="alert-circle-outline" size={16} color="#F87171" />
              <AppText style={styles.errorText}>{error}</AppText>
            </View>
          )}
        </ScrollView>
      </View>

      {/* ── Bottom Controls Bar ── */}
      <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom + 16, 32) }]}>
        {/* Left: Refresh / Restart button */}
        <PressableComp
          onPress={handleReset}
          style={styles.controlSideBtn}
          accessibilityLabel="Reset">
          <Icon name="reload" size={24} color="#CBD5E1" />
        </PressableComp>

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
          <PressableComp
            onPress={() => void toggleRecording()}
            style={styles.micHeroBtn}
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
          </PressableComp>
        </View>

        {/* Right: Exit / Close Button */}
        <PressableComp
          onPress={() => navigation.goBack()}
          style={styles.controlSideBtn}
          accessibilityLabel="Close audio assistant">
          <Icon name="close" size={24} color="#CBD5E1" />
        </PressableComp>
      </View>
    </View>
    </UI.ErrorBoundary>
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
    marginBottom: 8,
    paddingHorizontal: 24,
  },
  statusText: {
    fontSize: 19,
    color: '#F1F5F9',
    letterSpacing: 0.3,
  },
  orbContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 260,
  },
  contentSection: {
    minHeight: 130,
    maxHeight: 240,
    paddingHorizontal: 20,
    justifyContent: 'center',
    marginBottom: 12,
    width: '100%',
    maxWidth: 580,
    alignSelf: 'center',
  },
  placeholderContainer: {
    alignItems: 'center',
    width: '100%',
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginTop: 12,
  },
  suggestionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(139, 92, 246, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(168, 85, 247, 0.35)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
  },
  suggestionChipText: {
    fontSize: 11,
    color: '#E2E8F0',
  },
  scrollContent: {
    alignItems: 'center',
    justifyContent: 'center',
    flexGrow: 1,
  },
  transcriptionBox: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  transcriptionText: {
    fontSize: 16,
    lineHeight: 25,
    color: '#F8FAFC',
    letterSpacing: 0.2,
  },
  syncingText: {
    fontSize: 13,
    color: '#A78BFA',
    marginTop: 8,
  },
  summaryBox: {
    width: '100%',
    backgroundColor: 'rgba(22, 27, 34, 0.75)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(139, 92, 246, 0.25)',
    padding: 14,
  },
  summaryBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  aiBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(139, 92, 246, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  aiBadgeText: {
    fontSize: 10,
    color: '#C4BAFF',
    letterSpacing: 0.8,
  },
  actionChipRow: {
    flexDirection: 'row',
    gap: 8,
  },
  actionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 10,
  },
  actionChipText: {
    fontSize: 11,
    color: '#E2E8F0',
  },
  summaryMarkdownWrap: {
    width: '100%',
    marginBottom: 10,
  },
  summaryText: {
    fontSize: 14,
    lineHeight: 22,
    color: '#E2E8F0',
    marginBottom: 10,
  },
  chatWithNoteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#6366F1',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 14,
    alignSelf: 'flex-start',
  },
  chatWithNoteText: {
    fontSize: 12,
    color: '#FFFFFF',
    letterSpacing: 0.2,
  },
  placeholderText: {
    fontSize: 14,
    lineHeight: 22,
    color: '#94A3B8',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginTop: 8,
  },
  errorText: {
    fontSize: 12,
    color: '#FCA5A5',
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-evenly',
    paddingHorizontal: 36,
    width: '100%',
    maxWidth: 580,
    alignSelf: 'center',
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
