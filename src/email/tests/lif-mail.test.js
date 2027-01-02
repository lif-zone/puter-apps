// @vitest-environment node
import 'fake-indexeddb/auto';
import { expect, it, vi } from 'vitest';
import { mailReceiver } from '../src/lib/lif-mail.js';
import { localSDK } from '../../../lif/sdk.js';
import { localServices, openStorage } from 'puter.com/lif/storage.js';
import { createMailbox, enrichMessage, fileSentCopy, moveMessage } from '../src/lib/mailbox.js';
import { buildMessage } from '../src/lib/compose.js';

const domain = 'office.pub.site';
const mailPath = '/.mail';
const date = new Date('2026-12-30T08:00:00Z');
const raw = buildMessage({ from: 'buyer@example.org', to: ['sales@' + domain],
  subject: 'Test שלום', body: 'Hello!', date, messageId: '<1@example.org>' });
const bytes = new TextEncoder().encode(raw);
const folder = (fs, box = 'objects') => createMailbox({ fs, objectsPath: mailPath + '/' + box });

async function mailbox(client) {
  const sdk = localSDK('email', localServices(await openStorage()));
  const { fs, kv } = sdk.forAccount('lif:' + client.owner + ':' + client.domain);
  return { fs, kv, receive: mailReceiver(client, fs, mailPath) };
}

function service() {
  const item = { id: 'server-id-1', received: +date, size: bytes.length, read: 0 };
  return {
    owner: crypto.randomUUID(), server: 'server-a', domain, item,
    list: vi.fn(async () => ({ items: [item] })),
    read: vi.fn(async () => { item.read = 1; return { raw: bytes }; }),
    delete: vi.fn(async () => true),
  };
}

it('commits to the browser before deleting, then reads and files mail locally', async () => {
  const client = service();
  const first = await mailbox(client);
  client.delete.mockImplementation(async id => {
    expect(id).toBe(client.item.id);
    const { fs: other } = await mailbox(client);
    const [file] = await folder(other).open();
    expect(await (await other.read(file.path)).text()).toBe(raw);
  });
  await Promise.all([first.receive(), first.receive()]);
  expect(client.delete).toHaveBeenCalledTimes(1);
  const { fs } = await mailbox(client);
  const [message] = await folder(fs).open();
  expect(message.name).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[0-9a-f-]+--/);
  expect(message.name).not.toContain(client.item.id);
  expect(message.subject).toBe('Test שלום');
  expect(message.day).toBe('2026-12-30');
  expect((await enrichMessage(fs, message)).from.email).toBe('buyer@example.org');
  const path = await moveMessage({ fs, mailPath, message, to: 'archive' });
  expect(await folder(fs).open()).toHaveLength(0);
  expect(await (await fs.read(path)).text()).toBe(raw);
  await fileSentCopy({ fs, mailPath, raw, subject: 'Sent copy', date });
  expect((await folder(fs, 'sent').open())[0].subject).toBe('Sent copy');
  await fs.delete(path);
  await expect(fs.read(path)).rejects.toMatchObject({ code: 'subject_does_not_exist' });
  expect(client.list).toHaveBeenCalledTimes(1);
  expect(client.read).toHaveBeenCalledTimes(1);
  expect(client.delete).toHaveBeenCalledTimes(1);
});

it('retries a read delivery after an aborted local save without deleting it early', async () => {
  const client = service();
  const { fs, receive } = await mailbox(client);
  const put = IDBObjectStore.prototype.put;
  const fail = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementationOnce(function (...args) {
    const request = put.apply(this, args);
    request.onsuccess = () => this.add('duplicate', 'files');
    return request;
  });
  try {
    await expect(receive()).rejects.toMatchObject({ name: 'ConstraintError' });
    expect(client.delete).not.toHaveBeenCalled();
    expect(await folder(fs).open()).toHaveLength(0);
  } finally { fail.mockRestore(); }
  expect(client.item.read).toBe(1);
  await receive();
  expect(client.delete).toHaveBeenCalledWith(client.item.id);
  expect(await folder(fs).open()).toHaveLength(1);
});

it('keeps an archived message in place on redelivery and isolates different owners', async () => {
  const client = service();
  const { fs, receive } = await mailbox(client);
  client.delete.mockRejectedValueOnce(new Error('connection lost'));
  await expect(receive()).rejects.toThrow('connection lost');
  const [message] = await folder(fs).open();
  await moveMessage({ fs, mailPath, message, to: 'archive' });
  await (await mailbox(client)).receive();
  expect(await folder(fs).open()).toHaveLength(0);
  expect(await folder(fs, 'archive').open()).toHaveLength(1);
  client.server = 'server-b';
  await receive();
  expect(await folder(fs).open()).toHaveLength(1);
  const { fs: other } = await mailbox(service());
  expect(await folder(other, 'archive').open()).toHaveLength(0);
});

it('shares local KV across aliases and isolates other domains and owners', async () => {
  const client = service();
  const { kv } = await mailbox(client);
  await kv.set('snooze:1', 'office');
  const alias = await mailbox({ ...client, address: 'sales@' + domain });
  expect(await alias.kv.get('snooze:1')).toBe('office');
  for (const other of [service(), { ...client, domain: 'other.pub.site' }]) {
    expect(await (await mailbox(other)).kv.get('snooze:1')).toBeNull();
  }
});
