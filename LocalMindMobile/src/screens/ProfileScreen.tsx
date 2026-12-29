/**
 * Profile & Settings Screen — Modern, intuitive user profile, voice preferences,
 * theme configuration, AI subsystem shortcuts, and clear account controls.
 */
import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  TextInput,
  View,
  KeyboardAvoidingView,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQueryClient } from '@tanstack/react-query';
import { Screen } from '../components/Screen';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import RNFS from 'react-native-fs';
import { AppText } from '../components/AppText';
import { Avatar } from '../components/Avatar';
import { Icon, type IconName } from '../components/Icon';
import { Button } from '../components/Button';
import { ConfirmDialog } from '../components/Misc';
import { SpeedSlider, speedDescriptor } from '../components/SpeedSlider';
import { PressableScale } from '../components/Premium';
import * as UI from '../components/ui';
import { AuthApi } from '../api';
import { useAuthStore } from '../store/authStore';
import { useThemeStore } from '../store/themeStore';
import { useSettingsStore } from '../store/settingsStore';
import { useTheme } from '../theme/useTheme';
import { elevation, radius, spacing } from '../theme/spacing';
import { UserRepository, FileRepository, ConversationRepository } from '../services/localDb';
import { useLocalUser } from '../hooks/useAppData';
import { SUPPORTED_TTS_LANGUAGES, speakText, stopSpeaking } from '../services/tts';
import { hapticFeedback } from '../services/hapticService';
import { useToast } from '../context/ToastContext';
import { DEFAULT_USER_ID } from '../constants/storage';

const THEME_OPTIONS = [
  {
    key: 'system',
    label: 'System Default',
    description: 'Automatically match device appearance',
    icon: 'cellphone-cog' as IconName,
  },
  {
    key: 'light',
    label: 'Light Mode',
    description: 'Crisp, high-contrast light theme',
    icon: 'white-balance-sunny' as IconName,
  },
  {
    key: 'dark',
    label: 'Dark Mode',
    description: 'Sleek OLED dark theme, easy on the eyes',
    icon: 'weather-night' as IconName,
  },
] as const;

const SPEED_PRESETS = [0.75, 1.0, 1.25, 1.5];

