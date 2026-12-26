process.env.BITCORE_NODE_PROFILE = 'btg';

// Delay loading the server until the profile is set, including in cluster workers.
import('./server').catch(error => {
  console.error(error instanceof Error ? error.message : 'BTG node startup failed');
  process.exitCode = 1;
});
