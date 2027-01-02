import { mailReceiver } from '../lib/lif-mail.js';
import { MAIL_DIR } from '../lib/mailbox.js';
import { renderIntro, renderLoading } from './gate.js';

export function switchMail() {
  const url = new URL(location.href);
  url.searchParams.set('mail', 'lif');
  url.hash = '';
  location.assign(url.href);
}

export async function openLif(root, openMailbox) {
  renderLoading(root);
  const api = await import('lif-kernel/mail');
  let client;
  try {
    client = await api.mail_resume();
  } catch (e) {
    api.mail_logout();
    if (e.message !== 'rejected' && !e.message.includes('expired')) throw e;
  }
  if (!client) {
    return renderIntro(root, {
      email: localStorage.getItem('lif.mail.address') || '',
      async onSignIn(address) {
        const { domain } = api.mail_address(address);
        const name = globalThis.$lif?.boot?.pkg?.lif?.args?.roots?.[domain];
        localStorage.setItem('lif.mail.address', address);
        await api.mail_login({ address, name });
      },
    });
  }

  // The LIF launcher already supplies the local SDK. Standalone Vite needs it too.
  if (!window.puter?.forAccount) {
    const { localSDK } = await import('../../../../lif/sdk.js');
    const { localServices, openStorage } = await import('puter.com/lif/storage.js');
    window.puter = localSDK('email', localServices(await openStorage()));
  }
  const username = 'lif:' + client.owner + ':' + client.domain;
  window.puter = window.puter.forAccount(username);
  const { fs } = window.puter;
  const path = '/' + MAIL_DIR;
  await fs.mkdir(path + '/objects', { createMissingParents: true }).catch(e => {
    if (e.code !== 'item_with_same_name_exists') throw e;
  });
  const { path: mailPath } = await fs.stat(path);
  return openMailbox(username, mailPath, {
    client, receive: mailReceiver(client, fs, mailPath),
    signOut() { api.mail_logout(); location.reload(); },
  });
}
