import { expect, it, vi } from 'vitest';
import { renderIntro } from '../src/ui/gate.js';

it('asks only for the email address when signing in with LIF Wallet', () => {
  const root = document.createElement('div');
  const onSignIn = vi.fn();
  renderIntro(root, { email: '', onSignIn });
  expect(root.querySelectorAll('input')).toHaveLength(1);
  const field = root.querySelector('input[type=email]');
  expect(field.value).toBe('');
  field.value = 'me@my-domain.lif.net';
  root.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));
  expect(onSignIn).toHaveBeenCalledWith(field.value);
});

it('keeps ordinary Puter sign-in free of LIF fields', () => {
  const root = document.createElement('div');
  renderIntro(root, { onSignIn: vi.fn() });
  expect(root.querySelector('input')).toBeNull();
  expect(root.querySelector('button').textContent).toBe('Sign in');
});
