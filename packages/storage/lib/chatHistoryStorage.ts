import { indexedDBStorage, type ChatHistoryDBItem, type URLHistoryDBItem } from './indexedDB';

export const chatHistoryStorage = {
  init: async (): Promise<void> => {
    indexedDBStorage.init();
  },
  addURLVisit: async (url: string, vectorizedSummary: number[] = []): Promise<void> => {
    const item: URLHistoryDBItem = {
      url,
      vectorizedSummary,
      lastVisited: Date.now(),
    };
    console.log(`in storage handler, logging ${JSON.stringify(item)}`);
    await indexedDBStorage.addURLVisit(item);
  },

  getURLHistory: async (): Promise<URLHistoryDBItem[]> => {
    return await indexedDBStorage.getURLHistory();
  },

  setRecentChatHistory: async (chatHistory: ChatHistoryDBItem): Promise<void> => {
    console.log(`in storage handler, setting ${JSON.stringify(chatHistory)}`);
    await indexedDBStorage.setRecentChatHistory(chatHistory);
  },

  getRecentChatHistory: async (): Promise<ChatHistoryDBItem | undefined> => {
    return await indexedDBStorage.getRecentChatHistory();
  },

  clearAllData: async (): Promise<void> => {
    await indexedDBStorage.clearAllData();
  },
};
