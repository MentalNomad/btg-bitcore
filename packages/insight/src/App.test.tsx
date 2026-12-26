import React from 'react';
import {render, screen, waitFor} from '@testing-library/react';
import App from './App';
import {store} from './store';
import {Provider} from 'react-redux';

jest.mock('./pages', () => () => <h1>BTG explorer</h1>);
jest.mock('./pages/transaction', () => () => <h1>BTG transaction</h1>);
jest.mock('./pages/notarizations', () => () => <h1>BTG notarization evidence</h1>);
jest.mock('./pages/block', () => () => <h1>BTG block</h1>);

function renderAt(path: string) {
  window.history.replaceState({}, '', path);
  render(
    <Provider store={store}>
      <App />
    </Provider>,
  );
}

test('opens a supported BTG transaction deep link under the explorer basename', async () => {
  const path = '/insight/BTG/regtest/tx/' + 'a'.repeat(64);
  renderAt(path);
  expect(await screen.findByRole('heading', {name: 'BTG transaction'})).toBeInTheDocument();
  expect(window.location.pathname).toBe(path);
});

test.each(['testnet3', 'notarynet'])('opens ordinary BTG block routes for %s', async network => {
  renderAt(`/insight/BTG/${network}/block/${'a'.repeat(64)}`);
  expect(await screen.findByRole('heading', {name: 'BTG block'})).toBeInTheDocument();
  expect(await screen.findByRole('combobox', {name: 'Bitcoin Gold network'})).toHaveValue(network);
});

test.each(['testnet', 'NOTARYNET'])('shows the network for the accepted %s route', async network => {
  renderAt(`/insight/BTG/${network}/block/${'a'.repeat(64)}`);
  expect(await screen.findByRole('heading', {name: 'BTG block'})).toBeInTheDocument();
  expect(screen.getByRole('combobox', {name: 'Bitcoin Gold network'})).toHaveValue(network.toLowerCase());
});

test('opens the dedicated notarynet evidence page from its route', async () => {
  renderAt('/insight/BTG/notarynet/notarizations');
  expect(await screen.findByRole('heading', {name: 'BTG notarization evidence'})).toBeInTheDocument();
});

test.each(['BTC/regtest', 'BTG/signet'])('redirects an unsupported %s route locally', async (chainNetwork) => {
  renderAt('/insight/' + chainNetwork + '/tx/' + 'a'.repeat(64));
  expect(await screen.findByRole('heading', {name: 'BTG explorer'})).toBeInTheDocument();
  await waitFor(() => expect(window.location.pathname).toMatch(/^\/insight\/?$/));
  expect(screen.queryByRole('heading', {name: 'BTG transaction'})).not.toBeInTheDocument();
});
