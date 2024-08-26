import { createStorage } from './base';
import { StorageEnum } from './enums';

export const anthropicApiKeyStorage = createStorage<string>('anthropicApiKey', '', {
  storageEnum: StorageEnum.Local,
  liveUpdate: true,
});

export const jinaApiKeyStorage = createStorage<string>('jinaApiKey', '', {
  storageEnum: StorageEnum.Local,
  liveUpdate: true,
});
