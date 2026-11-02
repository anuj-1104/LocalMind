/**
 * Centralized Toast Notification Context.
 * Provides lightweight, non-intrusive floating status alerts (success, error, warning, info).
 */
import React, { createContext, useContext, useState, useCallback, useRef } from 'react';
import { StyleSheet, Animated } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '../components/AppText';
import { Icon } from '../components/Icon';
import { radius, spacing } from '../theme/spacing';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

interface ToastItem {
  id: string;
  type: ToastType;
  message: string;
}

interface ToastContextValue {
  show: (message: string, type?: ToastType) => void;
  success: (message: string) => void;
  error: (message: string) => void;
  warning: (message: string) => void;
  info: (message: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export const useToast = (): ToastContextValue => {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return ctx;
};

const TOAST_ICONS: Record<ToastType, { icon: string; bg: string; color: string }> = {
  success: { icon: 'check-circle', bg: '#064E3B', color: '#34D399' },
  error: { icon: 'alert-circle', bg: '#451212', color: '#F87171' },
  warning: { icon: 'alert', bg: '#452A0A', color: '#FBBF24' },
  info: { icon: 'information', bg: '#1E293B', color: '#60A5FA' },
};

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<ToastItem | null>(null);
  const opacityAnim = useRef(new Animated.Value(0)).current;
  const translateYAnim = useRef(new Animated.Value(-20)).current;
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const hide = useCallback(() => {
    Animated.parallel([
      Animated.timing(opacityAnim, { toValue: 0, duration: 200, useNativeDriver: true }),
      Animated.timing(translateYAnim, { toValue: -20, duration: 200, useNativeDriver: true }),
    ]).start(() => setToast(null));
  }, [opacityAnim, translateYAnim]);

  const show = useCallback(
    (message: string, type: ToastType = 'info') => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      setToast({ id: String(Date.now()), type, message });
      opacityAnim.setValue(0);
      translateYAnim.setValue(-20);

      Animated.parallel([
        Animated.spring(translateYAnim, { toValue: 0, tension: 80, friction: 8, useNativeDriver: true }),
        Animated.timing(opacityAnim, { toValue: 1, duration: 200, useNativeDriver: true }),
      ]).start();

      timerRef.current = setTimeout(() => {
        hide();
      }, 3500);
    },
    [hide, opacityAnim, translateYAnim],
  );

  const value: ToastContextValue = React.useMemo(
    () => ({
      show,
      success: msg => show(msg, 'success'),
      error: msg => show(msg, 'error'),
      warning: msg => show(msg, 'warning'),
      info: msg => show(msg, 'info'),
    }),
    [show],
  );

  const currentTheme = toast ? TOAST_ICONS[toast.type] : null;
  const toastTop = insets.top + 20;

  return (
    <ToastContext.Provider value={value}>
      {children}
      {toast && currentTheme && (
        <Animated.View
          style={[
            styles.toastContainer,
            {
              top: toastTop,
              backgroundColor: currentTheme.bg,
              borderColor: currentTheme.color,
              opacity: opacityAnim,
              transform: [{ translateY: translateYAnim }],
            },
          ]}>
          <Icon name={currentTheme.icon as any} size={20} color={currentTheme.color} />
          <AppText size={13} weight="medium" color="#FFFFFF" style={styles.toastText}>
            {toast.message}
          </AppText>
        </Animated.View>
      )}
    </ToastContext.Provider>
  );
};

const styles = StyleSheet.create({
  toastContainer: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    zIndex: 9999,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.md,
    borderWidth: 1,
    elevation: 8,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
  },
  toastText: {
    marginLeft: spacing.sm,
    flex: 1,
    lineHeight: 18,
  },
});
