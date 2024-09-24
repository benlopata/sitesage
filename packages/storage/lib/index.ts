import { createStorage } from './base';
import { exampleThemeStorage } from './exampleThemeStorage';
import { jinaApiKeyStorage, anthropicApiKeyStorage } from './apiKeyStorage';
import { isChatHistoryEnabled } from './chatHistoryEnabled';
import { chatHistoryStorage } from './chatHistoryStorage';
import { SessionAccessLevelEnum, StorageEnum } from './enums';
import type { BaseStorage } from './types';

export {
  exampleThemeStorage,
  jinaApiKeyStorage,
  anthropicApiKeyStorage,
  isChatHistoryEnabled,
  chatHistoryStorage,
  createStorage,
  StorageEnum,
  SessionAccessLevelEnum,
};
export type { BaseStorage };
