// Opens Apple's real Mail app on GitHub's newest Mac with mail in it, then uses it like a
// person: hovers, clicks, holds, searches, writes, and makes the window small (Andy,
// 2026-12-16: "actually go on Mac and then look at it, rather than using my screenshot
// only ... if you click on it and interact with it, you might get a better sense").
// Started with
//   pnpm device-tests:run measure -f image=xcode-27 -f part=mail
// Read docs/apple-mail-study.md.
//
// Mail shows nothing without an account, so this starts GreenMail, a free test mail
// server, on that same throwaway Mac. Every person and message is made up, every address
// ends in mail.example.com (a name set aside for tests; here it means this same Mac), and nothing is ever sent outside it.
// Exit 0: filmed. Exit 2: COULD NOT CHECK, with the cause.
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, openSync, readFileSync, writeFileSync } from "node:fs";
import { connect } from "node:net";
import { resolve } from "node:path";

const OUT = resolve("mac-measure-output");
const TMP = "/tmp/mail-study";
mkdirSync(OUT, { recursive: true });
mkdirSync(TMP, { recursive: true });
const fail = (cause) => {
  console.error(`COULD NOT CHECK: ${cause}`);
  writeFileSync(`${OUT}/summary.md`, `# Mail\n\nCOULD NOT CHECK: ${cause}\n`);
  process.exit(2);
};
if (process.platform !== "darwin") fail(`this needs a Mac, and this is ${process.platform}`);
const run = (cmd, args, ms = 120_000) => execFileSync(cmd, args, { timeout: ms, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const tryRun = (what, cmd, args, ms) => {
  try {
    return run(cmd, args, ms);
  } catch (e) {
    console.log(`${what}: ${String(e.stderr || e.message).trim().slice(0, 300)}`);
    return "";
  }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- 1. the mail server
// example.com is set aside for tests. Mail refuses an address ending in .test (2026-12-16).
const HOST = "mail.example.com";
const at = (who) => [who, HOST].join("@");
const ME = at("zelda");
const PASS = "pretend-1234";
const VERSION = "2.1.18";
const SHA256 = "8f019f365616fd530a0ca68460a29bd65df646301f89ac4b762981813f0d1387";
const JAR = `${TMP}/greenmail.jar`;
run("curl", ["-fsSL", "-o", JAR, `https://repo1.maven.org/maven2/com/icegreen/greenmail-standalone/${VERSION}/greenmail-standalone-${VERSION}.jar`]);
if (createHash("sha256").update(readFileSync(JAR)).digest("hex") !== SHA256) fail("the mail server download is not the file we checked");
run("sudo", ["sh", "-c", `echo "127.0.0.1 ${HOST} imap.${HOST} smtp.${HOST} autoconfig.${HOST}" >> /etc/hosts`]);
writeFileSync(
  `${TMP}/cert.conf`,
  `[req]\ndistinguished_name=dn\nx509_extensions=ext\nprompt=no\n[dn]\nCN=${HOST}\n[ext]\nsubjectAltName=DNS:${HOST},DNS:imap.${HOST},DNS:smtp.${HOST}\nbasicConstraints=critical,CA:TRUE\nkeyUsage=critical,digitalSignature,keyEncipherment,keyCertSign\nextendedKeyUsage=serverAuth\n`,
);
run("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "90", "-keyout", `${TMP}/key.pem`, "-out", `${TMP}/cert.pem`, "-config", `${TMP}/cert.conf`]);
run("openssl", ["pkcs12", "-export", "-inkey", `${TMP}/key.pem`, "-in", `${TMP}/cert.pem`, "-out", `${TMP}/mail.p12`, "-passout", "pass:changeit", "-name", "mail"]);
tryRun("trust step 1", "sudo", ["security", "authorizationdb", "write", "com.apple.trust-settings.admin", "allow"]);
tryRun("trust step 2", "sudo", ["security", "add-trusted-cert", "-d", "-r", "trustRoot", "-k", "/Library/Keychains/System.keychain", `${TMP}/cert.pem`]);
const log = openSync(`${OUT}/server.log`, "w");
const server = spawn(
  "java",
  ["-Dgreenmail.setup.all", "-Dgreenmail.hostname=0.0.0.0", "-Dgreenmail.users.login=email", `-Dgreenmail.users=zelda:${PASS}@${HOST}`, `-Dgreenmail.tls.keystore.file=${TMP}/mail.p12`, "-Dgreenmail.tls.keystore.password=changeit", "-jar", JAR],
  { stdio: ["ignore", log, log] },
);

/** A tiny IMAP talker: sends one command at a time and waits for its answer. */
async function imap() {
  let sock = null;
  for (let i = 0; i < 60 && !sock; i++) {
    sock = await new Promise((r) => {
      const s = connect(143, "127.0.0.1");
      s.once("connect", () => r(s));
      s.once("error", () => r(null));
    });
    if (!sock) await sleep(1000);
  }
  if (!sock) fail("the mail server did not start (see server.log)");
  let buf = "";
  sock.on("data", (d) => (buf += d));
  const until = async (re) => {
    for (let i = 0; i < 300; i++) {
      const m = re.exec(buf);
      if (m) {
        buf = "";
        return m[0];
      }
      await sleep(50);
    }
    fail(`the mail server did not answer; it said: ${buf.slice(0, 200)}`);
  };
  await until(/^\* OK.*\r\n/m);
  let n = 0;
  const cmd = async (line, literal) => {
    const tag = `a${++n}`;
    sock.write(`${tag} ${line}\r\n`);
    if (literal !== undefined) {
      await until(/^\+.*\r\n/m);
      sock.write(`${literal}\r\n`);
    }
    const a = await until(new RegExp(`^${tag} (OK|NO|BAD).*\\r\\n`, "m"));
    const ok = / OK/.test(a);
    if (!ok) console.log(`mail server: ${line.slice(0, 60)} -> ${a.trim()}`);
    return ok;
  };
  return { cmd, end: () => sock.end() };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const two = (x) => String(x).padStart(2, "0");
const stamp = (hoursAgo) => {
  const d = new Date(Date.now() - hoursAgo * 3_600_000);
  const time = `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}:${two(d.getUTCSeconds())} +0000`;
  return {
    mail: `${DAYS[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()} ${time}`,
    imap: `${two(d.getUTCDate())}-${MONTHS[d.getUTCMonth()]}-${d.getUTCFullYear()} ${time}`,
  };
};
// hours ago, who, name, subject, body, read?, attachment?, reply to message number
const MAIL = [
  [1, "fern", "Fern Okafor-Pell", "New York trip", "Hi Zelda,\n\nI booked the 9:40 train for both of us. Can you pick the hotel by Friday? I like the one near the park, but the one by the museum is cheaper.\n\nFern", false, false],
  [2, "orders", "Tin Kettle Shop", "Your order has shipped", "Order 48213 is on its way.\n\n1 copper kettle, 2 mugs.\nTotal: $64.20\nArrives Thursday.", false, false],
  [3, "bram", "Bram Quillfeather", "Booking page: second draft", "The second draft is attached. I moved the calendar to the top and made the Book button wider.\n\nTell me what you think.\n\nBram", false, true],
  [5, "news", "The Paper Lantern", "5 quiet places to read this winter", "This week: 5 quiet places to read, a soup worth the wait, and a letter from a lighthouse keeper.\n\nRead it with tea.", true, false],
  [7, "fern", "Fern Okafor-Pell", "Re: New York trip", "Also, do you want to see the dinosaur hall or the boats first? Tickets are timed.", true, false, 0],
  [20, "bank", "Maple Street Bank", "Your December statement is ready", "Your statement for the account ending 0000 is ready to view.", true, false],
  [26, "ivo", "Ivo Marchbanks", "Lunch on Wednesday?", "The dumpling place has opened again. Wednesday at 12:30?", false, false],
  [30, "team", "Harbor Choir", "Rehearsal moved to 7:30 PM", "The hall is busy until 7:15, so we start at 7:30 PM. Please bring the blue folder and a pencil, and tell Odette if you cannot come because we are short of altos again this week.", true, false],
  [49, "deals", "Woolly Hat Co.", "20% off every hat until Sunday", "Cold ears? Every hat is 20% off until Sunday night.", true, false],
  [52, "bram", "Bram Quillfeather", "Booking page: first draft", "Here is the first draft. It is rough, so be kind.", true, true],
  [75, "odette", "Odette Vance", "Photos from the lake", "Here are the 3 best ones. The dog one is my favorite.", true, true],
  [99, "rail", "Northline Rail", "Your ticket: 2 travelers", "Car 4, seats 11 and 12. Leaves at 9:40 AM. Show this email on the train.", true, false],
  [130, "ivo", "Ivo Marchbanks", "Book club: the long one", "We picked the long one. Sorry. We meet on the 14th, at mine, and I promise there will be cheese.", true, false],
  [171, "notices", "Elm Court", "Elevator repair on Monday", "The elevator is closed on Monday from 9 AM to 1 PM.", true, false],
  [220, "odette", "Odette Vance", "Re: spare key", "I left it with the shop downstairs. Ask for Ivo.", true, false],
  [300, "fern", "Fern Okafor-Pell", "Soup recipe", "Onions first, and longer than you think. Then everything else.", true, false],
];
const DOT = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const box = await imap();
// The server answers a moment before it has loaded its user, so ask again until it has.
let inside = false;
for (let i = 0; i < 20 && !inside; i++) {
  inside = await box.cmd(`LOGIN "${ME}" "${PASS}"`);
  if (!inside) await sleep(500);
}
if (!inside) fail("the mail server never let its own user in (see server.log)");
for (const f of ["Sent", "Drafts", "Trash", "Junk", "Archive", "Trips", "Receipts"]) await box.cmd(`CREATE "${f}"`);
for (const [i, [ago, who, name, subject, body, read, file, replyTo]] of MAIL.entries()) {
  const s = stamp(ago);
  const head = [`Date: ${s.mail}`, `From: ${name} <${at(who)}>`, `To: Zelda Quill <${ME}>`, `Subject: ${subject}`, `Message-ID: <m${i}@${HOST}>`, "MIME-Version: 1.0"];
  if (replyTo !== undefined) head.push(`In-Reply-To: <m${replyTo}@${HOST}>`, `References: <m${replyTo}@${HOST}>`);
  const words = body.replace(/\n/g, "\r\n");
  const msg = file
    ? [...head, 'Content-Type: multipart/mixed; boundary="edge"', "", "--edge", "Content-Type: text/plain; charset=utf-8", "", words, "", "--edge", 'Content-Type: image/png; name="picture.png"', "Content-Transfer-Encoding: base64", 'Content-Disposition: attachment; filename="picture.png"', "", DOT, "--edge--", ""].join("\r\n")
    : [...head, "Content-Type: text/plain; charset=utf-8", "", words, ""].join("\r\n");
  await box.cmd(`APPEND INBOX (${read ? "\\Seen" : ""}) "${s.imap}" {${Buffer.byteLength(msg)}}`, msg);
}
box.end();
console.log(`The pretend mailbox holds ${MAIL.length} messages.`);

// ---- 2. the biggest screen this Mac offers (a 1024 wide one hides half of Mail's bar)
writeFileSync(
  `${TMP}/screen.swift`,
  `import CoreGraphics
let d = CGMainDisplayID()
let all = (CGDisplayCopyAllDisplayModes(d, [kCGDisplayShowDuplicateLowResolutionModes: true] as CFDictionary) as? [CGDisplayMode]) ?? []
for m in all { print("mode \\(m.width)x\\(m.height) pixels \\(m.pixelWidth)x\\(m.pixelHeight)") }
func score(_ m: CGDisplayMode) -> Int { (m.width >= 1400 && m.width <= 2100 ? 100000 : 0) + (m.pixelWidth > m.width ? 50000 : 0) + m.width }
if let m = all.max(by: { score($0) < score($1) }) { var c: CGDisplayConfigRef?; CGBeginDisplayConfiguration(&c); CGConfigureDisplayWithDisplayMode(c, d, m, nil); print("picked \\(m.width)x\\(m.height): \\(CGCompleteDisplayConfiguration(c, .forSession).rawValue)") }
`,
);
appendFileSync(`${OUT}/screen.txt`, tryRun("screen", "swift", [`${TMP}/screen.swift`], 300_000));

// ---- 3. the tour. It shares the clicking and filming half of motion.swift.
const base = readFileSync("scripts/mac-measure/motion.swift", "utf8");
const cut = base.indexOf("\nfunc everything() {");
const end = base.indexOf("\nfunc finish() {");
if (cut < 0 || end < 0) fail("motion.swift changed: its everything() or finish() part was not found");
const tour = readFileSync("scripts/mac-measure/mail.swift", "utf8").replaceAll("HOST_NAME", HOST).replaceAll("PASS_WORD", PASS);
writeFileSync(`${TMP}/MailTour.swift`, base.slice(0, cut).replace("let REPS = 5", "let REPS = 2") + "\n" + tour + base.slice(end));
try {
  execFileSync("swiftc", ["-swift-version", "5", "-O", "-o", `${TMP}/MailTour`, `${TMP}/MailTour.swift`], { stdio: "inherit", timeout: 600_000 });
} catch (e) {
  fail(`the tour did not build: ${e.message}`);
}
let cause = "";
try {
  execFileSync(`${TMP}/MailTour`, [OUT], { stdio: "inherit", timeout: 1_500_000 });
} catch (e) {
  cause = `the tour did not finish: ${e.message}`;
}
server.kill();
if (cause) fail(cause);
if (!existsSync(`${OUT}/motion.json`)) fail("the tour wrote no motion.json");
const info = JSON.parse(readFileSync(`${OUT}/motion.json`, "utf8"));
writeFileSync(`${OUT}/summary.md`, ["# Mail", "", ...info.notes.map((x) => `- ${x}`), ""].join("\n"));
if (!info.notes.includes("signed in")) fail("Mail never got past Add Account (see the sign-in pictures)");
process.exit(0);
