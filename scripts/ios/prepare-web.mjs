import { readFile, writeFile } from "node:fs/promises";

const path = new URL("../../dist/index.html", import.meta.url);
const html = await readFile(path, "utf8");
const source = "connect-src &#39;self&#39;";
if (!html.includes('http-equiv="Content-Security-Policy"') || !html.includes(source)) throw new Error("Expected common CSP");
await writeFile(path, html.replace(source, "connect-src &#39;none&#39;; worker-src &#39;self&#39; blob:; frame-src &#39;none&#39;"));