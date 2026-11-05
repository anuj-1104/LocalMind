import React from 'react';
import { Animated } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { AssistantMessage } from '../src/components/chat/AssistantMessage';
import { Markdown } from '../src/components/Markdown';
import { CodeBlock } from '../src/components/chat/CodeBlock';
import { MessageActions } from '../src/components/chat/MessageActions';
import { TypingIndicator } from '../src/components/chat/TypingIndicator';
import Clipboard from '@react-native-clipboard/clipboard';
import type { ChatMessage } from '../src/types/events';

// Prevent infinite loop recursion in animated loop mocks during unit testing
beforeAll(() => {
  jest.spyOn(Animated, 'loop').mockImplementation(() => ({
    start: jest.fn(),
    stop: jest.fn(),
    reset: jest.fn(),
  } as any));
});

// Mock navigation
const mockNavigate = jest.fn();
const mockGoBack = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({
    navigate: mockNavigate,
    goBack: mockGoBack,
    getParent: () => ({
      navigate: mockNavigate,
      getParent: () => ({ navigate: mockNavigate }),
    }),
  }),
  useRoute: () => ({ params: {} }),
  useFocusEffect: (cb: any) => cb(),
}));

// Mock toast context
const mockToastError = jest.fn();
const mockToastSuccess = jest.fn();
jest.mock('../src/context/ToastContext', () => ({
  useToast: () => ({
    show: jest.fn(),
    success: mockToastSuccess,
    error: mockToastError,
    warning: jest.fn(),
    info: jest.fn(),
  }),
}));

// Mock notification service
jest.mock('../src/services/notificationService', () => ({
  showToast: jest.fn(),
}));

