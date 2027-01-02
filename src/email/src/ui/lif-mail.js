import { el } from './dom.js';
import { mailReceiver } from '../lib/lif-mail.js';
import { MAIL_DIR } from '../lib/mailbox.js';
import { renderLoading } from './gate.js';

export function switchMail(lif) {
  const url = new URL(location.href);
  if (lif) url.searchParams.set('mail', 'lif');
  else url.searchParams.delete('mail');
  url.hash = '';
  location.assign(url.href);
}

export async function openLif(root, openMailbox) {
  renderLoading(root, 'Connecting to LIF Mail');
  const api = await import('lif-kernel/mail');
  const defaults = globalThis.$lif?.boot?.pkg?.lif?.args || {};
  const saved = JSON.parse(localStorage.getItem('lif.mail.settings') || '{}');
  const input = (label, value, placeholder) => {
    const field = el('input', { value: value || '', placeholder, required: true, autocomplete: 'off' });
    return { field, label: el('label', {}, label, field) };
  };
  const address = input('Email address', saved.address, 'Your full email address');
  address.field.type = 'email';
  address.field.autocomplete = 'email';
  const server = input('Mail server public key', defaults.mailKey || saved.server, 'Public key from the operator');
  // Only mapped domains (such as gateway roots) need an explicit wallet name.
  const owner = input('LIF name', saved.name, 'Name assigned by the mail operator');
  const mapped = el('details', { open: Boolean(saved.name) },
    el('summary', {}, 'Use a different LIF name'), owner.label);
  const error = el('p', { role: 'alert' });
  const submit = el('button.btn.btn-primary', { type: 'submit' }, 'Continue to LIF Wallet');
  const update = () => {
    owner.field.required = mapped.open;
    const name = mapped.open ? owner.field.value.trim() : address.field.value.split('@')[1]?.split('.')[0];
    submit.textContent = name ? 'Continue to LIF Wallet as ' + name.toLowerCase() : 'Continue to LIF Wallet';
  };
  address.field.oninput = owner.field.oninput = mapped.ontoggle = update;
  update();
  const form = el('form.gate-inner.lif-login', {},
    el('h1.gate-title', {}, 'LIF Mail'),
    el('p', {}, 'Mail for every address on your domain will be saved in this browser and deleted from the server. Clearing site data erases your local mail.'),
    address.label, server.label, mapped,
    error, submit,
    el('button.btn', { type: 'button', onclick: () => switchMail(false) }, 'Back to Puter Mail'));
  form.onsubmit = async (event) => {
    event.preventDefault();
    submit.disabled = true;
    const options = { address: address.field.value.trim(), server: server.field.value.trim(),
      name: mapped.open ? owner.field.value.trim().toLowerCase() : '' };
    try {
      api.mail_address(options.address);
      localStorage.setItem('lif.mail.settings', JSON.stringify(options));
      await api.mail_login(options);
    } catch (e) {
      error.textContent = e.message;
      submit.disabled = false;
    }
  };
  try {
    const client = await api.mail_resume();
    if (client) {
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
        signOut() { api.mail_logout(); switchMail(true); },
      });
    }
  } catch (e) {
    api.mail_logout();
    error.textContent = e.message;
  }
  root.replaceChildren(el('div.gate', {}, form));
}
