import { indexedDBStorage, type ChatHistoryDBItem, type URLHistoryDBItem } from './indexedDB';

export const chatHistoryStorage = {
  init: async (): Promise<void> => {
    indexedDBStorage.init();
  },

  getURLHistory: async (url?: string): Promise<URLHistoryDBItem[] | URLHistoryDBItem | null> => {
    if (url) {
      const allHistory = await indexedDBStorage.getURLHistory();
      return allHistory.find(item => item.url === url) || null;
    } else {
      return await indexedDBStorage.getURLHistory();
    }
  },

  addURLVisit: async (params: Partial<URLHistoryDBItem>): Promise<void> => {
    const { url, summary, lastVisited = Date.now() } = params;

    if (!url) {
      throw new Error('URL is required');
    }

    const existingItem = await chatHistoryStorage.getURLHistory(url);

    if (existingItem) {
      await indexedDBStorage.updateURLLastVisited(url, lastVisited);
    } else {
      if (!summary || !summary.trim()) {
        throw new Error('Summary is required for new URL entries');
      }
      const newItem: URLHistoryDBItem = {
        url,
        summary,
        lastVisited,
      };
      await indexedDBStorage.addURLVisit(newItem);
    }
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
