import { createStorage } from './base';
import { exampleThemeStorage } from './exampleThemeStorage';
import { jinaApiKeyStorage, anthropicApiKeyStorage } from './apiKeyStorage';
import { chatHistoryStorage } from './chatHistoryStorage';
import type { ChatHistoryDBItem, URLHistoryDBItem } from './indexedDB';
import { SessionAccessLevelEnum, StorageEnum } from './enums';
import type { BaseStorage } from './types';

export {
  exampleThemeStorage,
  jinaApiKeyStorage,
  anthropicApiKeyStorage,
  chatHistoryStorage,
  type ChatHistoryDBItem,
  type URLHistoryDBItem,
  createStorage,
  StorageEnum,
  SessionAccessLevelEnum,
};
export type { BaseStorage };

export * from './indexedDB';
export * from './chatHistoryStorage';
export * from './apiKeyStorage';
export * from './base';
export * from './enums';
