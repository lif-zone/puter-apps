import { BOX_DIRS, dayFolder, mailFilename } from './mailbox.js';
import { decodeWords, parseHeaders, splitMessage } from './mime.js';

// A failed delete can leave a delivery on the server after the user filed it.
async function filed(fs, mailPath, file, size) {
  for (const dir of Object.values(BOX_DIRS)) {
    try {
      const item = await fs.stat(mailPath + '/' + dir + '/' + file);
      if (!item.is_dir && item.size === size) return true;
    } catch (e) {
      if (e.code !== 'subject_does_not_exist' && e.code !== 'not_found') throw e;
    }
  }
  return false;
}

export function mailReceiver(client, fs, mailPath) {
  async function download() {
    let cursor;
    do {
      const page = await client.list(cursor);
      for (const { id, received, size, read } of page.items) {
        try {
          const { raw } = await client.read(id);
          if (raw.length !== size) throw new Error('Incomplete message');
          const { head } = splitMessage(raw.subarray(0, 65536));
          const subject = decodeWords(parseHeaders(head).get('subject') || '');
          const date = new Date(received);
          // Stable UUIDv7 randomness across retries and concurrent tabs.
          const key = new TextEncoder().encode(JSON.stringify([client.server, id]));
          const hash = await crypto.subtle.digest('SHA-256', key);
          const name = mailFilename(subject.slice(0, 80), date, new Uint8Array(hash, 0, 10));
          const file = dayFolder(date) + '/' + name;
          if (!read || !await filed(fs, mailPath, file, size)) {
            await fs.write(mailPath + '/' + BOX_DIRS.inbox + '/' + file,
              new Blob([raw], { type: 'message/rfc822' }), { createMissingParents: true, overwrite: false });
          }
          await client.delete(id);
        } catch (e) {
          if (e.code !== 'not_found') throw e; // Another client collected it.
        }
      }
      cursor = page.cursor;
    } while (cursor);
  }

  let pending;
  return () => pending ??= download().finally(() => { pending = null; });
}
