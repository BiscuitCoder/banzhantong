import { createRoot } from 'react-dom/client';
import { HashRouter, Routes, Route } from 'react-router-dom';
import Workspace from '../app/workspace';
import Home from '../app/page';
import Import from '../app/import/page';
import Roster from '../app/roster/page';
import Exports from '../app/exports/page';
import '../app/globals.css';

createRoot(document.getElementById('root')!).render(
  <HashRouter>
    <Workspace>
      <Routes>
        <Route path="/" element={<Home/>}/>
        <Route path="/roster" element={<Roster/>}/>
        <Route path="/import" element={<Import/>}/>
        <Route path="/exports" element={<Exports/>}/>
      </Routes>
    </Workspace>
  </HashRouter>
);
