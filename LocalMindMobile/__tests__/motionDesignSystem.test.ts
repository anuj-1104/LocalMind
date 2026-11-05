import { motion } from '../src/theme/motion';
import { lightColors, darkColors, buildTheme, lightTheme, darkTheme } from '../src/theme';
import { useSettingsStore } from '../src/store/settingsStore';

describe('Phase 1: Design System & Motion Foundation', () => {
  describe('Motion Physics & Tokens', () => {
    it('defines purposeful duration tokens matching the specification', () => {
      expect(motion.duration.instant).toBe(100);
      expect(motion.duration.fast).toBe(150);
      expect(motion.duration.base).toBe(250);
      expect(motion.duration.slow).toBe(380);
      expect(motion.duration.entrance).toBe(450);
    });

    it('provides Reanimated 3 spring physics presets on the UI thread', () => {
      // Snappy for buttons
      expect(motion.spring.snappy.damping).toBe(22);
      expect(motion.spring.snappy.stiffness).toBe(280);

      // Gentle for sheets
      expect(motion.spring.gentle.damping).toBe(24);
      expect(motion.spring.gentle.stiffness).toBe(160);

      // Bouncy for badges
      expect(motion.spring.bouncy.damping).toBe(14);
      expect(motion.spring.bouncy.stiffness).toBe(180);
    });

    it('configures stagger step and max items', () => {
      expect(motion.stagger.step).toBe(45);
      expect(motion.stagger.maxItems).toBe(8);
    });

    it('configures tactile press physics parameters', () => {
      expect(motion.press.activeScale).toBe(0.96);
      expect(motion.press.subtleScale).toBe(0.98);
      expect(motion.press.durationIn).toBe(100);
      expect(motion.press.durationOut).toBe(150);
    });
  });

  describe('Semantic Color & Theme Tokens', () => {
    it('provides WCAG AA compliant redesign tokens in light and dark palettes', () => {
      // Light Palette
      expect(lightColors.surfaceSubtle).toBe('#F8FAFC');
      expect(lightColors.borderSubtle).toBe('rgba(15, 23, 42, 0.08)');
      expect(lightColors.accentGlow).toBe('rgba(79, 70, 229, 0.12)');
      expect(lightColors.brandViolet).toBe('#8B5CF6');
      expect(lightColors.brandCyan).toBe('#06B6D4');
      expect(lightColors.gradientCard.length).toBe(2);
      expect(lightColors.gradientHeader.length).toBe(2);

      // Dark Palette
      expect(darkColors.surfaceSubtle).toBe('#0E0F17');
      expect(darkColors.borderSubtle).toBe('rgba(255, 255, 255, 0.08)');
      expect(darkColors.accentGlow).toBe('rgba(99, 102, 241, 0.18)');
      expect(darkColors.brandViolet).toBe('#A78BFA');
      expect(darkColors.brandCyan).toBe('#22D3EE');
      expect(darkColors.gradientCard.length).toBe(2);
      expect(darkColors.gradientHeader.length).toBe(2);
    });

    it('assembles motion physics inside the built theme', () => {
      const theme = buildTheme(false);
      expect(theme.motion).toBeDefined();
      expect(theme.motion.duration.base).toBe(250);
      expect(theme.colors.brandViolet).toBe('#8B5CF6');

      const dark = buildTheme(true);
      expect(dark.dark).toBe(true);
      expect(dark.motion.spring.snappy).toBeDefined();
    });
  });

  describe('Feature Flag & Rollback Safety', () => {
    it('defaults useNewDesign to true for the redesign branch', () => {
      const state = useSettingsStore.getState();
      expect(state.useNewDesign).toBe(true);
    });

    it('allows toggling useNewDesign to false for instant rollback', async () => {
      await useSettingsStore.getState().setUseNewDesign(false);
      expect(useSettingsStore.getState().useNewDesign).toBe(false);

      // Re-enable for redesign
      await useSettingsStore.getState().setUseNewDesign(true);
      expect(useSettingsStore.getState().useNewDesign).toBe(true);
    });
  });
});

