import { ChatRepository, ConversationRepository } from '../src/services/localDb';

describe('Message Deletion Unit & Regression Tests', () => {
  const TEST_USER_ID = 999;
  let testConvId: number;

  beforeEach(async () => {
    testConvId = await ConversationRepository.insert({
      userId: TEST_USER_ID,
      title: 'Deletion Test Conversation',
      lastMessage: '',
      timestamp: Date.now(),
      workspaceId: null,
    });
  });

  afterEach(async () => {
    if (testConvId) {
      await ChatRepository.deleteByConversation(testConvId, TEST_USER_ID);
      await ConversationRepository.delete(testConvId, TEST_USER_ID);
    }
  });

  it('deletes message by numeric primary key', async () => {
    const id = await ChatRepository.insertMessage({
      conversationId: testConvId,
      userId: TEST_USER_ID,
      message: 'Hello to be deleted by ID',
      isUser: true,
      timestamp: Date.now(),
      isLoading: false,
    });

    let msgs = await ChatRepository.getAllMessages(testConvId, TEST_USER_ID);
    expect(msgs.some(m => m.id === id)).toBe(true);

    const deleted = await ChatRepository.deleteMessageRobust({
      conversationId: testConvId,
      id,
      userId: TEST_USER_ID,
    });
    expect(deleted).toBe(true);

    msgs = await ChatRepository.getAllMessages(testConvId, TEST_USER_ID);
    expect(msgs.some(m => m.id === id)).toBe(false);
  });

  it('deletes message by exact text match when client ID is non-numeric', async () => {
    const msgText = 'Unique air-gapped test query for text-match deletion';
    await ChatRepository.insertMessage({
      conversationId: testConvId,
      userId: TEST_USER_ID,
      message: msgText,
      isUser: true,
      timestamp: Date.now(),
      isLoading: false,
    });

    const deleted = await ChatRepository.deleteMessageRobust({
      conversationId: testConvId,
      id: 'm_1727418291000_1', // Temporary client string ID
      text: msgText,
      isUser: true,
      userId: TEST_USER_ID,
    });
    expect(deleted).toBe(true);

    const msgs = await ChatRepository.getAllMessages(testConvId, TEST_USER_ID);
    expect(msgs.some(m => m.message === msgText)).toBe(false);
  });

  it('handles timestamp drift between stream start and database persistence', async () => {
    const clientTimestamp = Date.now();
    const serverPersistTimestamp = clientTimestamp + 25000; // 25s stream generation drift

    await ChatRepository.insertMessage({
      conversationId: testConvId,
      userId: TEST_USER_ID,
      message: 'Assistant streamed response with 25s latency',
      isUser: false,
      timestamp: serverPersistTimestamp,
      isLoading: false,
    });

    // Delete using the original client timestamp
    const deleted = await ChatRepository.deleteMessageRobust({
      conversationId: testConvId,
      id: 'm_client_temp_id_99',
      text: 'Assistant streamed response with 25s latency',
      isUser: false,
      timestamp: clientTimestamp,
      userId: TEST_USER_ID,
    });
    expect(deleted).toBe(true);

    const msgs = await ChatRepository.getAllMessages(testConvId, TEST_USER_ID);
    expect(msgs.length).toBe(0);
  });

  it('synchronizes conversation preview when the newest message is deleted', async () => {
    // 1. First message
    await ChatRepository.insertMessage({
      conversationId: testConvId,
      userId: TEST_USER_ID,
      message: 'First permanent message',
      isUser: true,
      timestamp: Date.now() - 5000,
      isLoading: false,
    });

    // 2. Second message (newest)
    const secondId = await ChatRepository.insertMessage({
      conversationId: testConvId,
      userId: TEST_USER_ID,
      message: 'Second message to be deleted',
      isUser: false,
      timestamp: Date.now(),
      isLoading: false,
    });

    // Update conversation with newest preview
    const conv = await ConversationRepository.getById(testConvId, TEST_USER_ID);
    if (conv) {
      await ConversationRepository.update({
        ...conv,
        lastMessage: 'Second message to be deleted',
        timestamp: Date.now(),
      });
    }

    // Delete the newest message
    await ChatRepository.deleteMessageRobust({
      conversationId: testConvId,
      id: secondId,
      userId: TEST_USER_ID,
    });

    // Verify conversation lastMessage rolled back to the first message
    const updatedConv = await ConversationRepository.getById(testConvId, TEST_USER_ID);
    expect(updatedConv?.lastMessage).toBe('First permanent message');
  });
});
