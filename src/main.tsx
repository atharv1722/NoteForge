import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import { WorkspaceApp } from './App';
import { PrintPageView } from './components/Print/PrintPageView';

const RootRouter: React.FC = () => {
  const params = new URLSearchParams(window.location.search);
  const queryPrintId = params.get('print');
  if (queryPrintId) {
    return <PrintPageView pageId={queryPrintId} />;
  }

  const pathname = window.location.pathname;
  const printMatch = pathname.match(/^\/print\/([^/]+)/);

  if (printMatch) {
    const pageId = decodeURIComponent(printMatch[1]);
    return <PrintPageView pageId={pageId} />;
  }

  return <WorkspaceApp />;
};

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <RootRouter />
  </React.StrictMode>
);
