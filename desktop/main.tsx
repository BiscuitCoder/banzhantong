import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import Workspace from '../app/workspace';
import { Shell } from './Shell';
import '../app/globals.css';
import './desktop.scss';

createRoot(document.getElementById('root')!).render(
  <HashRouter>
    <Workspace>
      <Shell />
    </Workspace>
  </HashRouter>,
);
