import { createRoot } from "react-dom/client";
import App from "./App";
import "@fontsource-variable/dm-sans";
import "@fontsource/instrument-serif/latin-400.css";
import "@fontsource/instrument-serif/latin-400-italic.css";
import "./style.css";

const container = document.getElementById("root");
if (!container) throw new Error("Missing application root");
createRoot(container).render(<App />);
