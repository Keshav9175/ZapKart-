import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@/index.css';
import '@/zapkart/styles';
import './styles/admin.css';
import { loadCatalog } from '@/data/catalog';
import { Art, Button, EmptyState } from '@/zapkart';
import { startQuietScrollbars } from './components/quietScrollbars';

// Pages keep room for the scrollbar at all times, so nothing shifts sideways when it comes and goes
const measureScrollbar = () => {
  const box = document.createElement('div');
  box.style.cssText = 'position:absolute;visibility:hidden;width:80px;height:80px;overflow:scroll;scrollbar-width:thin';
  document.body.append(box);
  document.documentElement.style.setProperty('--scrollbar', `${box.offsetWidth - box.clientWidth}px`);
  box.remove();
};
measureScrollbar();
addEventListener('resize', measureScrollbar);
startQuietScrollbars();

const root = createRoot(document.getElementById('root')!);

/** Shown when the products can't be loaded: the API is not running. */
function CantLoad() {
  return (
    <main className="mn-container py-16">
      <EmptyState
        art={<Art name="load-error" />}
        title="Can’t reach the ZapKart API"
        text="Start the backend (npm run dev in the backend folder) and try again."
        actions={<Button variant="primary" size="lg" onClick={() => window.location.reload()}>Try again</Button>}
      />
    </main>
  );
}

// The admin panel shares the website's product data (data/shop.ts), which needs the catalogue
// from the API first. So: 1. load the catalogue, 2. only then load the admin's code.
loadCatalog()
  .then(() => import('./App'))
  .then(({ default: App }) => root.render(<StrictMode><App /></StrictMode>))
  .catch((error: unknown) => {
    console.error(error);
    root.render(<CantLoad />);
  });
