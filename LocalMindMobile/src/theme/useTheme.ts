/** Theme hook accessor. Reads the active preference from the theme store. */
import { useColorScheme } from 'react-native';
import { useThemeStore } from '../store/themeStore';
import { buildTheme } from './index';

export function useTheme() {
  const systemScheme = useColorScheme();
  const preference = useThemeStore(state => state.preference);

  const isDark = preference === 'dark' || (preference === 'system' && systemScheme === 'dark');
  return buildTheme(isDark);
}

export type UseThemeReturn = ReturnType<typeof useTheme>;
