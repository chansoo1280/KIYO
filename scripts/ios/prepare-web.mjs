import { readFile, writeFile } from "node:fs/promises";

const path = new URL("../../dist/index.html", import.meta.url);
const html = await readFile(path, "utf8");
const source = "connect-src &#39;self&#39;";
if (!html.includes('http-equiv="Content-Security-Policy"') || !html.includes(source)) throw new Error("Expected common CSP");
const csp = html.replace(source, "connect-src &#39;none&#39;; worker-src &#39;self&#39; blob:; frame-src &#39;none&#39;");
// WKWebView zooms focused form controls below 16px, clipping buttons horizontally.
// Keep text at least 16 CSS px on iOS, without restricting user-initiated zoom.
const nativeControls = `<style id="kiyo-ios-input-size">input:not([type=checkbox]):not([type=radio]):not([type=range]), textarea, select { font-size: max(16px, var(--base-font-size, 16px)) !important; }</style>`;
if (!csp.includes("</head>")) throw new Error("Missing document head");
await writeFile(path, csp.replace("</head>", `${nativeControls}</head>`));