import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { initNativePlatform } from './services/platform/nativeInit';
import { initTheme } from './services/platform/themeService';

initTheme();
void initNativePlatform();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
