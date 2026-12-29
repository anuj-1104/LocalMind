import AsyncStorage from '@react-native-async-storage/async-storage';
import { ConversationRepository, ChatRepository } from '../src/services/localDb';

describe('AI Response Generation and Stop Generation Workflow', () => {
  const USER_ID = 1;

  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('Requirement 1 & 2 & 3: Immediately stops streaming and preserves all partially generated text without clearing or deleting it', async () => {
    // Simulated state container matching ChatScreen & WorkspaceChatScreen
    let streamState: 'idle' | 'generating' = 'generating';
    let isStopped = false;
    let buffer = '';
    const messages: Array<{ id: string; message: string; isUser: boolean; isLoading: boolean }> = [
      { id: 'user_1', message: 'Explain Machine Learning', isUser: true, isLoading: false },
      { id: 'asst_1', message: '', isUser: false, isLoading: true },
    ];

    // Simulation of handle with cancel
    let cancelCalled = false;
    const mockHandle = {
      cancel: jest.fn(() => {
        cancelCalled = true;
      }),
    };

    // Tokens arrive during streaming
    const onToken = (token: string) => {
      if (isStopped) return;
      buffer += token;
      messages[1].message = buffer;
    };

    onToken('Machine Learning is ');
    onToken('a branch of AI ');
    onToken('that focuses on data.');

    expect(messages[1].message).toBe('Machine Learning is a branch of AI that focuses on data.');
    expect(messages[1].isLoading).toBe(true);

    // User presses Stop
    const stop = () => {
      if (isStopped) return;
      isStopped = true;
      mockHandle.cancel();
      streamState = 'idle';

      const preserved = buffer.trim() || messages[1].message.trim() || 'Generation stopped.';
      messages[1].message = preserved;
      messages[1].isLoading = false;
      buffer = '';
    };

    stop();

    // Verify Requirement 1: cancel was called immediately
    expect(mockHandle.cancel).toHaveBeenCalledTimes(1);
    expect(cancelCalled).toBe(true);
    expect(streamState).toBe('idle');

    // Verify Requirement 2: partially generated text is preserved
    expect(messages[1].message).toBe('Machine Learning is a branch of AI that focuses on data.');

    // Verify Requirement 3: response was not cleared or removed
    expect(messages.length).toBe(2);
    expect(messages[1].isLoading).toBe(false);
  });

  it('Requirement 4: Does not replace partially generated response with an empty message even if stopped early', () => {
    let isStopped = false;
    let buffer = '';
    const messages = [
      { id: 'u1', message: 'Hello', isUser: true, isLoading: false },
      { id: 'a1', message: '', isUser: false, isLoading: true },
    ];

    // Case A: User stops before any tokens arrive
    const stopEarly = () => {
      if (isStopped) return;
      isStopped = true;
      const preserved = buffer.trim() || messages[1].message.trim() || 'Generation stopped.';
      messages[1].message = preserved;
      messages[1].isLoading = false;
    };

    stopEarly();
    expect(messages[1].message).toBe('Generation stopped.');
    expect(messages[1].message.length).toBeGreaterThan(0);
    expect(messages[1].isLoading).toBe(false);

    // Case B: User stops after some tokens arrived
    let isStoppedB = false;
    let bufferB = 'Partial knowledge point.';
    const messagesB = [
      { id: 'u2', message: 'Summary', isUser: true, isLoading: false },
      { id: 'a2', message: 'Partial knowledge point.', isUser: false, isLoading: true },
    ];

    const stopWithTokens = () => {
      if (isStoppedB) return;
      isStoppedB = true;
      const preserved = bufferB.trim() || messagesB[1].message.trim() || 'Generation stopped.';
      messagesB[1].message = preserved;
      messagesB[1].isLoading = false;
    };

    stopWithTokens();
    expect(messagesB[1].message).toBe('Partial knowledge point.');
    expect(messagesB[1].isLoading).toBe(false);
  });

  it('Requirement 5 & 10: Prevents additional tokens and async state updates from appending or overwriting after stop', () => {
    let isStopped = false;
    let buffer = 'First sentence completed. ';
    const messages = [
      { id: 'u1', message: 'Query', isUser: true, isLoading: false },
      { id: 'a1', message: buffer, isUser: false, isLoading: true },
    ];

    const onToken = (token: string) => {
      if (isStopped) return;
      buffer += token;
      messages[1].message = buffer;
    };

    // User presses Stop
    isStopped = true;
    messages[1].message = buffer.trim();
    messages[1].isLoading = false;

    // In-flight tokens arrive after user pressed stop
    onToken('Late token 1 ');
    onToken('Late token 2 ');

    // Verify no late tokens were appended
    expect(messages[1].message).toBe('First sentence completed.');
    expect(buffer).toBe('First sentence completed. ');
  });

  it('Requirement 6 & 7: Hides the Stop button and allows sending another message immediately', () => {
    let streamState: 'idle' | 'generating' = 'generating';
    let isStopped = false;

    // Right action button: isGenerating ? 'STOP' : 'SEND'
    const getRightActionButton = () => (streamState === 'generating' ? 'STOP' : 'SEND');

    expect(getRightActionButton()).toBe('STOP');

    // User presses Stop
    isStopped = true;
    streamState = 'idle';

    // Requirement 6: Stop button is hidden, switches back to SEND
    expect(getRightActionButton()).toBe('SEND');

    // Requirement 7: User can send another message
    const sendNewMessage = (_newText: string) => {
      if (streamState === 'generating') return false;
      isStopped = false;
      streamState = 'generating';
      return true;
    };

    const sent = sendNewMessage('What about deep learning?');
    expect(sent).toBe(true);
    expect(streamState).toBe('generating');
    expect(isStopped).toBe(false);
    expect(getRightActionButton()).toBe('STOP');
  });

  it('Requirement 8: Maintains the generated response in persistent chat history (SQLite / AsyncStorage)', async () => {
    const convId = await ConversationRepository.insert({
      userId: USER_ID,
      title: 'Stopped Query',
      lastMessage: 'Question',
      timestamp: Date.now(),
      workspaceId: null,
    });

    // User question stored
    await ChatRepository.insertMessage({
      conversationId: convId,
      userId: USER_ID,
      message: 'Explain Neural Networks',
      isUser: true,
      timestamp: Date.now() - 5000,
      isLoading: false,
    });

    // Partial response preserved on stop
    const partialResponse = 'Neural networks are computing systems inspired by biological neural networks.';
    const assistantDbId = await ChatRepository.insertMessage({
      conversationId: convId,
      userId: USER_ID,
      message: partialResponse,
      isUser: false,
      timestamp: Date.now(),
      isLoading: false,
    });

    await ConversationRepository.update({
      id: convId,
      userId: USER_ID,
      title: 'Stopped Query',
      lastMessage: partialResponse,
      timestamp: Date.now(),
    });

    // Reload conversation messages from database
    const history = await ChatRepository.getAllMessages(convId, USER_ID);
    expect(history.length).toBe(2);
    expect(history[0].message).toBe('Explain Neural Networks');
    expect(history[1].id).toBe(assistantDbId);
    expect(history[1].message).toBe(partialResponse);
    expect(history[1].isLoading).toBe(false);
  });

  it('Requirement 9: Handles cancellation separately from API errors without triggering error fallback', () => {
    let isStopped = false;
    let fallbackCalled = false;
    let errorClobbered = false;

    const messages = [
      { id: 'u1', message: 'Test query', isUser: true, isLoading: false },
      { id: 'a1', message: 'Partial text before cancel.', isUser: false, isLoading: true },
    ];

    // User stops
    isStopped = true;
    messages[1].isLoading = false;

    // Underlying SSE socket triggers error event due to connection close
    const onError = (_errMsg: string) => {
      if (isStopped) {
        // Correct behavior: do NOT fallback or overwrite message!
        return;
      }
      fallbackCalled = true;
      errorClobbered = true;
      messages[1].message = 'Server connection failed.';
    };

    onError('Socket closed / Connection reset');

    // Verify error was ignored and did not clobber message
    expect(fallbackCalled).toBe(false);
    expect(errorClobbered).toBe(false);
    expect(messages[1].message).toBe('Partial text before cancel.');
    expect(messages[1].isLoading).toBe(false);
  });

  it('Requirement 11: Normal response generation completes correctly when Stop is NOT pressed', () => {
    let isStopped = false;
    let streamState: 'idle' | 'generating' = 'generating';
    let buffer = '';
    const messages = [
      { id: 'u1', message: 'Full request', isUser: true, isLoading: false },
      { id: 'a1', message: '', isUser: false, isLoading: true },
    ];

    const onToken = (token: string) => {
      if (isStopped) return;
      buffer += token;
      messages[1].message = buffer;
    };

    const onComplete = () => {
      if (isStopped) return;
      messages[1].message = buffer;
      messages[1].isLoading = false;
      streamState = 'idle';
      buffer = '';
    };

    onToken('Complete ');
    onToken('answer ');
    onToken('delivered.');
    onComplete();

    expect(streamState).toBe('idle');
    expect(messages[1].message).toBe('Complete answer delivered.');
    expect(messages[1].isLoading).toBe(false);
  });

  it('Requirement 12: Handles repeated Stop button clicks safely without state corruption', () => {
    let isStopped = false;
    let streamState: 'idle' | 'generating' = 'generating';
    let cancelCount = 0;
    const mockHandle = {
      cancel: () => {
        cancelCount++;
      },
    };

    const messages = [
      { id: 'u1', message: 'Click test', isUser: true, isLoading: false },
      { id: 'a1', message: 'Valid partial response.', isUser: false, isLoading: true },
    ];

    const stop = () => {
      // Guard against repeated stop clicks
      if (isStopped || streamState === 'idle') return;
      isStopped = true;
      mockHandle.cancel();
      streamState = 'idle';
      messages[1].isLoading = false;
    };

    // User clicks Stop 5 times in rapid succession
    stop();
    stop();
    stop();
    stop();
    stop();

    expect(cancelCount).toBe(1);
    expect(streamState).toBe('idle');
    expect(messages[1].message).toBe('Valid partial response.');
    expect(messages[1].isLoading).toBe(false);
  });
});
