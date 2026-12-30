import nodemailer, { type Transporter } from "nodemailer";

/**
 * Outgoing email, through the Gmail account in GMAIL_USER / GMAIL_APP_PASSWORD (a Google "app password",
 * not the normal one). SMTP_HOST / SMTP_PORT are only for another mail server, e.g. the one in the tests.
 */
const settings = () => ({
  user: process.env.GMAIL_USER?.trim() ?? "",
  pass: process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, "") ?? "", // Google shows it in groups of four
  host: process.env.SMTP_HOST?.trim() || "smtp.gmail.com",
  port: Number(process.env.SMTP_PORT) || 465,
});

export function mailConfigured(): boolean {
  const s = settings();
  return Boolean(s.user && s.pass);
}

export function mailTransport(): Transporter {
  const { user, pass, host, port } = settings();
  const local = host === "localhost" || host === "127.0.0.1";
  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    requireTLS: !local, // the password never travels unencrypted to another computer
    ignoreTLS: local,
    auth: { user, pass },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
}

async function send(to: string, subject: string, text: string) {
  await mailTransport().sendMail({ from: { name: "Vital", address: settings().user }, to, subject, text });
}

export const sendSignupCode = (to: string, code: string, minutes: number) =>
  send(
    to,
    `${code} is your Vital code`,
    `Your code to create a Vital account is ${code}\n\nIt works for ${minutes} minutes. If you didn't ask for it, you can ignore this email: no account is created without the code.`,
  );

export const sendAlreadyRegistered = (to: string) =>
  send(to, "You already have a Vital account", "Someone tried to create a Vital account with this email address, but it already has one.\n\nIf that was you, sign in with your existing password instead. If it wasn't, you can ignore this email.");
