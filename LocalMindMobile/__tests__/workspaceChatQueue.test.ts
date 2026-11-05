import AsyncStorage from '@react-native-async-storage/async-storage';
import { ConversationRepository, ChatRepository } from '../src/services/localDb';

describe('Workspace Chat Multi-Question Queue & Persistence', () => {
  const USER_ID = 1;
  const WORKSPACE_ID = 'ws_unit_test_123';

  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('preserves multiple user questions in the same workspace conversation sequentially', async () => {
    // 1. First question creates conversation
    const convId = await ConversationRepository.insert({
      userId: USER_ID,
      title: 'First user question: Summary',
      lastMessage: 'First user question: Summary',
      timestamp: Date.now(),
      workspaceId: WORKSPACE_ID,
    });

    expect(convId).toBeGreaterThan(0);

    // Question 1 sent
    await ChatRepository.insertMessage({
      conversationId: convId,
      userId: USER_ID,
      message: 'What is Chapter 1 about?',
      isUser: true,
      timestamp: 1000,
      isLoading: false,
    });

    // Assistant 1 response
    await ChatRepository.insertMessage({
      conversationId: convId,
      userId: USER_ID,
      message: 'Chapter 1 covers system architecture and modules.',
      isUser: false,
      timestamp: 1050,
      isLoading: false,
    });

    // Question 2 sent while Question 1 was active or right after
    await ChatRepository.insertMessage({
      conversationId: convId,
      userId: USER_ID,
      message: 'Can you give 3 concrete examples from Chapter 1?',
      isUser: true,
      timestamp: 1100,
      isLoading: false,
    });

    // Assistant 2 response
    await ChatRepository.insertMessage({
      conversationId: convId,
      userId: USER_ID,
      message: 'Here are 3 examples: 1. SQLite caching, 2. SSE streaming, 3. Chunking.',
      isUser: false,
      timestamp: 1150,
      isLoading: false,
    });

    // Question 3 sent
    await ChatRepository.insertMessage({
      conversationId: convId,
      userId: USER_ID,
      message: 'What about Chapter 2?',
      isUser: true,
      timestamp: 1200,
      isLoading: false,
    });

    // 2. Verify all messages exist and are in exact chronological order
    const allMessages = await ChatRepository.getAllMessages(convId, USER_ID);
    expect(allMessages.length).toBe(5);

    // All three questions are preserved and displayable
    const userQuestions = allMessages.filter(m => m.isUser);
    expect(userQuestions.length).toBe(3);
    expect(userQuestions[0].message).toBe('What is Chapter 1 about?');
    expect(userQuestions[1].message).toBe('Can you give 3 concrete examples from Chapter 1?');
    expect(userQuestions[2].message).toBe('What about Chapter 2?');

    // Workspace conversation lookup returns the same conversation
    const wsConv = await ConversationRepository.getByWorkspace(WORKSPACE_ID, USER_ID);
    expect(wsConv).not.toBeNull();
    expect(wsConv?.id).toBe(convId);
  });

  it('handles simulated multi-question queue processing correctly', () => {
    interface QueueItem {
      id: string;
      text: string;
      assistantMsgId: string;
    }

    const messages: Array<{ id: string; message: string; isUser: boolean; isLoading: boolean }> = [];
    const queue: QueueItem[] = [];
    let isGenerating = false;

    const enqueueOrSend = (text: string, userMsgId: string, assistantMsgId: string) => {
      // Optimistic user display
      messages.push({ id: userMsgId, message: text, isUser: true, isLoading: false });
      messages.push({ id: assistantMsgId, message: '', isUser: false, isLoading: true });

      const item: QueueItem = { id: userMsgId, text, assistantMsgId };
      if (isGenerating) {
        queue.push(item);
      } else {
        isGenerating = true;
      }
    };

    // User sends Q1
    enqueueOrSend('Question 1: Overview', 'u1', 'a1');
    expect(messages.length).toBe(2);
    expect(queue.length).toBe(0);
    expect(isGenerating).toBe(true);

    // User sends Q2 while Q1 is generating
    enqueueOrSend('Question 2: Detail', 'u2', 'a2');
    expect(messages.length).toBe(4); // Q2 is shown immediately!
    expect(queue.length).toBe(1); // Enqueued for execution

    // User sends Q3 while Q1 is generating
    enqueueOrSend('Question 3: Summary', 'u3', 'a3');
    expect(messages.length).toBe(6); // Q3 is shown immediately!
    expect(queue.length).toBe(2); // Enqueued for execution

    // Q1 finishes
    messages[1].message = 'Answer 1';
    messages[1].isLoading = false;

    // Next item pops from queue
    const next1 = queue.shift()!;
    expect(next1.text).toBe('Question 2: Detail');
    messages[3].message = 'Answer 2';
    messages[3].isLoading = false;

    // Next item pops from queue
    const next2 = queue.shift()!;
    expect(next2.text).toBe('Question 3: Summary');
    messages[5].message = 'Answer 3';
    messages[5].isLoading = false;

    expect(queue.length).toBe(0);
    // All 3 user questions and all 3 assistant responses are present in sequence
    const userTexts = messages.filter(m => m.isUser).map(m => m.message);
    expect(userTexts).toEqual(['Question 1: Overview', 'Question 2: Detail', 'Question 3: Summary']);
  });
});
