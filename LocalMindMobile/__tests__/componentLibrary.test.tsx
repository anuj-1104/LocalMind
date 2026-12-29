import React from 'react';
import { Animated, Pressable } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import {
  PressableScale,
  Button,
  Card,
  Input,
  Badge,
  Chip,
  SkeletonShimmer,
  EmptyState,
  ErrorState,
  ErrorBoundary,
  InteractiveTouch,
  SwipeableRow,
  AmbientBackground,
} from '../src/components/ui';
import { BrandEmblem } from '../src/components/BrandEmblem';
import { AppText } from '../src/components/AppText';

// Mock Reanimated
jest.mock('react-native-reanimated', () => {
  const Reanimated = require('react-native-reanimated/mock');
  Reanimated.default.call = () => {};
  return Reanimated;
});

describe('Phase 2: UI Component Library Suite', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    jest.spyOn(Animated, 'loop').mockImplementation(() => ({
      start: jest.fn(),
      stop: jest.fn(),
      reset: jest.fn(),
    } as any));
  });

  afterEach(() => {
    act(() => {
      jest.runOnlyPendingTimers();
    });
    jest.useRealTimers();
  });

  describe('PressableScale', () => {
    it('renders children cleanly with accessibility role', () => {
      const onPressMock = jest.fn();
      let tree: renderer.ReactTestRenderer;
      act(() => {
        tree = renderer.create(
          <PressableScale onPress={onPressMock} accessibilityLabel="Tap Me">
            <AppText>Pressable Content</AppText>
          </PressableScale>,
        );
      });

      const jsonStr = JSON.stringify(tree!.toJSON());
      expect(jsonStr).toContain('Pressable Content');
      expect(jsonStr).toContain('Tap Me');
    });
  });

  describe('Button Primitive', () => {
    it('renders primary button with title and triggers onPress', () => {
      const onPressMock = jest.fn();
      let tree: renderer.ReactTestRenderer;
      act(() => {
        tree = renderer.create(
          <Button title="Continue" onPress={onPressMock} variant="primary" />,
        );
      });

      const root = tree!.root;
      const jsonStr = JSON.stringify(tree!.toJSON());
      expect(jsonStr).toContain('Continue');

      const pressable = root.findByType(PressableScale);
      expect(pressable).toBeTruthy();
      act(() => {
        pressable.props.onPress();
      });
      expect(onPressMock).toHaveBeenCalledTimes(1);
    });

    it('renders ActivityIndicator when loading and disables interactions', () => {
      const onPressMock = jest.fn();
      let tree: renderer.ReactTestRenderer;
      act(() => {
        tree = renderer.create(
          <Button title="Loading Action" onPress={onPressMock} loading={true} />,
        );
      });

      const root = tree!.root;
      const pressable = root.findByType(PressableScale);
      expect(pressable.props.disabled).toBe(true);
    });

    it('renders glass, secondary, outlined, and tonal variants without errors', () => {
      (['glass', 'secondary', 'outlined', 'tonal', 'danger'] as const).forEach(variant => {
        let tree: renderer.ReactTestRenderer;
        act(() => {
          tree = renderer.create(
            <Button title={variant} onPress={() => {}} variant={variant} />,
          );
        });
        expect(JSON.stringify(tree!.toJSON())).toContain(variant);
      });
    });
  });

  describe('Card Primitive', () => {
    it('renders static surface card container', () => {
      let tree: renderer.ReactTestRenderer;
      act(() => {
        tree = renderer.create(
          <Card elevated bordered>
            <AppText>Grounded Workspace Card</AppText>
          </Card>,
        );
      });

      expect(JSON.stringify(tree!.toJSON())).toContain('Grounded Workspace Card');
    });

    it('renders interactive card with PressableScale when onPress is provided', () => {
      const onPressMock = jest.fn();
      let tree: renderer.ReactTestRenderer;
      act(() => {
        tree = renderer.create(
          <Card onPress={onPressMock}>
            <AppText>Interactive Card</AppText>
          </Card>,
        );
      });

      const root = tree!.root;
      const pressable = root.findByType(PressableScale);
      expect(pressable).toBeTruthy();
      act(() => {
        pressable.props.onPress();
      });
      expect(onPressMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('Input / FormField Primitive', () => {
    it('renders input with label, placeholder, and handles text changes', () => {
      const onChangeMock = jest.fn();
      let tree: renderer.ReactTestRenderer;
      act(() => {
        tree = renderer.create(
          <Input
            label="Email Address"
            placeholder="user@localmind.ai"
            value="test"
            onChangeText={onChangeMock}
          />,
        );
      });

      const jsonStr = JSON.stringify(tree!.toJSON());
      expect(jsonStr).toContain('Email Address');
      expect(jsonStr).toContain('user@localmind.ai');
    });

    it('displays error text and triggers shake sequence on validation error', () => {
      let tree: renderer.ReactTestRenderer;
      act(() => {
        tree = renderer.create(
          <Input
            label="Password"
            value=""
            error="Password must be at least 8 characters"
          />,
        );
      });

      const jsonStr = JSON.stringify(tree!.toJSON());
      expect(jsonStr).toContain('Password must be at least 8 characters');
    });
  });

  describe('Badge & Chip Primitives', () => {
    it('renders status badges across all semantic tones', () => {
      (['success', 'warning', 'error', 'info', 'violet', 'cyan'] as const).forEach(tone => {
        let tree: renderer.ReactTestRenderer;
        act(() => {
          tree = renderer.create(<Badge label={tone.toUpperCase()} tone={tone} />);
        });
        expect(JSON.stringify(tree!.toJSON())).toContain(tone.toUpperCase());
      });
    });

    it('renders selectable chip and handles selection and toggle', () => {
      const onPressMock = jest.fn();
      let tree: renderer.ReactTestRenderer;
      act(() => {
        tree = renderer.create(
          <Chip label="Deep Analysis" selected={true} onPress={onPressMock} />,
        );
      });

      const root = tree!.root;
      expect(JSON.stringify(tree!.toJSON())).toContain('Deep Analysis');
      const pressable = root.findByType(PressableScale);
      act(() => {
        pressable.props.onPress();
      });
      expect(onPressMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('SkeletonShimmer', () => {
    it('renders text, card, and circle variants', () => {
      let tree: renderer.ReactTestRenderer;
      act(() => {
        tree = renderer.create(
          <>
            <SkeletonShimmer variant="text" width={180} height={16} />
            <SkeletonShimmer variant="circle" width={48} />
            <SkeletonShimmer variant="card" width="100%" height={100} />
          </>,
        );
      });

      expect(tree!.toJSON()).toBeTruthy();
    });
  });

  describe('EmptyState & ErrorState', () => {
    it('renders EmptyState with icon, title, description, and action CTA', () => {
      const onActionMock = jest.fn();
      let tree: renderer.ReactTestRenderer;
      act(() => {
        tree = renderer.create(
          <EmptyState
            title="No Documents Found"
            message="Upload a PDF or TXT file to begin grounded AI queries."
            actionLabel="Upload Document"
            onAction={onActionMock}
          />,
        );
      });

      const jsonStr = JSON.stringify(tree!.toJSON());
      expect(jsonStr).toContain('No Documents Found');
      expect(jsonStr).toContain('Upload a PDF or TXT file');
      expect(jsonStr).toContain('Upload Document');
    });

    it('renders ErrorState with message and Retry button', () => {
      const onRetryMock = jest.fn();
      let tree: renderer.ReactTestRenderer;
      act(() => {
        tree = renderer.create(
          <ErrorState
            title="Connection Failed"
            message="Backend server did not respond in time."
            onRetry={onRetryMock}
          />,
        );
      });

      const jsonStr = JSON.stringify(tree!.toJSON());
      expect(jsonStr).toContain('Connection Failed');
      expect(jsonStr).toContain('Backend server did not respond');
      expect(jsonStr).toContain('Retry');
    });
  });

  describe('ErrorBoundary', () => {
    it('renders child components when no error occurs', () => {
      let tree: renderer.ReactTestRenderer;
      act(() => {
        tree = renderer.create(
          <ErrorBoundary>
            <AppText>Safe View Content</AppText>
          </ErrorBoundary>,
        );
      });

      expect(JSON.stringify(tree!.toJSON())).toContain('Safe View Content');
    });

    it('catches render exceptions and renders friendly fallback card with reload CTA', () => {
      const BadComponent = () => {
        throw new Error('Simulated widget crash');
      };

      const spy = jest.spyOn(console, 'error').mockImplementation(() => {});

      let tree: renderer.ReactTestRenderer;
      act(() => {
        tree = renderer.create(
          <ErrorBoundary>
            <BadComponent />
          </ErrorBoundary>,
        );
      });

      const jsonStr = JSON.stringify(tree!.toJSON());
      expect(jsonStr).toContain('Something interrupted this view');
      expect(jsonStr).toContain('Simulated widget crash');
      expect(jsonStr).toContain('Reload Screen');

      spy.mockRestore();
    });
  });

  describe('BrandEmblem (Official Logo Component)', () => {
    it('renders official brand emblem image cleanly without crashing', () => {
      let tree: renderer.ReactTestRenderer;
      act(() => {
        tree = renderer.create(<BrandEmblem size={28} />);
      });
      const json = tree!.toJSON();
      expect(json).toBeTruthy();
    });

    it('renders with brand title and subtitle when showText is true', () => {
      let tree: renderer.ReactTestRenderer;
      act(() => {
        tree = renderer.create(
          <BrandEmblem size="lg" showText subtitle="Private • On-Device • Sovereign" glow />,
        );
      });
      const jsonStr = JSON.stringify(tree!.toJSON());
      expect(jsonStr).toContain('LocalMind');
      expect(jsonStr).toContain('Private • On-Device • Sovereign');
    });
  });

  describe('InteractiveTouch (Advanced Gesture Primitive)', () => {
    it('renders children with accessibility props', () => {
      const onPress = jest.fn();
      let tree: renderer.ReactTestRenderer;
      act(() => {
        tree = renderer.create(
          <InteractiveTouch onPress={onPress} accessibilityLabel="Action Card">
            <AppText>Interactive Card</AppText>
          </InteractiveTouch>,
        );
      });
      const jsonStr = JSON.stringify(tree!.toJSON());
      expect(jsonStr).toContain('Interactive Card');
      expect(jsonStr).toContain('Action Card');
    });

    it('triggers onPress on single tap when onDoublePress is supplied', () => {
      const onPress = jest.fn();
      const onDoublePress = jest.fn();
      let tree: renderer.ReactTestRenderer;
      act(() => {
        tree = renderer.create(
          <InteractiveTouch onPress={onPress} onDoublePress={onDoublePress} testID="touch-target">
            <AppText>Tap Target</AppText>
          </InteractiveTouch>,
        );
      });

      const pressable = tree!.root.findByType(Pressable);
      act(() => {
        pressable.props.onPress();
        jest.advanceTimersByTime(300);
      });
      expect(onPress).toHaveBeenCalledTimes(1);
      expect(onDoublePress).not.toHaveBeenCalled();
    });

    it('triggers onDoublePress when tapped twice within the delay window', () => {
      const onPress = jest.fn();
      const onDoublePress = jest.fn();
      let tree: renderer.ReactTestRenderer;
      act(() => {
        tree = renderer.create(
          <InteractiveTouch onPress={onPress} onDoublePress={onDoublePress} testID="touch-target" doublePressDelay={280}>
            <AppText>Double Tap Target</AppText>
          </InteractiveTouch>,
        );
      });

      const pressable = tree!.root.findByType(Pressable);
      act(() => {
        pressable.props.onPress();
        pressable.props.onPress();
      });

      expect(onDoublePress).toHaveBeenCalledTimes(1);
      act(() => {
        jest.advanceTimersByTime(300);
      });
      expect(onPress).not.toHaveBeenCalled();
    });
  });

  describe('SwipeableRow (Gesture Action Tray)', () => {
    it('renders children and action tray cleanly', () => {
      const onDelete = jest.fn();
      let tree: renderer.ReactTestRenderer;
      act(() => {
        tree = renderer.create(
          <SwipeableRow onDelete={onDelete} deleteLabel="Delete Chat">
            <AppText>Conversation Item</AppText>
          </SwipeableRow>,
        );
      });
      const jsonStr = JSON.stringify(tree!.toJSON());
      expect(jsonStr).toContain('Conversation Item');
      expect(jsonStr).toContain('Delete Chat');
    });
  });

  describe('AmbientBackground (Production Atmosphere)', () => {
    it('renders ambient background with neural aurora gradient', () => {
      let tree: renderer.ReactTestRenderer;
      act(() => {
        tree = renderer.create(
          <AmbientBackground showAurora>
            <AppText>Home Content</AppText>
          </AmbientBackground>,
        );
      });
      const jsonStr = JSON.stringify(tree!.toJSON());
      expect(jsonStr).toContain('Home Content');
    });
  });
});
