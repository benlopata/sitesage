import { createStorage } from './base';
import { StorageEnum } from './enums';
import type { IsChatHistoryEnabled } from './types';

const storage = createStorage<boolean>('isChatHistoryEnabled', false, {
  storageEnum: StorageEnum.Local,
  liveUpdate: true,
});

export const isChatHistoryEnabled: IsChatHistoryEnabled = {
  ...storage,
  toggle: async () => {
    await storage.set(prevVal => {
      return prevVal === true ? false : true;
    });
  },
};
