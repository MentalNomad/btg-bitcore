// This candidate is intentionally BTG-only. Keeping unrelated upstream tiles
// would cause a supposedly local explorer to query public BTC/EVM services.
export const SUPPORTED_CURRENCIES = ['BTG'];
export const API_ROOT_BTG = (process.env.REACT_APP_BTG_API_ROOT || '/api').replace(/\/+$/, '');
export const BTG_DEFAULT_NETWORK = process.env.REACT_APP_BTG_NETWORK || 'regtest';
export const INSIGHT_VERSION = process.env.REACT_APP_INSIGHT_VERSION || '10.0.11-btg.4';
export const ETH_DEFAULT_REFRESH_INTERVAL = 300000;
export const UTXO_DEFAULT_REFRESH_INTERVAL = 600000;
export const COIN = 100000000;
export const DEFAULT_RBF_SEQ_NUMBER = 0xffffffff;

export const colorCodes: any = {
  BTC: '#F7931A',
  BCH: '#2FCF6E',
  ETH: '#6B71D6',
  LTC: '#868686',
  DOGE: '#B29832',
  BTG: '#EBAF16',
};

// Media breakpoints
export const size = {
  mobileS: '320px',
  mobileM: '375px',
  mobileL: '425px',
  tablet: '768px',
  laptop: '1024px',
  laptopL: '1440px',
  desktop: '2560px',
};

export const device = {
  mobileS: `(min-width: ${size.mobileS})`,
  mobileM: `(min-width: ${size.mobileM})`,
  mobileL: `(min-width: ${size.mobileL})`,
  tablet: `(min-width: ${size.tablet})`,
  laptop: `(min-width: ${size.laptop})`,
  laptopL: `(min-width: ${size.laptopL})`,
  desktop: `(min-width: ${size.desktop})`,
  desktopL: `(min-width: ${size.desktop})`,
};
