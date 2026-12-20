import React from 'react';
import {fireEvent, render, screen} from '@testing-library/react';
import {MemoryRouter} from 'react-router';
import {Provider} from 'react-redux';
import {store} from '../store';
import Notarizations from './notarizations';
import {useApi} from '../api/api';

jest.mock('../api/api', () => ({useApi: jest.fn()}));
const mockUseApi = useApi as jest.Mock;
const hash = 'a'.repeat(64);
const note = {
  hash, previousHash: 'b'.repeat(64), height: 700000, notaryHash: 'c'.repeat(64),
  notaryHeight: 20, txid: 'd'.repeat(64), vout: 1, depth: 9, weight: '81'
};
const ready = {
  apiVersion: 1, status: 'ready', network: {chain: 'notarynet', genesisHash: 'e'.repeat(64), challengeHash: 'f'.repeat(64)},
  snapshot: {hash: '9'.repeat(64), height: 28}, validation: 'intrinsic-pow', weightingPower: 2,
  chains: [{tipHash: hash, tipHeight: 700000, noteCount: 1, historyComplete: false}],
  totalChains: 1, chainOffset: 0, selectedChain: {tipHash: hash, tipHeight: 700000, noteCount: 1, historyComplete: false},
  notes: [note], lookup: null
};

function renderPage() {
  return render(<Provider store={store}><MemoryRouter><Notarizations /></MemoryRouter></Provider>);
}

beforeEach(() => jest.clearAllMocks());

test('shows syncing progress without presenting empty branch or lookup results', () => {
  mockUseApi.mockReturnValue({error: {response: {data: {
    ...ready, status: 'syncing', progress: {nextHeight: 25, nextOffset: 2},
    chains: [], totalChains: 0, selectedChain: null, notes: [], lookup: null
  }}}});
  renderPage();
  expect(store.getState().APP.currency).toBe('BTG');
  expect(store.getState().APP.network).toBe('notarynet');
  expect(screen.getByText('Evidence index syncing')).toBeInTheDocument();
  expect(screen.getByText(/notary height 25, event offset 2/)).toBeInTheDocument();
  expect(screen.queryByText(/No notarization notes/)).not.toBeInTheDocument();
  expect(screen.queryByText(/No notarization was found/)).not.toBeInTheDocument();
});

test('does not keep a previous note weight visible when a submitted lookup fails', () => {
  let failRequest = false;
  mockUseApi.mockImplementation(() => failRequest
    ? {error: {response: {data: {error: 'retry unavailable'}}}}
    : {data: ready});
  renderPage();
  expect(screen.getByText(/weight 81/)).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('BTG height'), {target: {value: '700000'}});
  fireEvent.change(screen.getByLabelText('Chain tip or known anchor'), {target: {value: hash}});
  failRequest = true;
  fireEvent.click(screen.getByRole('button', {name: 'Look up'}));
  expect(screen.getByRole('alert')).toHaveTextContent('retry unavailable');
  expect(screen.queryByText(/weight 81/)).not.toBeInTheDocument();
  const requestedUrl = mockUseApi.mock.calls.at(-1)?.[0] as string;
  expect(requestedUrl).toContain(`chain=${hash}`);
  expect(requestedUrl).toContain('height=700000');
});
