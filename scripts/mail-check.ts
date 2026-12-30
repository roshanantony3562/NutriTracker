/** Checks that Gmail accepts GMAIL_USER / GMAIL_APP_PASSWORD from .env. Sends nothing and prints no password. */
import { mailConfigured, mailTransport } from "../src/lib/mail";

async function main() {
  if (!mailConfigured()) throw new Error("GMAIL_USER and GMAIL_APP_PASSWORD are not both set in .env");
  await mailTransport().verify();
  console.log("OK: Gmail accepted the address and app password. Sign-up emails will work.");
}
main().catch((e: { code?: string; message?: string }) => {
  console.error(e.code === "EAUTH" ? "FAILED: Gmail refused the address or app password. Create a new app password and copy it into .env." : `FAILED: ${e.message}`);
  process.exitCode = 1;
});
