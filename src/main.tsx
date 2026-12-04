import '@fontsource/im-fell-english-sc/latin-400.css';
import './ui/styles/index.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { registerOffline } from './offline/register';
import { App } from './ui/App';
import { BoardStopped, Recovery } from './ui/Recovery';

const root = document.getElementById('root');

if (!root) {
    throw new Error('The page has no #root element.');
}

void registerOffline();

createRoot(root).render(
    <StrictMode>
        <Recovery fallback={<BoardStopped />}>
            <App />
        </Recovery>
    </StrictMode>,
);
