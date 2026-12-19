import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import '@/zapkart/styles';
import './site.css';
import { Art, Button, EmptyState } from '@/zapkart';
import { loadCatalog } from './data/catalog';

const root = createRoot(document.getElementById('root')!);

/** Shown when the products can't be loaded: the API is not running, or there is no internet. */
function CantLoad() {
  return (
    <main className="mn-container py-16">
      <EmptyState
        art={<Art name="load-error" />}
        title="Can’t reach ZapKart right now"
        text="Check your internet and try again."
        actions={<Button variant="primary" size="lg" onClick={() => window.location.reload()}>Try again</Button>}
      />
    </main>
  );
}

// 1. Load categories and products from the API.
// 2. Only then load the website's code: data/shop.ts reads the catalogue the moment it is imported.
//    import('./App') with brackets loads App now, after step 1, instead of at the top of this file.
loadCatalog()
  .then(() => import('./App'))
  .then(({ default: App }) => {
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  })
  .catch((error: unknown) => {
    console.error(error);
    root.render(<CantLoad />);
  });
