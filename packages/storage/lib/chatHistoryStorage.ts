import { indexedDBStorage, type ChatHistoryDBItem, type URLHistoryDBItem } from './indexedDB';

export const chatHistoryStorage = {
  init: async (): Promise<void> => {
    indexedDBStorage.init();
  },

  getURLHistory: async (url?: string): Promise<URLHistoryDBItem | URLHistoryDBItem[] | null> => {
    const allHistory = await indexedDBStorage.getURLHistory();
    if (url) {
      return (allHistory.find(item => item.url === url) as URLHistoryDBItem) || null;
    } else {
      return allHistory;
    }
  },

  addURLVisit: async (params: Partial<URLHistoryDBItem>): Promise<void> => {
    const { url, summary, lastVisited = Date.now() } = params;

    if (!url) {
      throw new Error('URL is required');
    }

    const existingItem = (await chatHistoryStorage.getURLHistory(url)) as URLHistoryDBItem;

    if (existingItem) {
      await indexedDBStorage.updateURLLastVisited(url, lastVisited);
      if (summary && (!existingItem.summary || !existingItem.summary.trim() || summary !== existingItem.summary)) {
        await indexedDBStorage.updateURLSummary(url, summary);
      }
    } else {
      const newItem: URLHistoryDBItem = {
        url,
        summary: summary || '',
        sessionId: `session_${Date.now()}_${Math.random().toString(36).slice(2)}`,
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
