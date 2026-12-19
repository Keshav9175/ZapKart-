import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@/index.css';
import '@/zapkart/styles';
import './styles/admin.css';
import App from './App';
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

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
