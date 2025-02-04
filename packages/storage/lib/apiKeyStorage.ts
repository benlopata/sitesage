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

export const langfuseSecretKeyStorage = createStorage<string>('langfuseSecretKey', '', {
  storageEnum: StorageEnum.Local,
  liveUpdate: true,
});

export const langfusePublicKeyStorage = createStorage<string>('langfusePublicKey', '', {
  storageEnum: StorageEnum.Local,
  liveUpdate: true,
});

export const langfuseHostUrlStorage = createStorage<string>('langfuseHostUrl', 'https://us.cloud.langfuse.com', {
  storageEnum: StorageEnum.Local,
  liveUpdate: true,
});