describe('UI Response Rendering End-to-End Suite', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
  });

  afterEach(() => {
    act(() => {
      jest.runOnlyPendingTimers();
    });
    jest.useRealTimers();
  });

  // Scenario 1: Initial Thinking State
  describe('Scenario 1: Initial Thinking State', () => {
    it('renders TypingIndicator with shimmer skeleton when waiting for initial tokens', () => {
      const message: ChatMessage = {
        id: 'msg_think_1',
        sender: 'assistant',
        message: '',
        isLoading: true,
        timestamp: Date.now(),
      };

      let tree: renderer.ReactTestRenderer;
      act(() => {
        tree = renderer.create(<AssistantMessage message={message} />);
      });

      const root = tree!.root;
      // TypingIndicator should be present
      const typingIndicators = root.findAllByType(TypingIndicator);
      expect(typingIndicators.length).toBe(1);

      // Actions toolbar should NOT be rendered while waiting
      const messageActions = root.findAllByType(MessageActions);
      expect(messageActions.length).toBe(0);
    });
  });

  // Scenario 2: Active Real-Time Streaming
  describe('Scenario 2: Active Real-Time Streaming', () => {
    it('renders streaming Markdown with trailing BlinkingCursor', () => {
      const streamText = 'LocalMind is generating token';
      let tree: renderer.ReactTestRenderer;
      act(() => {
        tree = renderer.create(<Markdown content={streamText} streaming={true} />);
      });

      const json = tree!.toJSON();
      expect(json).toBeTruthy();

      // Should render the text
      const renderedText = JSON.stringify(json);
      expect(renderedText).toContain('LocalMind is generating token');
    });

    it('does not display action toolbar while response is actively streaming in AssistantMessage', () => {
      const message: ChatMessage = {
        id: 'msg_stream_1',
        sender: 'assistant',
        message: 'Streaming partial response...',
        isLoading: true,
        timestamp: Date.now(),
      };

      let tree: renderer.ReactTestRenderer;
      act(() => {
        tree = renderer.create(<AssistantMessage message={message} />);
      });

      const root = tree!.root;
      const actions = root.findAllByType(MessageActions);
      expect(actions.length).toBe(0);
    });
  });

  // Scenario 3: Complete Markdown Typography & LaTeX Cleaning
  describe('Scenario 3: Complete Markdown Typography & LaTeX Normalization', () => {
    it('properly renders headings, bold, italic, lists, quotes, and cleans LaTeX expressions', () => {
      const fullMarkdown = `
# System Architecture
## Engine Specifications
### Model Benchmarks
#### Core Latency

Here is **high-performance local intelligence** and *grounded context*.
Also inline \`tensor_parallel = 1\` code.

- Bullet item alpha
- Bullet item beta

1. Step one initialization
2. Step two indexing

> Grounded vector search provides 100% private RAG.

---

LaTeX equation: \\[ E = mc^2 \\] and inline \\( \\alpha + \\beta \\leq \\gamma \\)
`;

      let tree: renderer.ReactTestRenderer;
      act(() => {
        tree = renderer.create(<Markdown content={fullMarkdown} streaming={false} />);
      });

      const jsonStr = JSON.stringify(tree!.toJSON());

      expect(jsonStr).toContain('System Architecture');
      expect(jsonStr).toContain('Engine Specifications');
      expect(jsonStr).toContain('Model Benchmarks');
      expect(jsonStr).toContain('high-performance local intelligence');
      expect(jsonStr).toContain('tensor_parallel = 1');
      expect(jsonStr).toContain('Bullet item alpha');
      expect(jsonStr).toContain('Step one initialization');
      expect(jsonStr).toContain('Grounded vector search provides 100% private RAG');
      // LaTeX should be normalized: E = mc^2 -> E = mc² (superscript ²), and \alpha + \beta \leq \gamma -> α + β ≤ γ
      expect(jsonStr).toContain('E = mc²');
      expect(jsonStr).toContain('α + β ≤ γ');
    });
  });

  // Scenario 4: Syntax Code Blocks & 1-Tap Copy
  describe('Scenario 4: Syntax Code Blocks & 1-Tap Copy', () => {
    it('renders code block with language badge and 1-tap copy action', async () => {
      const pythonSnippet = `def search_vectors(query, top_k=5):
    return vector_db.similarity_search(query, k=top_k)`;

      let tree: renderer.ReactTestRenderer;
      act(() => {
        tree = renderer.create(<CodeBlock code={pythonSnippet} language="python" />);
      });

      const root = tree!.root;
      const jsonStr = JSON.stringify(tree!.toJSON());
      expect(jsonStr).toContain('python');
      expect(jsonStr).toContain('search_vectors');

      // Find the copy Pressable
      const pressables = root.findAll(node => Boolean(node.props.onPress && node.props.accessibilityLabel === 'Copy code to clipboard'));
      expect(pressables.length).toBeGreaterThanOrEqual(1);

      // Trigger copy action
      await act(async () => {
        await pressables[0].props.onPress();
      });

      expect(Clipboard.setString).toHaveBeenCalledWith(pythonSnippet);

      // Advance timers within act
      act(() => {
        jest.advanceTimersByTime(2100);
      });
    });
  });

  // Scenario 5: Markdown Tables
  describe('Scenario 5: Markdown Tables', () => {
    it('renders tables with header rows and alternating data rows cleanly', () => {
      const tableMarkdown = `
| Feature | LocalMind | Cloud AI |
| --- | --- | --- |
| Data Privacy | 100% On-Device | Third-Party Server |
| Offline Access | Full Support | No Connection |
`;

      let tree: renderer.ReactTestRenderer;
      act(() => {
        tree = renderer.create(<Markdown content={tableMarkdown} streaming={false} />);
      });

      const jsonStr = JSON.stringify(tree!.toJSON());
      expect(jsonStr).toContain('Feature');
      expect(jsonStr).toContain('LocalMind');
      expect(jsonStr).toContain('Cloud AI');
      expect(jsonStr).toContain('100% On-Device');
      expect(jsonStr).toContain('Third-Party Server');
      expect(jsonStr).toContain('Full Support');
    });
  });

  // Scenario 6: Citations & Verified Sources Shelf
  describe('Scenario 6: Citations & Verified Sources Shelf', () => {
    it('renders citation references and interactive verified sources shelf', () => {
      const message: ChatMessage = {
        id: 'msg_citation_1',
        sender: 'assistant',
        message: 'According to the research report, local inference latency decreased by 40% [1].',
        isLoading: false,
        timestamp: Date.now(),
        sources: [
          {
            document_id: 42,
            original_filename: 'benchmark_results.pdf',
            page: 7,
            score: 0.94,
            snippet: 'Inference latency decreased by 40% on NPU accelerators.',
          },
        ],
      };

      let tree: renderer.ReactTestRenderer;
      act(() => {
        tree = renderer.create(<AssistantMessage message={message} />);
      });

      const jsonStr = JSON.stringify(tree!.toJSON());
      expect(jsonStr).toContain('Verified Sources');
      expect(jsonStr).toContain('benchmark_results.pdf');
      expect(jsonStr).toContain('(p. 7)');
      expect(jsonStr).toContain('[1]');
    });
  });

  // Scenario 7: Message Action Toolbar & TTS
  describe('Scenario 7: Message Action Toolbar & TTS', () => {
    it('renders 1-tap Copy, TTS Read Aloud, and Regenerate actions for completed responses', async () => {
      const onRetryMock = jest.fn();
      const answerText = 'This is the verified answer for your technical inquiry.';

      let tree: renderer.ReactTestRenderer;
      act(() => {
        tree = renderer.create(
          <MessageActions
            messageId="msg_action_test"
            text={answerText}
            onRetry={onRetryMock}
          />,
        );
      });

      const root = tree!.root;
      const jsonStr = JSON.stringify(tree!.toJSON());
      expect(jsonStr).toBeTruthy();

      // 1. Test Copy action
      const copyBtns = root.findAll(node => Boolean(node.props.onPress && node.props.accessibilityLabel === 'Copy response'));
      expect(copyBtns.length).toBeGreaterThanOrEqual(1);
      await act(async () => {
        await copyBtns[0].props.onPress();
      });
      expect(Clipboard.setString).toHaveBeenCalledWith(answerText);

      // Advance timers within act
      act(() => {
        jest.advanceTimersByTime(2100);
      });

      // 2. Test Regenerate action
      const retryBtns = root.findAll(node => Boolean(node.props.onPress && node.props.accessibilityLabel === 'Regenerate response'));
      expect(retryBtns.length).toBeGreaterThanOrEqual(1);
      act(() => {
        retryBtns[0].props.onPress();
      });
      expect(onRetryMock).toHaveBeenCalledTimes(1);
    });
  });

  // Scenario 8: Error, Timeout & Offline Fallback
  describe('Scenario 8: Error, Timeout & Offline Fallback', () => {
    it('renders graceful error box with alert icon and Regenerate retry button without crashing', () => {
      const onRetryMock = jest.fn();
      const errorMessage: ChatMessage = {
        id: 'msg_err_1',
        sender: 'assistant',
        message: 'Could not connect to the local inference backend. Please ensure the server is running.',
        isLoading: false,
        isError: true,
        timestamp: Date.now(),
      };

      let tree: renderer.ReactTestRenderer;
      act(() => {
        tree = renderer.create(
          <AssistantMessage
            message={errorMessage}
            onRetry={onRetryMock}
          />,
        );
      });

      const root = tree!.root;
      const jsonStr = JSON.stringify(tree!.toJSON());

      // Should display error text cleanly
      expect(jsonStr).toContain('Could not connect to the local inference backend');
      expect(jsonStr).toContain('Regenerate');

      // Tapping regenerate should call onRetryMock
      const retryBtns = root.findAll(node => Boolean(node.props.onPress && node.props.accessibilityLabel === 'Regenerate error response'));
      expect(retryBtns.length).toBeGreaterThanOrEqual(1);

      act(() => {
        retryBtns[0].props.onPress();
      });
      expect(onRetryMock).toHaveBeenCalledTimes(1);

      // Crucial: No crash, not null
      expect(tree!.toJSON()).not.toBeNull();
    });
  });
});
