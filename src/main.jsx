import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.jsx';
import { configurationError } from './lib/supabase';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {configurationError ? (
      <main role="alert" className="p-8">CROW configuration error. Set a valid Supabase URL and browser publishable or anonymous key before starting the application.</main>
    ) : <App />}
  </StrictMode>
);
