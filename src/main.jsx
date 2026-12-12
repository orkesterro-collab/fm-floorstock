import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import './paper.css';
import './desktop.css';
import './compact.css';
import './compact-orders.css';
import './compact-ready.css';
import './compact-account.css';
import './compact-stock.css';
import './compact-requests.css';
import './compact-training.css';

createRoot(document.getElementById('root')).render(
  <React.StrictMode><App /></React.StrictMode>,
);
