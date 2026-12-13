import './shared/private-link';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ShowcaseApp } from './showcase/App';
import '@fontsource-variable/inter';
import './showcase/showcase.css';

createRoot(document.getElementById('root')!).render(<BrowserRouter><ShowcaseApp /></BrowserRouter>);
