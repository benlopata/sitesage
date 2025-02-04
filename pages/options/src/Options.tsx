import React, { useEffect, useState } from 'react';
import '@src/Options.css';
import { useStorageSuspense, withErrorBoundary, withSuspense } from '@extension/shared';
import {
  exampleThemeStorage,
  anthropicApiKeyStorage,
  jinaApiKeyStorage,
  langfuseSecretKeyStorage,
  langfusePublicKeyStorage,
  langfuseHostUrlStorage,
} from '@extension/storage';
import { Button } from '@extension/ui';

interface ApiKeyInputProps {
  storage: {
    get: () => Promise<string>;
    set: (value: string) => Promise<void>;
  };
  label: string;
  linkUrl?: string;
  theme: 'light' | 'dark';
  type?: string;
}
const ApiKeyInput: React.FC<ApiKeyInputProps> = ({ storage, label, linkUrl, theme, type }) => {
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
            type={type || 'password'}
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
  const [clearStatus, setClearStatus] = useState('');
  const [useOllama, setUseOllama] = useState(false);
  const [ollamaModel, setOllamaModel] = useState('mistral');

  useEffect(() => {
    chrome.storage.local.get(['useOllama', 'ollamaModel'], result => {
      setUseOllama(result.useOllama || false);
      setOllamaModel(result.ollamaModel || 'mistral');
    });
  }, []);

  const handleOllamaToggle = async () => {
    const newValue = !useOllama;
    await chrome.storage.local.set({ useOllama: newValue });
    setUseOllama(newValue);
  };

  const handleModelChange = async (event: React.ChangeEvent<HTMLSelectElement>) => {
    const newValue = event.target.value;
    await chrome.storage.local.set({ ollamaModel: newValue });
    setOllamaModel(newValue);
  };

  const handleClearData = async () => {
    try {
      const response = await new Promise<{ success: boolean; error?: string }>(resolve => {
        chrome.runtime.sendMessage({ action: 'clearAllData' }, resolve);
      });

      if (response.success) {
        setClearStatus('All data cleared successfully!');
      } else {
        setClearStatus(`Error clearing data: ${response.error}`);
      }
    } catch (error) {
      setClearStatus(`Error clearing data: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }

    setTimeout(() => setClearStatus(''), 3000);
  };

  return (
    <div className="min-h-screen flex flex-col">
      <div
        className={`flex-1 p-6 overflow-y-auto ${isLight ? 'text-gray-900 bg-slate-50' : 'text-gray-100 bg-gray-800'}`}>
        <div className="max-w-3xl mx-auto space-y-6">
          <h1 className="text-3xl font-bold">SiteSage Settings</h1>

          <div className="space-y-8">
            <ApiKeyInput storage={anthropicApiKeyStorage} label="Anthropic" theme={theme} />
            <ApiKeyInput storage={jinaApiKeyStorage} label="Jina AI" linkUrl="https://jina.ai/" theme={theme} />

            <section>
              <div className="space-y-4">
                <ApiKeyInput storage={langfuseSecretKeyStorage} label="Langfuse Secret" theme={theme} />
                <ApiKeyInput storage={langfusePublicKeyStorage} label="Langfuse Public" theme={theme} />
                <ApiKeyInput storage={langfuseHostUrlStorage} label="Langfuse Host URL" theme={theme} type="text" />
                <p className="text-sm text-gray-500">
                  Don't have Langfuse keys?{' '}
                  <a
                    href="https://cloud.langfuse.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-blue-500 hover:underline">
                    Get them here
                  </a>
                </p>
              </div>
            </section>

            <section>
              <h2 className="text-2xl font-medium mb-4">Local LLM Settings</h2>
              <div className="space-y-4">
                <div className="flex items-center">
                  <label className="flex items-center cursor-pointer">
                    <div className="relative">
                      <input type="checkbox" className="sr-only" checked={useOllama} onChange={handleOllamaToggle} />
                      <div className={`block w-14 h-8 rounded-full ${useOllama ? 'bg-blue-500' : 'bg-gray-400'}`}></div>
                      <div
                        className={`dot absolute left-1 top-1 bg-white w-6 h-6 rounded-full transition transform ${useOllama ? 'translate-x-6' : ''}`}></div>
                    </div>
                    <div className="ml-3 text-lg">Use Local LLM (Ollama)</div>
                  </label>
                </div>

                {useOllama && (
                  <div>
                    <label className="block text-sm font-medium mb-2">Select Model</label>
                    <select
                      value={ollamaModel}
                      onChange={handleModelChange}
                      className="w-full p-2 border rounded text-gray-900 bg-white">
                      <option value="deepseek-r1">DeepSeek R1</option>
                      <option value="llama2">Llama 2</option>
                    </select>
                    <p className="text-sm text-gray-500 mt-2">
                      Make sure you have Ollama installed and the selected model pulled. Run `ollama pull {ollamaModel}`
                      to download.
                    </p>
                  </div>
                )}
              </div>
            </section>

            <section>
              <h2 className="text-2xl font-medium mb-2">Data Management</h2>
              <div className="space-y-4">
                <p className="text-sm text-gray-500">
                  SiteSage saves your chat history for each page you visit to provide a better user experience.
                </p>

                <div>
                  <h3 className="text-xl font-medium mb-2">Clear Data</h3>
                  <Button onClick={handleClearData} theme={theme}>
                    Clear All Stored Data
                  </Button>
                  {clearStatus && (
                    <p className={`mt-2 ${isLight ? 'text-green-600' : 'text-green-400'}`}>{clearStatus}</p>
                  )}
                  <p className="text-sm text-gray-500 mt-2">
                    This will clear all stored chat histories and URL visit data. This action cannot be undone.
                  </p>
                </div>
              </div>
            </section>

            <div>
              <Button className="mt-4" onClick={exampleThemeStorage.toggle} theme={theme}>
                Toggle theme
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default withErrorBoundary(withSuspense(Options, <div> Loading ... </div>), <div> Error Occurred </div>);
