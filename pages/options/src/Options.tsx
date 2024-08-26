import React, { useState, useEffect } from 'react';
import '@src/Options.css';
import { useStorageSuspense, withErrorBoundary, withSuspense } from '@extension/shared';
import { exampleThemeStorage } from '@extension/storage';
import { anthropicApiKeyStorage, jinaApiKeyStorage } from '@extension/storage/lib/apiKeyStorage';
import { Button } from '@extension/ui';

const Options = () => {
  const theme = useStorageSuspense(exampleThemeStorage);
  const isLight = theme === 'light';

  const [anthropicApiKey, setAnthropicApiKey] = useState('');
  const [jinaApiKey, setJinaApiKey] = useState('');
  const [anthropicSaveStatus, setAnthropicSaveStatus] = useState('');
  const [jinaSaveStatus, setJinaSaveStatus] = useState('');

  useEffect(() => {
    const loadApiKeys = async () => {
      const anthropicKey = await anthropicApiKeyStorage.get();
      const jinaKey = await jinaApiKeyStorage.get();
      setAnthropicApiKey(anthropicKey);
      setJinaApiKey(jinaKey);
    };
    loadApiKeys();
  }, []);

  const handleSaveAnthropicKey = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const newApiKey = formData.get('anthropicApiKey') as string;

    await anthropicApiKeyStorage.set(newApiKey);
    setAnthropicApiKey(newApiKey);
    setAnthropicSaveStatus('Anthropic API key saved successfully!');
    setTimeout(() => setAnthropicSaveStatus(''), 3000);
  };

  const handleSaveJinaKey = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const newApiKey = formData.get('jinaApiKey') as string;

    await jinaApiKeyStorage.set(newApiKey);
    setJinaApiKey(newApiKey);
    setJinaSaveStatus('Jina AI API key saved successfully!');
    setTimeout(() => setJinaSaveStatus(''), 3000);
  };

  const handleDeleteAnthropicKey = async () => {
    await anthropicApiKeyStorage.set('');
    setAnthropicApiKey('');
    setAnthropicSaveStatus('Anthropic API key deleted successfully!');
    setTimeout(() => setAnthropicSaveStatus(''), 3000);
  };

  const handleDeleteJinaKey = async () => {
    await jinaApiKeyStorage.set('');
    setJinaApiKey('');
    setJinaSaveStatus('Jina AI API key deleted successfully!');
    setTimeout(() => setJinaSaveStatus(''), 3000);
  };

  return (
    <div className={`App-container ${isLight ? 'text-gray-900 bg-slate-50' : 'text-gray-100 bg-gray-800'}`}>
      <h1 className="text-2xl font-bold mb-4">SiteSage Settings</h1>

      <div className="mb-8">
        <h2 className="text-xl font-semibold mb-2">Anthropic API Key</h2>
        <form onSubmit={handleSaveAnthropicKey} className="mb-2">
          <input
            type="password"
            id="anthropicApiKey"
            name="anthropicApiKey"
            value={anthropicApiKey}
            onChange={e => setAnthropicApiKey(e.target.value)}
            className="w-full p-2 border rounded mb-2 text-gray-900"
            placeholder="Enter Anthropic API Key"
          />
          <Button type="submit" theme={theme} className="mr-2">
            {anthropicApiKey && anthropicApiKey.length ? 'Update' : 'Save'} Anthropic API Key
          </Button>
          {anthropicApiKey && (
            <Button onClick={handleDeleteAnthropicKey} theme={theme}>
              Delete Anthropic API Key
            </Button>
          )}
        </form>
        {anthropicSaveStatus && <p className="text-green-500">{anthropicSaveStatus}</p>}
      </div>

      <div className="mb-8">
        <h2 className="text-xl font-semibold mb-2">Jina AI API Key</h2>
        <form onSubmit={handleSaveJinaKey} className="mb-2">
          <input
            type="password"
            id="jinaApiKey"
            name="jinaApiKey"
            value={jinaApiKey}
            onChange={e => setJinaApiKey(e.target.value)}
            className="w-full p-2 border rounded mb-2 text-gray-900"
            placeholder="Enter Jina AI API Key"
          />
          <Button type="submit" theme={theme} className="mr-2">
            {jinaApiKey && jinaApiKey.length ? 'Update' : 'Save'} Jina AI API Key
          </Button>
          {jinaApiKey && (
            <Button onClick={handleDeleteJinaKey} theme={theme}>
              Delete Jina AI API Key
            </Button>
          )}
        </form>
        {jinaSaveStatus && <p className="text-green-500">{jinaSaveStatus}</p>}
        <p className="text-sm mt-1">
          Don&apos;t have a Jina AI API key?{' '}
          <a
            href="https://jina.ai/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-blue-500 hover:underline">
            Get one here
          </a>
        </p>
      </div>

      <div className="mt-8">
        <Button className="mt-4" onClick={exampleThemeStorage.toggle} theme={theme}>
          Toggle theme
        </Button>
      </div>
    </div>
  );
};

export default withErrorBoundary(withSuspense(Options, <div> Loading ... </div>), <div> Error Occurred </div>);
