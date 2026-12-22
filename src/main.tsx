import React from 'react';
import {createRoot} from 'react-dom/client';
import App from './App';
import './style.css';
createRoot(document.getElementById('root')!).render(<React.StrictMode><App/></React.StrictMode>);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
 const register = () => navigator.serviceWorker.register(new URL('./sw.js', document.baseURI), { scope: './' }).catch(console.warn);
 if (document.readyState === 'complete') register(); else window.addEventListener('load', register, {once:true});
}
