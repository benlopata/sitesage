import { createStorage } from './base';
import { StorageEnum } from './enums';

export const anthropicApiKeyStorage = createStorage<string>('anthropicApiKey', '', {
  storageEnum: StorageEnum.Local, // Use local storage for sensitive data
  liveUpdate: true,
});

export const jinaApiKeyStorage = createStorage<string>('jinaApiKey', '', {
  storageEnum: StorageEnum.Local, // Use local storage for sensitive data
  liveUpdate: true,
});
