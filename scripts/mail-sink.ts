/**
 * A tiny mail server for the tests: it accepts every email and delivers none. Run the app under test with
 * SMTP_HOST=localhost SMTP_PORT=<port> GMAIL_USER=test@test.local GMAIL_APP_PASSWORD=test, and the test with the same SMTP_PORT.
 */
import { createServer } from "node:net";

export interface SunkMail {
  to: string;
  subject: string;
}

export async function startMailSink(port = Number(process.env.SMTP_PORT)) {
  if (!port) throw new Error("Set SMTP_PORT (see scripts/mail-sink.ts): sign-up needs a mail server to test against");
  const mails: SunkMail[] = [];
  const server = createServer((socket) => {
    let buffer = "", to = "", data: string[] | null = null;
    const say = (line: string) => socket.write(`${line}\r\n`);
    socket.on("error", () => undefined);
    say("220 test");
    socket.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
      for (let i; (i = buffer.indexOf("\r\n")) >= 0; ) {
        const line = buffer.slice(0, i);
        buffer = buffer.slice(i + 2);
        if (data) {
          if (line !== ".") data.push(line);
          else {
            mails.push({ to, subject: data.find((l) => /^subject:/i.test(l))?.slice(8).trim() ?? "" });
            data = null;
            say("250 ok");
          }
        } else if (/^EHLO/i.test(line)) say("250-test\r\n250 AUTH PLAIN");
        else if (/^AUTH/i.test(line)) say("235 ok");
        else if (/^RCPT TO:/i.test(line)) {
          to = /<([^>]*)>/.exec(line)?.[1] ?? "";
          say("250 ok");
        } else if (/^DATA/i.test(line)) {
          data = [];
          say("354 go");
        } else if (/^QUIT/i.test(line)) {
          say("221 bye");
          socket.end();
        } else say("250 ok");
      }
    });
  });
  await new Promise<void>((resolve, reject) => server.once("error", reject).listen(port, "localhost", resolve));
  server.unref();
  return {
    mails,
    /** The newest code sent to an address. */
    code: (email: string) => /^(\d{6}) /.exec(mails.findLast((m) => m.to === email)?.subject ?? "")?.[1],
  };
}
