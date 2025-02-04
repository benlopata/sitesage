import type { ChatMessage } from '@extension/shared';

const DB_NAME = 'SiteSageDB';
const URL_STORE_NAME = 'urlHistory';
const CHAT_STORE_NAME = 'chatHistory';
const DB_VERSION = 2;

export interface URLHistoryDBItem {
  url: string;
  summary: string;
  lastVisited?: number;
  sessionId: string;
}

export interface ChatHistoryDBItem {
  id: string; // The webpage URL
  sessionId: string; // Langfuse trace session ID
  messages: ChatMessage[];
  queries: string[];
  lastUpdated: number;
}

let db: IDBDatabase | null = null;

const openDB = (): Promise<IDBDatabase> => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      db = request.result;
      resolve(db);
    };

    request.onupgradeneeded = event => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(URL_STORE_NAME)) {
        db.createObjectStore(URL_STORE_NAME, { keyPath: 'url' });
      }
      if (!db.objectStoreNames.contains(CHAT_STORE_NAME)) {
        db.createObjectStore(CHAT_STORE_NAME, { keyPath: 'id' });
      }
    };
  });
};

export const indexedDBStorage = {
  async init(): Promise<void> {
    if (!db) {
      db = await openDB();
      console.log('IndexedDB initialized successfully');
    }
  },

  async addURLVisit(item: URLHistoryDBItem): Promise<void> {
    if (!db) await this.init();
    return new Promise((resolve, reject) => {
      const transaction = db!.transaction(URL_STORE_NAME, 'readwrite');
      const store = transaction.objectStore(URL_STORE_NAME);
      const request = store.put(item);

      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve();
    });
  },

  async updateURLSummary(url: string, summary: string): Promise<void> {
    if (!db) await this.init();
    console.log('Updating summary for URL:', url);
    return new Promise((resolve, reject) => {
      const transaction = db!.transaction(URL_STORE_NAME, 'readwrite');
      const store = transaction.objectStore(URL_STORE_NAME);
      const getRequest = store.get(url);

      getRequest.onerror = () => reject(getRequest.error);
      getRequest.onsuccess = () => {
        const item = getRequest.result;
        if (item) {
          item.summary = summary;
          const putRequest = store.put(item);
          putRequest.onerror = () => reject(putRequest.error);
          putRequest.onsuccess = () => resolve();
        } else {
          reject(new Error('URL not found'));
        }
      };
    });
  },

  async updateURLLastVisited(url: string, lastVisited: number): Promise<void> {
    if (!db) await this.init();
    console.log('Updating last access time for current page.');
    return new Promise((resolve, reject) => {
      const transaction = db!.transaction(URL_STORE_NAME, 'readwrite');
      const store = transaction.objectStore(URL_STORE_NAME);
      const getRequest = store.get(url);

      getRequest.onerror = () => reject(getRequest.error);
      getRequest.onsuccess = () => {
        const item = getRequest.result;
        if (item) {
          item.lastVisited = lastVisited;
          const putRequest = store.put(item);
          putRequest.onerror = () => reject(putRequest.error);
          putRequest.onsuccess = () => resolve();
        } else {
          reject(new Error('URL not found'));
        }
      };
    });
  },

  async getURLHistory(): Promise<URLHistoryDBItem[]> {
    if (!db) await this.init();
    return new Promise<URLHistoryDBItem[]>((resolve, reject) => {
      const transaction = db!.transaction(URL_STORE_NAME, 'readonly');
      const store = transaction.objectStore(URL_STORE_NAME);
      const request = store.getAll();

      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
  },

  async getChatHistory(id: string): Promise<ChatHistoryDBItem | undefined> {
    if (!db) await this.init();
    return new Promise((resolve, reject) => {
      const transaction = db!.transaction(CHAT_STORE_NAME, 'readonly');
      const store = transaction.objectStore(CHAT_STORE_NAME);
      const request = store.get(id);

      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
  },

  async setChatHistory(chatHistory: ChatHistoryDBItem): Promise<void> {
    if (!db) await this.init();
    return new Promise((resolve, reject) => {
      const transaction = db!.transaction(CHAT_STORE_NAME, 'readwrite');
      const store = transaction.objectStore(CHAT_STORE_NAME);

      const addRequest = store.put(chatHistory);
      addRequest.onerror = () => reject(addRequest.error);
      addRequest.onsuccess = () => resolve();
    });
  },

  async clearAllData(): Promise<void> {
    if (!db) await this.init();
    console.log(`All data cleared for user.`);
    return new Promise((resolve, reject) => {
      const transaction = db!.transaction([URL_STORE_NAME, CHAT_STORE_NAME], 'readwrite');
      const urlStore = transaction.objectStore(URL_STORE_NAME);
      const chatStore = transaction.objectStore(CHAT_STORE_NAME);

      urlStore.clear();
      chatStore.clear();

      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
  },
};
