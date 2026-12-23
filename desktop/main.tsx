import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import Workspace from '../app/workspace';
import { Shell } from './Shell';
import '../app/globals.css';
import './desktop.scss';

document.addEventListener('contextmenu', (event) => {
  const target = event.target;
  if (target instanceof HTMLElement && (target.isContentEditable || target.matches('input, textarea'))) return;
  event.preventDefault();
});

createRoot(document.getElementById('root')!).render(
  <HashRouter>
    <Workspace>
      <Shell />
    </Workspace>
  </HashRouter>,
);
