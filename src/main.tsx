import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

// Global safety net: prevent unhandled promise rejections from freezing the app
window.addEventListener("unhandledrejection", (event) => {
  console.error("Unhandled promise rejection:", event.reason);
  event.preventDefault();
});

createRoot(document.getElementById("root")!).render(<App />);
