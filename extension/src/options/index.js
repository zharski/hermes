import { jsx as _jsx } from "react/jsx-runtime";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Options } from "./Options.js";
import "../styles/globals.css";
const root = document.getElementById("root");
if (root) {
    createRoot(root).render(_jsx(StrictMode, { children: _jsx(Options, {}) }));
}
