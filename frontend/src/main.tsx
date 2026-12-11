import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './app/app.css';
import { App } from './app/App';
import { consoleLogger, setLogger } from './app/logger';
import { settings } from './app/settings';
import { configureApi } from './shared/api';

setLogger(consoleLogger(settings.dev));
configureApi({ baseUrl: settings.apiBase });

const root = document.getElementById('app');
if (!root) throw new Error('index.html has no #app element');
createRoot(root).render(<StrictMode><App /></StrictMode>);
