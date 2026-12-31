/**
 * macOS curl may use a platform trust backend that does not honor the
 * per-invocation CA as expected. Verify the direct disposable HTTPS
 * fixture using Node/OpenSSL with the specific CA, never a bypass.
 */
import { readFileSync } from "node:fs";
import { get } from "node:https";
import { setTimeout as delay } from "node:timers/promises";

const ca = readFileSync(process.argv[2]);
const url = "https://127.0.0.1:18765/password-autofill.html";
const request = (options) => new Promise((resolve, reject) => {
  const req = get(url, options, (response) => {
    const authorized = response.socket.authorized;
    response.resume();
    response.once("end", () => {
      if (response.statusCode === 200 && authorized) resolve();
      else reject(new Error("Fixture returned unexpected HTTP or TLS state: " + response.statusCode));
    });
    response.once("error", reject);
  });
  req.setTimeout(3000, () => req.destroy(new Error("Fixture TLS timeout")));
  req.once("error", reject);
});

let lastError;
for (let attempt = 0; attempt < 20; attempt++) {
  try {
    await request({ ca, rejectUnauthorized: true });
    lastError = undefined;
    break;
  } catch (error) {
    lastError = error;
    await delay(1000);
  }
}
if (lastError) throw lastError;
// Independent negative control: the disposable CA must be required.
let rejected = false;
try {
  await request({ rejectUnauthorized: true });
} catch (error) {
  if (["UNABLE_TO_VERIFY_LEAF_SIGNATURE", "UNABLE_TO_GET_ISSUER_CERT_LOCALLY", "SELF_SIGNED_CERT_IN_CHAIN"].includes(error.code)) rejected = true;
  else throw error;
}
if (!rejected) throw new Error("Expected fixture rejection without its disposable CA");
console.log("HTTPS fixture: exact CA, IP SAN, trusted connection and default-trust rejection verified.");
