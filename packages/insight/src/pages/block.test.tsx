import React from 'react';
import {ThemeProvider} from 'styled-components';
import {BitPayLightTheme} from '../assets/styles/bitpay';
import {fireEvent, render, screen} from '@testing-library/react';
import {Link, MemoryRouter, Route, Routes} from 'react-router';
import {Provider} from 'react-redux';
import {store} from '../store';
import Block from './block';
import {fetcher} from '../api/api';

jest.mock('../api/api', () => ({fetcher: jest.fn()}));
jest.mock('nprogress', () => ({start: jest.fn(), done: jest.fn()}));

test('switching networks at the same height fetches a new block and starts with the first page', async () => {
  const fetch = fetcher as jest.Mock;
  fetch.mockImplementation(async (url: string) => {
    if (url.includes('/coins/')) return undefined;
    if (url.endsWith('/tip')) return {height: 1};
    return {
      height: 1, hash: url.includes('/testnet3/') ? 'a'.repeat(64) : 'b'.repeat(64),
      bits: 486604799, time: '2026-01-01T00:00:00Z', reward: 0, transactionCount: 0
    };
  });
  render(
    <Provider store={store}>
      <ThemeProvider theme={BitPayLightTheme}>
        <MemoryRouter initialEntries={['/BTG/testnet3/block/1']}>
          <Link to='/BTG/notarynet/block/1'>Change network</Link>
          <Routes><Route path='/:currency/:network/block/:block' element={<Block />} /></Routes>
        </MemoryRouter>
      </ThemeProvider>
    </Provider>,
  );
  expect(await screen.findByText('a'.repeat(64))).toBeInTheDocument();
  fireEvent.click(screen.getByText('Change network'));
  expect(await screen.findByText('b'.repeat(64))).toBeInTheDocument();
  expect(screen.queryByText('a'.repeat(64))).not.toBeInTheDocument();
  expect(fetch).toHaveBeenCalledWith('/api/BTG/notarynet/block/1/coins/100/1');
});
