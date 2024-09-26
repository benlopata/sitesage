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
    await indexedDBStorage.addURLVisit(item);
  },

  getURLHistory: async (): Promise<URLHistoryDBItem[]> => {
    return await indexedDBStorage.getURLHistory();
  },

  setChatHistory: async (chatHistory: ChatHistoryDBItem): Promise<void> => {
    await indexedDBStorage.setChatHistory(chatHistory);
  },

  getChatHistory: async (id: string): Promise<ChatHistoryDBItem | undefined> => {
    return await indexedDBStorage.getChatHistory(id);
  },

  clearAllData: async (): Promise<void> => {
    await indexedDBStorage.clearAllData();
  },
};