export const ProfileScreen: React.FC = () => {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const nav = useNavigation<any>();
  const toast = useToast();

  const user = useAuthStore(s => s.user);
  const setUser = useAuthStore(s => s.setUser);
  const logout = useAuthStore(s => s.logout);
  const preference = useThemeStore(s => s.preference);
  const setPreference = useThemeStore(s => s.setPreference);
  const { data: localUser } = useLocalUser();

  const ttsLanguage = useSettingsStore(s => s.ttsLanguage);
  const ttsSpeed = useSettingsStore(s => s.ttsSpeed);
  const setTtsLanguage = useSettingsStore(s => s.setTtsLanguage);
  const setTtsSpeed = useSettingsStore(s => s.setTtsSpeed);
  const hapticsEnabled = useSettingsStore(s => s.hapticsEnabled);
  const setHapticsEnabled = useSettingsStore(s => s.setHapticsEnabled);
  const useNewDesign = useSettingsStore(s => s.useNewDesign);
  const PressableComp: any = useNewDesign ? UI.PressableScale : Pressable;
  const ButtonComp: any = useNewDesign ? UI.Button : Button;

  // Stop the TTS voice preview when the user leaves the Profile screen.
  useFocusEffect(
    useCallback(() => {
      return () => {
        stopSpeaking().catch(() => { });
        setIsPlayingVoice(false);
      };
    }, []),
  );

  // Draft speed for the slider
  const [speedDraft, setSpeedDraft] = useState(ttsSpeed);
  useEffect(() => {
    setSpeedDraft(ttsSpeed);
  }, [ttsSpeed]);

  const commitSpeed = useCallback(
    (speed: number) => {
      setSpeedDraft(speed);
      void setTtsSpeed(speed);
    },
    [setTtsSpeed],
  );

  const [name, setName] = useState('User');
  const [email, setEmail] = useState('');
  const [docCount, setDocCount] = useState(0);
  const [chatCount, setChatCount] = useState(0);
  const [showLogout, setShowLogout] = useState(false);
  const [showClearHistory, setShowClearHistory] = useState(false);
  const [showClearCache, setShowClearCache] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showLanguageModal, setShowLanguageModal] = useState(false);
  const [languageSearchQuery, setLanguageSearchQuery] = useState('');
  const [editNameInput, setEditNameInput] = useState('');
  const [isPlayingVoice, setIsPlayingVoice] = useState(false);
  const [biometricLock, setBiometricLock] = useState(false);
  const [isExportingArchive, setIsExportingArchive] = useState(false);

  useEffect(() => {
    void AsyncStorage.getItem('@localmind_biometric_lock').then(v => {
      if (v === 'true') setBiometricLock(true);
    });
  }, []);

  const handleToggleBiometricLock = async (value: boolean) => {
    hapticFeedback.lightTick();
    setBiometricLock(value);
    await AsyncStorage.setItem('@localmind_biometric_lock', value ? 'true' : 'false');
    toast.success(value ? 'Biometric App Shield enabled.' : 'Biometric App Shield disabled.');
  };

  const handleExportSovereignArchive = async () => {
    setIsExportingArchive(true);
    hapticFeedback.lightTick();
    try {
      const [convs, files] = await Promise.all([
        ConversationRepository.getAll(DEFAULT_USER_ID),
        FileRepository.getAll(DEFAULT_USER_ID),
      ]);

      const archiveData = {
        app: 'LocalMind Sovereign AI',
        version: '1.0.0',
        exportedAt: new Date().toISOString(),
        user: {
          id: user?.id,
          name: localUser?.name || user?.name,
          email: user?.email,
        },
        stats: {
          conversationsCount: convs.length,
          filesCount: files.length,
        },
        conversations: convs,
        files: files.map(f => ({
          fileName: f.fileName,
          size: f.size,
          uploadTimestamp: f.uploadTimestamp,
          status: f.status,
          backendId: f.backendId,
        })),
      };

      const jsonStr = JSON.stringify(archiveData, null, 2);
      await Share.share({
        title: 'LocalMind Sovereign Archive',
        message: jsonStr,
      });
      toast.success('Sovereign data archive exported.');
    } catch {
      toast.error('Could not export sovereign archive.');
    } finally {
      setIsExportingArchive(false);
    }
  };

  const currentLangObj =
    SUPPORTED_TTS_LANGUAGES.find(l => l.code === ttsLanguage) ||
    SUPPORTED_TTS_LANGUAGES[0];

  const filteredLanguages = useMemo(() => {
    const q = languageSearchQuery.trim().toLowerCase();
    if (!q) return SUPPORTED_TTS_LANGUAGES;
    return SUPPORTED_TTS_LANGUAGES.filter(
      l =>
        l.name.toLowerCase().includes(q) ||
        l.nativeName.toLowerCase().includes(q) ||
        l.code.toLowerCase().includes(q),
    );
  }, [languageSearchQuery]);

  useEffect(() => {
    if (localUser?.name) {
      setName(localUser.name);
      setEmail(localUser.email || '');
    }

    AuthApi.getMe()
      .then(me => {
        const resolvedName =
          localUser?.name ||
          me.full_name ||
          me.name ||
          me.display_name ||
          me.username ||
          'User';
        const resolvedEmail = me.email || localUser?.email || '';
        setName(resolvedName);
        setEmail(resolvedEmail);
        void UserRepository.saveUser({
          id: 1,
          name: resolvedName,
          email: resolvedEmail,
          avatarPath: null,
        });
      })
      .catch(() => {
        if (localUser) {
          setName(localUser.name);
          setEmail(localUser.email);
        }
      });

    // Load user stats
    void FileRepository.getAll(DEFAULT_USER_ID).then(files => setDocCount(files.length));
    void ConversationRepository.getAllNonWorkspace(DEFAULT_USER_ID).then(chats => setChatCount(chats.length));
  }, [localUser]);

  const openEditModal = () => {
    setEditNameInput(name);
    setShowEditModal(true);
  };

  const handleSaveName = async () => {
    const trimmed = editNameInput.trim();
    if (!trimmed) return;

    setName(trimmed);
    await UserRepository.saveUser({
      id: 1,
      name: trimmed,
      email: email || user?.email || '',
      avatarPath: null,
    });

    if (user) {
      setUser({
        ...user,
        name: trimmed,
        full_name: trimmed,
      });
    }

    void qc.invalidateQueries({ queryKey: ['local-user'] });
    void qc.invalidateQueries({ queryKey: ['me'] });
    setShowEditModal(false);
    toast.success(`Display name updated to "${trimmed}"`);
  };

  const handleToggleVoice = async () => {
    if (isPlayingVoice) {
      await stopSpeaking();
      setIsPlayingVoice(false);
      return;
    }
    await stopSpeaking();
    setIsPlayingVoice(true);
    const sample =
      ttsLanguage === 'hi-IN'
        ? 'नमस्ते! यह लोकलमाइंड एआई की आवाज़ की एक परीक्षा है।'
        : ttsLanguage === 'gu-IN'
          ? 'નમસ્તે! આ લોકલમાઇન્ડ એઆઇ અવાજની ચકાસણી છે.'
          : ttsLanguage === 'mr-IN'
            ? 'नमस्कार! ही लोकलमाइंड एआय आवाजाची चाचणी आहे.'
            : 'Hello! This is a preview of the LocalMind AI assistant voice.';
    try {
      await speakText(sample, 'profile_test', ttsLanguage);
    } catch {
      // ignore
    } finally {
      setIsPlayingVoice(false);
    }
  };

  const handleClearHistory = async () => {
    try {
      const chats = await ConversationRepository.getAll(DEFAULT_USER_ID);
      for (const c of chats) {
        await ConversationRepository.delete(c.id, DEFAULT_USER_ID);
      }
      setChatCount(0);
      void qc.invalidateQueries({ queryKey: ['conversations'] });
      void qc.invalidateQueries({ queryKey: ['local-conversations'] });
      setShowClearHistory(false);
      toast.success('Local chat history successfully cleared');
    } catch {
      toast.error('Failed to clear chat history');
    }
  };

  const handleClearCache = async () => {
    try {
      hapticFeedback.lightTick();
      const cacheDir = RNFS.CachesDirectoryPath;
      if (await RNFS.exists(cacheDir)) {
        const items = await RNFS.readDir(cacheDir);
        for (const item of items) {
          try {
            await RNFS.unlink(item.path);
          } catch {}
        }
      }
      setShowClearCache(false);
      toast.success('Temporary application cache cleared');
    } catch {
      setShowClearCache(false);
      toast.info('Application cache is already clean');
    }
  };



  return (
    <UI.ErrorBoundary name="ProfileScreen">
      <Screen scroll contentContainerStyle={[styles.container, { paddingBottom: Math.max(insets.bottom + 84, 110) }]}>
        {/* 0. Top App Header Bar */}
        <View style={[styles.headerBar, { borderBottomColor: theme.colors.outlineVariant }]}>
          <PressableComp
            onPress={() => {
              if (typeof nav?.canGoBack === 'function' && nav.canGoBack()) {
                nav.goBack();
              } else {
                (nav as any).openDrawer?.();
              }
            }}
            hitSlop={10}
            style={[styles.headerIconButton, { backgroundColor: theme.colors.surfaceContainerHigh }]}
            accessibilityRole="button"
            accessibilityLabel={typeof nav?.canGoBack === 'function' && nav.canGoBack() ? 'Go back' : 'Open navigation drawer'}>
            <Icon
              name={typeof nav?.canGoBack === 'function' && nav.canGoBack() ? 'arrow-left' : 'menu'}
              size={20}
              color={theme.colors.textPrimary}
            />
          </PressableComp>

          <View style={styles.headerTitleContainer}>
            <AppText variant="subtitle" weight="bold" color={theme.colors.textPrimary} numberOfLines={1}>
              Profile & Settings
            </AppText>
            <AppText size={12.5} color={theme.colors.textSecondary} numberOfLines={1}>
              Account, Voice & System Preferences
            </AppText>
          </View>

          <PressableComp
            onPress={() => {
              const nextPref = theme.dark ? 'light' : 'dark';
              setPreference(nextPref);
              toast.info(`Switched to ${nextPref === 'dark' ? 'Dark' : 'Light'} Mode`);
            }}
            hitSlop={10}
            style={[styles.headerIconButton, { backgroundColor: theme.colors.surfaceContainerHigh }]}
            accessibilityRole="button"
            accessibilityLabel="Toggle theme">
            <Icon
              name={theme.dark ? 'weather-sunny' : 'weather-night'}
              size={20}
              color={theme.dark ? '#FBBF24' : theme.colors.primary}
            />
          </PressableComp>
        </View>

      {/* 1. Profile Hero Card */}
      <View
        style={[
          styles.heroCard,
          {
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.outlineVariant,
            ...elevation(2, theme.colors.shadow),
          },
        ]}>
        {/* Subtle decorative accent border strip */}
        <View style={[styles.heroAccentBar, { backgroundColor: theme.colors.primary }]} />

        <View style={styles.heroContent}>
          <View style={styles.heroTopRow}>
            <View style={styles.avatarWrapper}>
              <Avatar name={name} size={68} />
              <PressableComp
                onPress={openEditModal}
                hitSlop={8}
                style={[
                  styles.avatarEditBadge,
                  {
                    backgroundColor: theme.colors.primary,
                    borderColor: theme.colors.surface,
                  },
                ]}
                accessibilityRole="button"
                accessibilityLabel="Edit display name">
                <Icon name="pencil" size={13} color="#FFFFFF" />
              </PressableComp>
            </View>

            <View style={styles.heroInfo}>
              <View style={styles.nameRow}>
                <AppText variant="title" weight="bold" numberOfLines={1} style={styles.heroName}>
                  {name}
                </AppText>
              </View>

              <View style={styles.emailRow}>
                <Icon name="email-outline" size={15} color={theme.colors.textSecondary} />
                <AppText size={13.5} color={theme.colors.textSecondary} numberOfLines={1} style={{ flex: 1, marginLeft: 5 }}>
                  {email || user?.email || 'localmind-user@local'}
                </AppText>
              </View>

              <View style={styles.badgeRow}>
                <PressableComp
                  disabled={user?.role !== 'admin'}
                  onPress={() => nav.navigate('Admin')}
                  style={[styles.roleBadge, { backgroundColor: theme.colors.primaryContainer }]}>
                  <Icon name="shield-check" size={14} color={theme.colors.primary} />
                  <AppText size={12} weight="bold" color={theme.colors.primary} style={{ marginLeft: 4 }}>
                    {user?.role === 'admin' ? 'Administrator' : 'Standard User'}
                  </AppText>
                  {user?.role === 'admin' && (
                    <Icon name="chevron-right" size={14} color={theme.colors.primary} style={{ marginLeft: 2 }} />
                  )}
                </PressableComp>
                <View style={[styles.statusBadge, { backgroundColor: 'rgba(16, 185, 129, 0.12)' }]}>
                  <View style={styles.statusDot} />
                  <AppText size={12} weight="bold" color="#10B981" style={{ marginLeft: 4 }}>
                    Active
                  </AppText>
                </View>
              </View>
            </View>
          </View>

          {/* Quick Stats Row */}
          <View style={[styles.statsRow, { borderTopColor: theme.colors.outlineVariant }]}>
            <View style={styles.statItem}>
              <View style={[styles.statIconBadge, { backgroundColor: 'rgba(59, 130, 246, 0.12)' }]}>
                <Icon name="file-document-multiple-outline" size={18} color="#3B82F6" />
              </View>
              <AppText weight="bold" size={20} color={theme.colors.textPrimary}>
                {docCount}
              </AppText>
              <AppText size={12.5} color={theme.colors.textSecondary}>
                Documents
              </AppText>
            </View>

            <View style={[styles.statDivider, { backgroundColor: theme.colors.outlineVariant }]} />

            <View style={styles.statItem}>
              <View style={[styles.statIconBadge, { backgroundColor: 'rgba(139, 92, 246, 0.12)' }]}>
                <Icon name="message-text-outline" size={20} color="#8B5CF6" />
              </View>
              <AppText weight="bold" size={20} color={theme.colors.textPrimary}>
                {chatCount}
              </AppText>
              <AppText size={12.5} color={theme.colors.textSecondary}>
                Conversations
              </AppText>
            </View>
          </View>
        </View>
      </View>

      {/* 2. Voice & Speech (TTS) */}
      <View style={styles.sectionHeaderRow}>
        <Icon name="volume-high" size={16} color={theme.colors.primary} />
        <AppText variant="label" weight="bold" color={theme.colors.primary} style={styles.sectionHeaderText}>
          VOICE & SPEECH (TTS)
        </AppText>
      </View>

      <View
        style={[
          styles.groupCard,
          {
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.outlineVariant,
            ...elevation(1, theme.colors.shadow),
          },
        ]}>
        {/* Preferred Language Picker */}
        <PressableComp
          onPress={() => {
            setLanguageSearchQuery('');
            setShowLanguageModal(true);
          }}
          style={styles.itemRow}
          accessibilityRole="button"
          accessibilityLabel="Change Text to Speech Language">
          <View style={[styles.itemIconCircle, { backgroundColor: 'rgba(99, 102, 241, 0.12)' }]}>
            <Icon name="translate" size={20} color="#6366F1" />
          </View>
          <View style={styles.flex}>
            <AppText weight="bold" size={14}>
              Voice Language
            </AppText>
            <AppText size={12} color={theme.colors.textSecondary}>
              {currentLangObj.flag} {currentLangObj.name} ({currentLangObj.nativeName})
            </AppText>
          </View>
          <Icon name="chevron-right" size={20} color={theme.colors.textTertiary} />
        </PressableComp>

        {/* Speech Speed Selector */}
        <View style={[styles.speedSection, { borderTopColor: theme.colors.outlineVariant }]}>
          <View style={styles.speedHeaderRow}>
            <View style={styles.speedLabelRow}>
              <Icon name="speedometer" size={16} color={theme.colors.textSecondary} />
              <AppText size={13} weight="medium" color={theme.colors.textPrimary} style={{ marginLeft: 6 }}>
                Speaking Rate
              </AppText>
            </View>
            <View style={[styles.speedBadge, { backgroundColor: theme.colors.primaryContainer }]}>
              <AppText size={12} weight="bold" color={theme.colors.primary}>
                {speedDraft.toFixed(2).replace(/\.00$/, '')}× • {speedDescriptor(speedDraft)}
              </AppText>
            </View>
          </View>

          <SpeedSlider
            value={speedDraft}
            min={0.5}
            max={2.0}
            step={0.05}
            recommendedMin={0.8}
            recommendedMax={1.2}
            onValueChange={setSpeedDraft}
            onSlidingComplete={commitSpeed}
          />
          <AppText size={11} color={theme.colors.textTertiary} style={{ marginTop: 2 }}>
            Recommended: 0.8×–1.2× for natural conversational pacing
          </AppText>

          <View style={styles.speedChips}>
            {SPEED_PRESETS.map(item => {
              const isSelected = Math.abs(ttsSpeed - item) < 0.001;
              return (
                <PressableComp
                  key={item}
                  onPress={() => commitSpeed(item)}
                  style={[
                    styles.speedChip,
                    {
                      backgroundColor: isSelected
                        ? theme.colors.primaryContainer
                        : theme.colors.surfaceContainerHigh,
                      borderColor: isSelected ? theme.colors.primary : 'transparent',
                    },
                  ]}>
                  <AppText
                    size={12}
                    weight={isSelected ? 'bold' : 'regular'}
                    color={isSelected ? theme.colors.primary : theme.colors.textSecondary}>
                    {item}×
                  </AppText>
                </PressableComp>
              );
            })}
          </View>
        </View>

        {/* Test Voice Audio Button */}
        <View style={[styles.testVoiceContainer, { borderTopColor: theme.colors.outlineVariant }]}>
          <PressableComp
            onPress={handleToggleVoice}
            style={[
              styles.testVoiceBtn,
              {
                backgroundColor: isPlayingVoice
                  ? 'rgba(239, 68, 68, 0.12)'
                  : theme.colors.surfaceContainerHigh,
              },
            ]}>
            <Icon
              name={isPlayingVoice ? 'stop-circle' : 'volume-source'}
              size={18}
              color={isPlayingVoice ? theme.colors.error : theme.colors.primary}
            />
            <AppText
              weight="bold"
              size={13}
              color={isPlayingVoice ? theme.colors.error : theme.colors.primary}
              style={{ marginLeft: 6 }}>
              {isPlayingVoice ? 'Stop Voice Preview' : 'Play Voice Preview'}
            </AppText>
          </PressableComp>
        </View>
      </View>

      {/* 3. Appearance & Theme */}
      <View style={styles.sectionHeaderRow}>
        <Icon name="palette-outline" size={16} color={theme.colors.primary} />
        <AppText variant="label" weight="bold" color={theme.colors.primary} style={styles.sectionHeaderText}>
          APPEARANCE & THEME
        </AppText>
      </View>

      <View
        style={[
          styles.groupCard,
          {
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.outlineVariant,
            ...elevation(1, theme.colors.shadow),
          },
        ]}>
        {THEME_OPTIONS.map((opt, idx) => {
          const isSelected = preference === opt.key;
          return (
            <PressableScale
              key={opt.key}
              onPress={() => {
                hapticFeedback.lightTick();
                setPreference(opt.key);
                toast.info(`Theme set to ${opt.label}`);
              }}
              style={[
                styles.themeRow,
                idx > 0 && { borderTopWidth: 1, borderTopColor: theme.colors.outlineVariant },
                isSelected && { backgroundColor: `${theme.colors.primary}0A` },
              ]}
              accessibilityRole="radio"
              accessibilityState={{ checked: isSelected }}>
              <View
                style={[
                  styles.itemIconCircle,
                  { backgroundColor: isSelected ? theme.colors.primaryContainer : theme.colors.surfaceContainerHigh },
                ]}>
                <Icon
                  name={opt.icon}
                  size={20}
                  color={isSelected ? theme.colors.primary : theme.colors.textSecondary}
                />
              </View>
              <View style={styles.flex}>
                <AppText weight={isSelected ? 'bold' : 'medium'} size={14}>
                  {opt.label}
                </AppText>
                <AppText size={12} color={theme.colors.textSecondary}>
                  {opt.description}
                </AppText>
              </View>
              {isSelected ? (
                <Icon name="check-circle" size={22} color={theme.colors.primary} />
              ) : (
                <Icon name="circle-outline" size={22} color={theme.colors.textTertiary} />
              )}
            </PressableScale>
          );
        })}
      </View>

      {/* 4. Haptic & Tactile Feedback */}
      <View style={styles.sectionHeaderRow}>
        <Icon name="vibrate" size={16} color={theme.colors.primary} />
        <AppText variant="label" weight="bold" color={theme.colors.primary} style={styles.sectionHeaderText}>
          HAPTIC & TACTILE FEEDBACK
        </AppText>
      </View>

      <View
        style={[
          styles.groupCard,
          {
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.outlineVariant,
            ...elevation(1, theme.colors.shadow),
          },
        ]}>
        <View style={styles.itemRow}>
          <View style={[styles.itemIconCircle, { backgroundColor: `${theme.colors.primary}18` }]}>
            <Icon name="vibrate" size={20} color={theme.colors.primary} />
          </View>
          <View style={styles.flex}>
            <AppText weight="bold" size={14}>
              Response Completion Vibration
            </AppText>
            <AppText size={12} color={theme.colors.textSecondary}>
              Slight tactile pulse when AI completes generation
            </AppText>
          </View>
          <Switch
            value={hapticsEnabled}
            onValueChange={val => {
              void setHapticsEnabled(val);
              if (val) hapticFeedback.testVibration();
            }}
            thumbColor={hapticsEnabled ? theme.colors.primary : '#ccc'}
            trackColor={{ false: '#767577', true: `${theme.colors.primary}55` }}
          />
        </View>

        <View style={[styles.testVoiceContainer, { borderTopColor: theme.colors.outlineVariant }]}>
          <PressableComp
            onPress={() => {
              hapticFeedback.testVibration();
              toast.info('Slight completion vibration triggered');
            }}
            style={[styles.testVoiceBtn, { backgroundColor: theme.colors.surfaceContainerHigh }]}>
            <Icon name="vibrate" size={18} color={theme.colors.primary} />
            <AppText weight="bold" size={13} color={theme.colors.primary} style={{ marginLeft: 6 }}>
              Test Completion Vibration
            </AppText>
          </PressableComp>
        </View>
      </View>

      {/* 5. Data & Storage Management */}
      <View style={styles.sectionHeaderRow}>
        <Icon name="database-outline" size={16} color={theme.colors.primary} />
        <AppText variant="label" weight="bold" color={theme.colors.primary} style={styles.sectionHeaderText}>
          DATA & STORAGE MANAGEMENT
        </AppText>
      </View>

      <View
        style={[
          styles.groupCard,
          {
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.outlineVariant,
            ...elevation(1, theme.colors.shadow),
          },
        ]}>
        <View style={styles.infoRow}>
          <View style={styles.flex}>
            <AppText size={13} weight="bold" color={theme.colors.textPrimary}>
              Local Knowledge Database
            </AppText>
            <AppText size={11} color={theme.colors.textSecondary}>
              Indexed SQLite storage for offline embeddings & chats
            </AppText>
          </View>
          <View style={[styles.statusBadge, { backgroundColor: 'rgba(16, 185, 129, 0.12)' }]}>
            <View style={styles.statusDot} />
            <AppText size={11} weight="bold" color="#10B981" style={{ marginLeft: 4 }}>
              Operational
            </AppText>
          </View>
        </View>

        <PressableComp
          onPress={() => setShowClearHistory(true)}
          style={[styles.itemRow, { borderTopWidth: 1, borderTopColor: theme.colors.outlineVariant }]}
          accessibilityRole="button"
          accessibilityLabel="Clear local chat history">
          <View style={[styles.itemIconCircle, { backgroundColor: 'rgba(239, 68, 68, 0.12)' }]}>
            <Icon name="trash-can-outline" size={20} color={theme.colors.error} />
          </View>
          <View style={styles.flex}>
            <AppText weight="bold" size={14} color={theme.colors.error}>
              Clear Chat History
            </AppText>
            <AppText size={12} color={theme.colors.textSecondary}>
              Reset saved conversations and messages on this device
            </AppText>
          </View>
          <Icon name="chevron-right" size={20} color={theme.colors.textTertiary} />
        </PressableComp>

        <PressableComp
          onPress={() => setShowClearCache(true)}
          style={[styles.itemRow, { borderTopWidth: 1, borderTopColor: theme.colors.outlineVariant }]}
          accessibilityRole="button"
          accessibilityLabel="Clear temporary application cache">
          <View style={[styles.itemIconCircle, { backgroundColor: `${theme.colors.primary}14` }]}>
            <Icon name="broom" size={20} color={theme.colors.primary} />
          </View>
          <View style={styles.flex}>
            <AppText weight="bold" size={14} color={theme.colors.textPrimary}>
              Clear App Cache
            </AppText>
            <AppText size={12} color={theme.colors.textSecondary}>
              Free up temporary audio files and document export caches
            </AppText>
          </View>
          <Icon name="chevron-right" size={20} color={theme.colors.textTertiary} />
        </PressableComp>

        <PressableComp
          onPress={() => void handleExportSovereignArchive()}
          disabled={isExportingArchive}
          style={[styles.itemRow, { borderTopWidth: 1, borderTopColor: theme.colors.outlineVariant }]}
          accessibilityRole="button"
          accessibilityLabel="Export sovereign data archive">
          <View style={[styles.itemIconCircle, { backgroundColor: `${theme.colors.primary}14` }]}>
            <Icon name="database-export-outline" size={20} color={theme.colors.primary} />
          </View>
          <View style={styles.flex}>
            <AppText weight="bold" size={14} color={theme.colors.textPrimary}>
              {isExportingArchive ? 'Preparing Backup...' : 'Export Sovereign Archive'}
            </AppText>
            <AppText size={12} color={theme.colors.textSecondary}>
              Export full JSON backup of chats and documents catalog
            </AppText>
          </View>
          <Icon name="chevron-right" size={20} color={theme.colors.textTertiary} />
        </PressableComp>
      </View>

      {/* 6. Security & Air-Gapped Privacy */}
      <View style={styles.sectionHeaderRow}>
        <Icon name="shield-lock-outline" size={16} color={theme.colors.primary} />
        <AppText variant="label" weight="bold" color={theme.colors.primary} style={styles.sectionHeaderText}>
          SECURITY & AIR-GAPPED PRIVACY
        </AppText>
      </View>

      <View
        style={[
          styles.groupCard,
          {
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.outlineVariant,
            ...elevation(1, theme.colors.shadow),
          },
        ]}>
        <View style={styles.itemRow}>
          <View style={[styles.itemIconCircle, { backgroundColor: `${theme.colors.primary}14` }]}>
            <Icon name="fingerprint" size={20} color={theme.colors.primary} />
          </View>
          <View style={styles.flex}>
            <AppText weight="bold" size={14} color={theme.colors.textPrimary}>
              Biometric App Shield
            </AppText>
            <AppText size={12} color={theme.colors.textSecondary}>
              Require biometric / device lock for access
            </AppText>
          </View>
          <Switch
            value={biometricLock}
            onValueChange={handleToggleBiometricLock}
            thumbColor={biometricLock ? theme.colors.primary : '#ccc'}
            trackColor={{ false: '#767577', true: `${theme.colors.primary}55` }}
          />
        </View>

        <View style={[styles.infoRow, { marginTop: 12, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.outlineVariant }]}>
          <View style={{ flex: 1, paddingRight: 8 }}>
            <AppText size={13} weight="bold" color={theme.colors.textPrimary}>
              Air-Gapped Sovereign Storage
            </AppText>
            <AppText size={11} color={theme.colors.textSecondary}>
              Zero analytics, encrypted platform keychain & 100% private local Room/AsyncStorage
            </AppText>
          </View>
          <View style={[styles.sovereignBadge, { backgroundColor: 'rgba(16, 185, 129, 0.12)', borderColor: 'rgba(16, 185, 129, 0.25)', borderWidth: 1 }]}>
            <View style={[styles.statusDot, { backgroundColor: '#10B981' }]} />
            <AppText size={11} weight="bold" color="#10B981">
              Encrypted
            </AppText>
          </View>
        </View>
      </View>

      {/* 7. Application Details */}
      <View style={styles.sectionHeaderRow}>
        <Icon name="information-outline" size={16} color={theme.colors.textSecondary} />
        <AppText variant="label" weight="bold" color={theme.colors.textSecondary} style={styles.sectionHeaderText}>
          APPLICATION DETAILS
        </AppText>
      </View>

      <View
        style={[
          styles.groupCard,
          {
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.outlineVariant,
            ...elevation(1, theme.colors.shadow),
          },
        ]}>
        <View style={styles.infoRow}>
          <AppText size={13} color={theme.colors.textSecondary}>
            App Version
          </AppText>
          <AppText size={13} weight="bold" color={theme.colors.textPrimary}>
            LocalMind v1.0.0 (Production)
          </AppText>
        </View>

        <View style={[styles.infoRow, { marginTop: 12, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.outlineVariant }]}>
          <View style={{ flex: 1, paddingRight: 8 }}>
            <AppText size={13} weight="bold" color={theme.colors.textPrimary}>
              Starting Tour & Onboarding
            </AppText>
            <AppText size={11} color={theme.colors.textSecondary}>
              Re-explore private AI features & startup screens
            </AppText>
          </View>
          <PressableComp
            onPress={() => {
              hapticFeedback.lightTick();
              nav.navigate('Onboarding', { previewMode: true });
            }}
            style={[styles.smallActionBtn, { backgroundColor: theme.colors.surfaceContainerHigh, borderColor: theme.colors.outlineVariant }]}
            accessibilityRole="button"
            accessibilityLabel="Replay starting screens">
            <AppText size={12} weight="bold" color={theme.colors.primary}>
              View Tour
            </AppText>
          </PressableComp>
        </View>

      </View>

      {/* 7. Logout Button */}
      <PressableComp
        onPress={() => setShowLogout(true)}
        style={[styles.logoutBtn, { borderColor: theme.colors.error }]}
        accessibilityRole="button"
        accessibilityLabel="Log out of account">
        <Icon name="logout" size={18} color={theme.colors.error} />
        <AppText color={theme.colors.error} weight="bold" size={14} style={{ marginLeft: 8 }}>
          Log Out of LocalMind
        </AppText>
      </PressableComp>

      {/* Language Selection Modal */}
      <Modal
        visible={showLanguageModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowLanguageModal(false)}>
        <Pressable style={styles.modalOverlay} onPress={() => setShowLanguageModal(false)}>
          <Pressable
            style={[styles.modalBox, { backgroundColor: theme.colors.surface, maxHeight: '85%' }]}
            onPress={e => e.stopPropagation()}>
            <View style={styles.modalHeaderRow}>
              <View style={{ flex: 1 }}>
                <AppText variant="title" weight="bold" style={{ marginBottom: 2 }}>
                  Voice Language
                </AppText>
                <AppText color={theme.colors.textSecondary} size={12}>
                  Choose pronunciation for reading answers aloud
                </AppText>
              </View>
              <Pressable
                onPress={() => setShowLanguageModal(false)}
                hitSlop={8}
                style={styles.modalCloseBtn}>
                <Icon name="close" size={20} color={theme.colors.textSecondary} />
              </Pressable>
            </View>

            {/* Language Search Input */}
            <View
              style={[
                styles.langSearchBox,
                {
                  backgroundColor: theme.colors.surfaceContainerHigh,
                  borderColor: theme.colors.outlineVariant,
                },
              ]}>
              <Icon name="magnify" size={18} color={theme.colors.textSecondary} />
              <TextInput
                value={languageSearchQuery}
                onChangeText={setLanguageSearchQuery}
                placeholder="Search languages..."
                placeholderTextColor={theme.colors.textTertiary}
                style={[styles.langSearchInput, { color: theme.colors.textPrimary }]}
              />
              {languageSearchQuery ? (
                <Pressable onPress={() => setLanguageSearchQuery('')} hitSlop={6}>
                  <Icon name="close-circle" size={16} color={theme.colors.textTertiary} />
                </Pressable>
              ) : null}
            </View>

            <ScrollView style={{ maxHeight: 320 }} showsVerticalScrollIndicator={false}>
              {filteredLanguages.map((lang, idx) => {
                const isSelected = ttsLanguage === lang.code;
                return (
                  <PressableComp
                    key={lang.code}
                    onPress={() => {
                      void setTtsLanguage(lang.code);
                      setShowLanguageModal(false);
                      toast.success(`Voice set to ${lang.name}`);
                    }}
                    style={[
                      styles.langOptionRow,
                      idx > 0 && { borderTopWidth: 1, borderTopColor: theme.colors.outlineVariant },
                      isSelected && { backgroundColor: theme.colors.primaryContainer },
                    ]}>
                    <AppText size={22} style={{ marginRight: spacing.md }}>
                      {lang.flag}
                    </AppText>
                    <View style={styles.flex}>
                      <AppText weight={isSelected ? 'bold' : 'medium'} size={14}>
                        {lang.name}
                      </AppText>
                      <AppText size={12} color={theme.colors.textSecondary}>
                        {lang.nativeName}
                      </AppText>
                    </View>
                    {isSelected ? (
                      <Icon name="check-circle" size={20} color={theme.colors.primary} />
                    ) : (
                      <Icon name="circle-outline" size={20} color={theme.colors.textTertiary} />
                    )}
                  </PressableComp>
                );
              })}
            </ScrollView>

            <ButtonComp
              variant="outlined"
              title="Close"
              onPress={() => setShowLanguageModal(false)}
              style={{ marginTop: spacing.md }}
            />
          </Pressable>
        </Pressable>
      </Modal>

      {/* Edit Name Modal */}
      <Modal
        visible={showEditModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowEditModal(false)}>
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setShowEditModal(false)} />
          <View
            style={[styles.modalBox, { backgroundColor: theme.colors.surface }]}
            onStartShouldSetResponder={() => true}>
            <AppText variant="title" weight="bold" style={{ marginBottom: spacing.xs }}>
              Edit Display Name
            </AppText>
            <AppText color={theme.colors.textSecondary} size={13} style={{ marginBottom: spacing.lg }}>
              Enter your name as you would like it to appear on your profile and greetings.
            </AppText>

            <TextInput
              value={editNameInput}
              onChangeText={setEditNameInput}
              placeholder="e.g. Anuj Dalvadi"
              placeholderTextColor={theme.colors.textTertiary}
              autoFocus
              style={[
                styles.modalInput,
                {
                  backgroundColor: theme.colors.surfaceContainerHigh,
                  color: theme.colors.textPrimary,
                  borderColor: theme.colors.outlineVariant,
                },
              ]}
            />

            <View style={[styles.modalActions, { gap: spacing.md }]}>
              <View style={{ flex: 1 }}>
                <ButtonComp
                  variant="outlined"
                  title="Cancel"
                  onPress={() => setShowEditModal(false)}
                />
              </View>
              <View style={{ flex: 1 }}>
                <ButtonComp
                  variant="primary"
                  title="Save Changes"
                  onPress={() => void handleSaveName()}
                  disabled={!editNameInput.trim()}
                />
              </View>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Clear History Confirmation */}
      <ConfirmDialog
        visible={showClearHistory}
        title="Clear Chat History"
        message="Are you sure you want to delete all saved conversations on this device? Indexed documents will not be deleted."
        destructive
        confirmLabel="Clear History"
        onConfirm={() => void handleClearHistory()}
        onCancel={() => setShowClearHistory(false)}
      />

      {/* Clear Cache Confirmation */}
      <ConfirmDialog
        visible={showClearCache}
        title="Clear App Cache"
        message="Free up temporary cached audio files, document export caches, and preview buffers? Your indexed documents and chat history will remain safe."
        confirmLabel="Clear Cache"
        onConfirm={() => void handleClearCache()}
        onCancel={() => setShowClearCache(false)}
      />

      {/* Logout Confirmation */}
      <ConfirmDialog
        visible={showLogout}
        title="Log Out"
        message="Are you sure you want to log out of LocalMind AI?"
        destructive
        confirmLabel="Log Out"
        onConfirm={() => {
          void logout();
          setShowLogout(false);
        }}
        onCancel={() => setShowLogout(false)}
      />
    </Screen>
  </UI.ErrorBoundary>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: spacing.lg,
    paddingBottom: 48,
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.lg,
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
  },
  headerIconButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleContainer: {
    flex: 1,
    marginHorizontal: spacing.md,
  },

  heroCard: {
    borderRadius: radius.xl,
    borderWidth: 1,
    overflow: 'hidden',
    marginBottom: spacing.xl,
  },
  heroAccentBar: {
    height: 4,
    width: '100%',
  },
  heroContent: {
    padding: spacing.lg,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
  },
  avatarWrapper: {
    position: 'relative',
  },
  avatarEditBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  heroInfo: {
    flex: 1,
    gap: 4,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  heroName: {
    fontSize: 22,
    lineHeight: 28,
    flex: 1,
  },
  emailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 1,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  roleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  sovereignBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
    gap: 4,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#10B981',
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    marginTop: spacing.lg,
    paddingTop: spacing.md,
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  statIconBadge: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  statDivider: {
    width: 1,
    height: 40,
  },

  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.xs,
    marginTop: spacing.md,
    paddingHorizontal: 2,
    gap: 6,
  },
  sectionHeaderText: {
    letterSpacing: 0.8,
    fontSize: 11.5,
  },
  groupCard: {
    borderRadius: radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
    marginBottom: spacing.lg,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    gap: spacing.md,
    minHeight: 56,
  },
  themeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    gap: spacing.md,
    minHeight: 56,
  },
  itemIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.full,
    marginLeft: 6,
  },
  flex: {
    flex: 1,
    gap: 2,
  },

  speedSection: {
    borderTopWidth: 1,
    padding: spacing.md,
    gap: spacing.sm,
  },
  speedHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  speedLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  speedBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  speedChips: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  speedChip: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  testVoiceContainer: {
    borderTopWidth: 1,
    padding: spacing.sm,
  },
  testVoiceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: radius.md,
  },

  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.md,
  },
  smallActionBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderRadius: radius.lg,
    paddingVertical: 14,
    marginTop: spacing.sm,
    marginBottom: spacing.xl,
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xl,
  },
  modalBox: {
    width: '100%',
    maxWidth: 400,
    borderRadius: radius.xl,
    padding: spacing.lg,
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  modalCloseBtn: {
    padding: 4,
  },
  langSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm,
    marginBottom: spacing.md,
  },
  langSearchInput: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: spacing.xs,
    fontSize: 13,
  },
  langOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
  },
  modalInput: {
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    fontSize: 15,
    marginBottom: spacing.xl,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
});
