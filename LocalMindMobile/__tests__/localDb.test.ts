import {
  ConversationRepository,
  ChatRepository,
  FileRepository,
  UserRepository,
} from '../src/services/localDb';
import AsyncStorage from '@react-native-async-storage/async-storage';

describe('Local Database Persistence (Room Schema Parity)', () => {
  const USER_ID = 1;

  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  describe('Chat & Conversation Repository', () => {
    it('creates, retrieves, updates and deletes conversations and chat messages', async () => {
      const convId = await ConversationRepository.insert({
        userId: USER_ID,
        title: 'Project MCA Discussion',
        lastMessage: 'Let us start the conversion',
        timestamp: Date.now(),
        workspaceId: null,
      });

      expect(convId).toBeGreaterThan(0);

      const conversations = await ConversationRepository.getAll(USER_ID);
      expect(conversations.length).toBe(1);
      expect(conversations[0].title).toBe('Project MCA Discussion');

      // Insert messages into conversation
      const msg1Id = await ChatRepository.insertMessage({
        conversationId: convId,
        userId: USER_ID,
        message: 'Hello Assistant',
        isUser: true,
        timestamp: Date.now(),
        isLoading: false,
      });

      const msg2Id = await ChatRepository.insertMessage({
        conversationId: convId,
        userId: USER_ID,
        message: 'Hello! I am LocalMind AI.',
        isUser: false,
        timestamp: Date.now() + 10,
        isLoading: false,
      });

      expect(msg1Id).toBeDefined();
      expect(msg2Id).toBeDefined();

      const messages = await ChatRepository.getAllMessages(convId, USER_ID);
      expect(messages.length).toBe(2);
      expect(messages[0].message).toBe('Hello Assistant');
      expect(messages[1].message).toBe('Hello! I am LocalMind AI.');

      // Delete conversation and messages
      await ChatRepository.deleteByConversation(convId, USER_ID);
      const remainingMessages = await ChatRepository.getAllMessages(convId, USER_ID);
      expect(remainingMessages.length).toBe(0);

      await ConversationRepository.delete(convId, USER_ID);
      const remainingConvs = await ConversationRepository.getAll(USER_ID);
      expect(remainingConvs.length).toBe(0);
    });
  });

  describe('File Repository', () => {
    it('manages document metadata lifecycle', async () => {
      const fileId = await FileRepository.insert({
        userId: USER_ID,
        fileName: 'Project_Specification.pdf',
        filePath: '/data/user/0/com.localmind/files/uploads/spec.pdf',
        size: 1024 * 500,
        uploadTimestamp: Date.now(),
        status: 'UPLOADING',
        progress: 0,
        backendId: null,
      });

      const file = await FileRepository.getById(fileId);
      expect(file).toBeDefined();
      expect(file?.fileName).toBe('Project_Specification.pdf');

      await FileRepository.update({
        ...file!,
        status: 'ANALYZED',
        progress: 100,
        backendId: 'doc_12345',
      });

      const updated = await FileRepository.getById(fileId);
      expect(updated?.status).toBe('ANALYZED');
      expect(updated?.backendId).toBe('doc_12345');
    });
  });

  describe('User Repository', () => {
    it('caches and loads user profile', async () => {
      await UserRepository.saveUser({
        id: USER_ID,
        name: 'MCA Student',
        email: 'student@university.edu',
        avatarPath: null,
      });

      const user = await UserRepository.getUser();
      expect(user).toBeDefined();
      expect(user?.name).toBe('MCA Student');
      expect(user?.email).toBe('student@university.edu');
    });
  });
});
