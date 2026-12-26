import {lazy, ReactNode, Suspense} from 'react';
import {Navigate, Route, Routes, useParams} from 'react-router';
import Home from './pages';
const Blocks = lazy(() => import('./pages/blocks'));
const Block = lazy(() => import('./pages/block'));
const TransactionHash = lazy(() => import('./pages/transaction'));
const Address = lazy(() => import('./pages/address'));
const Search = lazy(() => import('./pages/search'));
const Notarizations = lazy(() => import('./pages/notarizations'));

const SupportedChainRoute = ({children}: {children: ReactNode}) => {
  const {currency, network} = useParams<{currency: string; network: string}>();
  const supportedNetwork = ['mainnet', 'testnet', 'testnet3', 'regtest', 'notarynet'].includes(
    (network || '').toLowerCase(),
  );
  if ((currency || '').toUpperCase() !== 'BTG' || !supportedNetwork) {
    return <Navigate to='/' replace />;
  }
  return <>{children}</>;
};

function Routing() {
  return (
    <Suspense>
      <Routes>
        <Route path='/' element={<Home />} />
        <Route path='/:currency/:network/blocks' element={<SupportedChainRoute><Blocks /></SupportedChainRoute>} />
        <Route path='/:currency/:network/block/:block' element={<SupportedChainRoute><Block /></SupportedChainRoute>} />
        <Route path='/:currency/:network/tx/:tx' element={<SupportedChainRoute><TransactionHash /></SupportedChainRoute>} />
        <Route path='/:currency/:network/address/:address' element={<SupportedChainRoute><Address /></SupportedChainRoute>} />
        <Route path='/BTG/notarynet/notarizations' element={<Notarizations />} />
        <Route path='/search' element={<Search />} />
        {/* 404 redirect to home page */}
        <Route path='*' element={<Navigate to='/' />} />
      </Routes>
    </Suspense>
  );
}

export default Routing;
