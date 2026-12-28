import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

// Suppress harmless Three.js WebGL context lost warnings due to SPA navigation limits
const originalConsoleError = console.error;
console.error = (...args) => {
  if (typeof args[0] === 'string' && args[0].includes('THREE.WebGLRenderer: Context Lost')) {
    return;
  }
  originalConsoleError(...args);
};

createRoot(document.getElementById("root")!).render(<App />);
