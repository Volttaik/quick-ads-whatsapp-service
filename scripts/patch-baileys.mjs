/**
 * Applies the pairing-code fixes from WhiskeySockets/Baileys PR #2872 to the
 * published 7.0.0-rc14 build. No release contains them yet, and the published
 * build fails when a phone enters a pairing code:
 *
 * 1. WhatsApp sends a first `link_code_companion_reg` notification with no
 *    stage and no crypto fields. rc14 reads the missing fields and throws
 *    "Invalid buffer", so `companion_finish` is never sent.
 * 2. The pairing nonce is sent as the ASCII character "0" (0x30) instead of a
 *    zero byte, which the phone rejects.
 * 3. A reconnect while a pairing code is pending takes the login handshake
 *    path because `creds.me` is set before the device is registered.
 *
 * The script is idempotent, runs from `postinstall`, and fails the install if
 * the package version or the expected source text changes, so a future upgrade
 * cannot silently run unpatched.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const PACKAGE = '@whiskeysockets/baileys';
const VERSION = '7.0.0-rc14';
const root = new URL(`../node_modules/${PACKAGE}/`, import.meta.url);
const require = createRequire(import.meta.url);

const installed = require(`../node_modules/${PACKAGE}/package.json`).version;
if (installed !== VERSION) {
  console.error(
    `[patch-baileys] expected ${PACKAGE}@${VERSION}, found ${installed}.`,
  );
  console.error('[patch-baileys] Check whether the pairing fixes are released, then update or remove this patch.');
  process.exit(1);
}

const files = [
  {
    file: 'lib/Socket/messages-recv.js',
    marker: "attrs?.stage !== 'primary_hello'",
    edits: [
      {
        name: 'ignore the stage-less pairing notification',
        from: `            case 'link_code_companion_reg':
                const linkCodeCompanionReg = getBinaryNodeChild(node, 'link_code_companion_reg');`,
        to: `            case 'link_code_companion_reg': {
                const linkCodeCompanionReg = getBinaryNodeChild(node, 'link_code_companion_reg');
                // WhatsApp sends an initial notification with no stage and no
                // crypto fields; only the primary_hello payload is processable.
                if (linkCodeCompanionReg?.attrs?.stage !== 'primary_hello') break;`,
      },
      {
        name: 'close the link_code_companion_reg block',
        from: `                authState.creds.registered = true;
                ev.emit('creds.update', authState.creds);
                break;
            case 'privacy_token':`,
        to: `                authState.creds.registered = true;
                ev.emit('creds.update', authState.creds);
                break;
            }
            case 'privacy_token':`,
      },
    ],
  },
  {
    file: 'lib/Socket/socket.js',
    marker: 'content: Buffer.alloc(1)',
    edits: [
      {
        name: 'send a zero-byte pairing nonce',
        from: `                            tag: 'link_code_pairing_nonce',
                            attrs: {},
                            content: '0'`,
        to: `                            tag: 'link_code_pairing_nonce',
                            attrs: {},
                            content: Buffer.alloc(1)`,
      },
      {
        name: 'use the registration handshake while a pairing code is pending',
        from: '        if (!creds.me) {',
        to: '        if (!creds.me || (!!creds.pairingCode && !creds.registered)) {',
      },
    ],
  },
  {
    file: 'lib/Utils/validate-connection.js',
    marker: 'registered: true',
    edits: [
      {
        name: 'mark the device registered after pairing',
        from: `        platform: platformNode?.attrs.name
    };`,
        to: `        platform: platformNode?.attrs.name,
        registered: true
    };`,
      },
    ],
  },
];

let patched = 0;
let already = 0;

for (const { file, marker, edits } of files) {
  const url = new URL(file, root);
  let source = await readFile(url, 'utf8');

  if (source.includes(marker)) {
    console.log(`[patch-baileys] ${file}: already patched`);
    already += 1;
    continue;
  }

  for (const edit of edits) {
    if (!source.includes(edit.from)) {
      console.error(`[patch-baileys] ${file}: could not apply "${edit.name}".`);
      console.error('[patch-baileys] The installed build does not match this patch; refusing to continue.');
      process.exit(1);
    }
    source = source.replace(edit.from, edit.to);
  }

  await writeFile(url, source);
  console.log(`[patch-baileys] ${file}: ${edits.length} fix(es) applied`);
  patched += 1;
}

console.log(`[patch-baileys] ${PACKAGE}@${VERSION} ready (${patched} file(s) patched, ${already} already patched).`);
