import {FormEvent, useEffect, useState} from 'react';
import {Link} from 'react-router';
import {useApi} from '../api/api';
import {getApiRoot} from '../utilities/helper-methods';
import {changeCurrency, changeNetwork} from '../store/app.actions';
import {useAppDispatch} from '../utilities/hooks';

type EvidenceNote = {
  hash: string; previousHash: string; height: number; notaryHash: string;
  notaryHeight: number; txid: string; vout: number; depth: number; weight: string;
};
type NotarizationResponse = {
  apiVersion: number; status: 'ready' | 'syncing'; network: {chain: string; genesisHash: string; challengeHash: string};
  snapshot: {hash: string; height: number}; validation: string; weightingPower: number;
  progress?: {nextHeight: number; nextOffset: number};
  chains: Array<{tipHash: string; tipHeight: number; noteCount: number; historyComplete: boolean}>;
  totalChains: number; chainOffset: number; selectedChain: NotarizationResponse['chains'][number] | null;
  notes: EvidenceNote[]; lookup: null | {status: string; height?: number; block?: EvidenceNote};
};

const Notarizations = () => {
  const dispatch = useAppDispatch();
  const [chain, setChain] = useState('');
  const [height, setHeight] = useState('');
  const [hash, setHash] = useState('');
  const [lookup, setLookup] = useState<{chain?: string; height?: string; hash?: string}>({});
  const [offset, setOffset] = useState(0);
  useEffect(() => {
    dispatch(changeCurrency('BTG'));
    dispatch(changeNetwork('notarynet'));
  }, [dispatch]);
  const params = new URLSearchParams();
  if (lookup.chain) params.set('chain', lookup.chain);
  if (lookup.height) params.set('height', lookup.height);
  if (lookup.hash) params.set('hash', lookup.hash);
  params.set('chainOffset', String(offset));
  const endpoint = `${getApiRoot('BTG')}/BTG/notarynet/notarizations?${params.toString()}`;
  const {data, error} = useApi(endpoint, {refreshInterval: 10000}) as {data?: NotarizationResponse; error?: any};
  const errorData = error?.response?.data?.apiVersion === 1 ? error.response.data as NotarizationResponse : undefined;
  const visibleData = errorData?.status === 'syncing' ? errorData : error ? undefined : data;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (hash.trim()) setLookup({chain: chain.trim() || lookup.chain, hash: hash.trim()});
    else if (height.trim()) setLookup({chain: chain.trim() || lookup.chain, height: height.trim()});
    else if (chain.trim()) setLookup({chain: chain.trim()});
    else setLookup({});
  };

  return <main style={{maxWidth: 960, margin: '2rem auto', padding: '0 1rem'}}>
    <h1>BTG notarizations on notarynet</h1>
    <p>Evidence records the first notarynet inclusion of BTG headers. Validation: intrinsic proof of work. Weight uses squared confirmation depth; it is not a recognition rule.</p>
    <form onSubmit={submit} aria-label='Find notarization evidence' style={{display: 'flex', flexWrap: 'wrap', gap: 8}}>
      <label>Chain tip or known anchor <input aria-label='Chain tip or known anchor' value={chain} onChange={e => setChain(e.target.value)} /></label>
      <label>BTG height <input aria-label='BTG height' inputMode='numeric' value={height} onChange={e => setHeight(e.target.value)} /></label>
      <label>BTG block hash <input aria-label='BTG block hash' value={hash} onChange={e => setHash(e.target.value)} /></label>
      <button type='submit'>Look up</button>
      <button type='button' onClick={() => { setChain(''); setHeight(''); setHash(''); setLookup({}); }}>Clear</button>
    </form>
    {error && visibleData?.status !== 'syncing' && <p role='alert'>{error?.response?.data?.error || 'Notarynet evidence is temporarily unavailable. The configured node may be syncing or its identity may not match.'}</p>}
    {!visibleData && !error && <p role='status'>Loading evidence status…</p>}
    {visibleData && <>
      <section aria-label='Notarynet evidence status'>
        <h2>{visibleData.status === 'ready' ? 'Evidence index ready' : 'Evidence index syncing'}</h2>
        <p>Notarynet snapshot: {visibleData.snapshot.hash && <Link to={`/BTG/notarynet/block/${visibleData.snapshot.hash}`}>{visibleData.snapshot.hash}</Link>} at height {visibleData.snapshot.height}</p>
        <p>Genesis: <code>{visibleData.network.genesisHash}</code></p>
        <p>Challenge hash: <code>{visibleData.network.challengeHash}</code></p>
        <p>Source validation label: {visibleData.validation}; weighting power: {visibleData.weightingPower}</p>
        {visibleData.progress && <p>Feed cursor: notary height {visibleData.progress.nextHeight}, event offset {visibleData.progress.nextOffset}</p>}
      </section>
      {visibleData.status === 'ready' && visibleData.lookup && <section aria-live='polite'><h2>Lookup</h2>
        {visibleData.lookup.status === 'found' && visibleData.lookup.block ? <EvidenceRow note={visibleData.lookup.block} /> :
          <p>{visibleData.lookup.status === 'gap' ? `A linked BTG ancestor at height ${visibleData.lookup.height} is missing, so this lookup is a gap.` : 'No notarization was found for this query in the complete evidence history.'}</p>}
      </section>}
      {visibleData.status === 'ready' && <section aria-label='Observed BTG branches'>
        <h2>Observed BTG branches ({visibleData.totalChains})</h2>
        {visibleData.chains.map(item => <p key={item.tipHash}><button type='button' onClick={() => { setChain(item.tipHash); setHeight(''); setHash(''); setLookup({chain: item.tipHash}); }}>Select</button>{' '}
          <code>{item.tipHash}</code> · BTG height {item.tipHeight} · {item.noteCount} notes · {item.historyComplete ? 'history complete' : 'history partial'}</p>)}
        {visibleData.totalChains > 50 && <div><button type='button' disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 50))}>Previous branches</button>{' '}
          <button type='button' disabled={offset + 50 >= visibleData.totalChains} onClick={() => setOffset(offset + 50)}>More branches</button></div>}
      </section>}
      {visibleData.status === 'ready' && <section aria-label='Selected branch notes'><h2>Latest notes on selected branch</h2>
        {visibleData.notes.length ? visibleData.notes.map(note => <EvidenceRow note={note} key={note.hash} />) : <p>No notarization notes are available for this branch.</p>}
      </section>}
    </>}
  </main>;
};

const EvidenceRow = ({note}: {note: EvidenceNote}) => <article style={{borderTop: '1px solid #888', padding: '0.7rem 0'}}>
  <h3>BTG header <code>{note.hash}</code></h3>
  <p>BTG height {note.height} · note depth {note.depth} · weight {note.weight}</p>
  <p>BTG parent: <code>{note.previousHash}</code></p>
  <p>First inclusion: notary block <Link to={`/BTG/notarynet/block/${note.notaryHash}`}>{note.notaryHash}</Link> at height {note.notaryHeight}</p>
  <p>Transaction: <Link to={`/BTG/notarynet/tx/${note.txid}`}>{note.txid}</Link>, output {note.vout}</p>
</article>;

export default Notarizations;
