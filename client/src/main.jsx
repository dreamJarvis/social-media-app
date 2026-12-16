import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ApolloProvider } from '@apollo/client/react';

import { client } from './lib/apollo.js';
import { AuthProvider } from './auth.jsx';
import { ToastProvider } from './toast.jsx';
import { applyTheme, initialTheme } from './theme.js';
import App from './App.jsx';
import './styles.css';

applyTheme(initialTheme());

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ApolloProvider client={client}>
      <ToastProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </ToastProvider>
    </ApolloProvider>
  </StrictMode>,
);
