import React, { useState, useEffect } from 'react';
import '@src/Options.css';
import { useStorageSuspense, withErrorBoundary, withSuspense } from '@extension/shared';
import { exampleThemeStorage } from '@extension/storage';
import { Button } from '@extension/ui';

const Options = () => {
  const theme = useStorageSuspense(exampleThemeStorage);
  const isLight = theme === 'light';
  const logo = isLight ? 'options/logo_horizontal.svg' : 'options/logo_horizontal_dark.svg';

  const [hasApiKey, setHasApiKey] = useState(false);
  const [saveStatus, setSaveStatus] = useState('');

  useEffect(() => {
    chrome.storage.sync.get(['anthropicApiKey'], result => {
      setHasApiKey(!!result.anthropicApiKey);
    });
  }, []);

  const handleSave = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const apiKey = formData.get('apiKey') as string;

    if (apiKey) {
      chrome.storage.sync.set({ anthropicApiKey: apiKey }, () => {
        setSaveStatus('API key saved successfully!');
        setHasApiKey(true);
        setTimeout(() => setSaveStatus(''), 3000);
      });
    }
    // Clear the form after saving
    event.currentTarget.reset();
  };

  const handleDelete = () => {
    chrome.storage.sync.remove('anthropicApiKey', () => {
      setSaveStatus('API key deleted successfully!');
      setHasApiKey(false);
      setTimeout(() => setSaveStatus(''), 3000);
    });
  };

  return (
    <div className={`App-container ${isLight ? 'text-gray-900 bg-slate-50' : 'text-gray-100 bg-gray-800'}`}>
      <h1 className="text-2xl font-bold mb-4">WebRAG Settings</h1>

      {!hasApiKey ? (
        <form onSubmit={handleSave} className="mb-4">
          <label htmlFor="apiKey" className="block mb-2">
            Anthropic API Key:
          </label>
          <input type="password" id="apiKey" name="apiKey" className="w-full p-2 border rounded mb-2" required />
          <Button type="submit" theme={theme} className="mb-2">
            Save API Key
          </Button>
        </form>
      ) : (
        <div className="mb-4">
          <p className="mb-2">API key is set.</p>
          <Button onClick={handleDelete} theme={theme}>
            Delete API Key
          </Button>
        </div>
      )}

      {saveStatus && <p className="text-green-500 mb-4">{saveStatus}</p>}

      <div className="mt-8">
        <Button className="mt-4" onClick={exampleThemeStorage.toggle} theme={theme}>
          Toggle theme
        </Button>
      </div>
    </div>
  );
};

export default withErrorBoundary(withSuspense(Options, <div> Loading ... </div>), <div> Error Occurred </div>);
