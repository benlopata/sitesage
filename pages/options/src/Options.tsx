import React, { useEffect, useState } from 'react';
import '@src/Options.css';
import { useStorageSuspense, withErrorBoundary, withSuspense } from '@extension/shared';
import {
  exampleThemeStorage,
  anthropicApiKeyStorage,
  jinaApiKeyStorage,
  isChatHistoryEnabled,
} from '@extension/storage';
import { Button, ToggleSwitch } from '@extension/ui';

interface ApiKeyInputProps {
  storage: {
    get: () => Promise<string>;
    set: (value: string) => Promise<void>;
  };
  label: string;
  linkUrl?: string;
  theme: 'light' | 'dark';
}
const ApiKeyInput: React.FC<ApiKeyInputProps> = ({ storage, label, linkUrl, theme }) => {
  const [apiKey, setApiKey] = useState('');
  const [status, setStatus] = useState('');

  useEffect(() => {
    storage.get().then(setApiKey);
  }, [storage]);

  const handleSave = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const newApiKey = formData.get('apiKey') as string;
    await storage.set(newApiKey);
    setApiKey(newApiKey);
    setStatus(`${label} API key saved successfully!`);
    setTimeout(() => setStatus(''), 3000);
  };

  const handleDelete = async () => {
    await storage.set('');
    setApiKey('');
    setStatus(`${label} API key deleted successfully!`);
    setTimeout(() => setStatus(''), 3000);
  };

  return (
    <div className="mb-8">
      <h2 className="text-2xl font-medium mb-2">{label} API Key</h2>
      {apiKey ? (
        <div>
          <h3 className="text-lg mb-3">API Key is set</h3>
          <Button onClick={handleDelete} theme={theme}>
            Delete {label} API Key
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSave}>
          <input
            type="password"
            name="apiKey"
            className="w-full p-2 border rounded mb-2 text-gray-900"
            placeholder={`Enter ${label} API Key`}
          />
          <Button type="submit" theme={theme}>
            Save {label} API Key
          </Button>
        </form>
      )}
      {status && <p className="text-green-500">{status}</p>}
      {linkUrl && (
        <p className="text-xs mt-2">
          {`Don't have a ${label} API key? `}
          <a href={linkUrl} target="_blank" rel="noopener noreferrer" className="text-blue-500 hover:underline">
            Get one here
          </a>
        </p>
      )}
    </div>
  );
};

const Options = () => {
  const theme = useStorageSuspense(exampleThemeStorage);
  const isLight = theme === 'light';
  const chatHistoryEnabled = useStorageSuspense(isChatHistoryEnabled);

  return (
    <div className={`App-container ${isLight ? 'text-gray-900 bg-slate-50' : 'text-gray-100 bg-gray-800'}`}>
      <h1 className="text-3xl font-bold mb-6">SiteSage Settings</h1>

      <ApiKeyInput storage={anthropicApiKeyStorage} label="Anthropic" theme={theme} />
      <ApiKeyInput storage={jinaApiKeyStorage} label="Jina AI" linkUrl="https://jina.ai/" theme={theme} />

      <section>
        <h2>Feature Settings</h2>
        <ToggleSwitch
          label="Enable Chat History"
          checked={chatHistoryEnabled}
          onChange={() => isChatHistoryEnabled.toggle()}
        />
        <p className="text-sm text-gray-500">When enabled, your chat history will be saved for each page you visit.</p>
      </section>
      <div className="mt-8">
        <Button className="mt-4" onClick={exampleThemeStorage.toggle} theme={theme}>
          Toggle theme
        </Button>
      </div>
    </div>
  );
};

export default withErrorBoundary(withSuspense(Options, <div> Loading ... </div>), <div> Error Occurred </div>);
