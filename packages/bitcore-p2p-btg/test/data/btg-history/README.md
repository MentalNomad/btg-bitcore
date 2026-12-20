Block and header at BTG mainnet height 536200, hash
`00000008d7bf917fd958facc068bbe1ddae65a03f67b463adada2ee1cb9ea16f`.
The 2951-byte block is from the height-ordered mainnet history archive
`mainnet-531065-536245-01/height-ordered.dat` (SHA256
`86892c4eb5e2a6e8bc830b10bbfa0e154c5d1a144700c15d57a02d78d91c1601`).
Its 241-byte header is the independently pinned Equihash 144,5 boundary
fixture also checked by the BTG library. The block contains 3 transactions.
The P2P tests reuse donor BTC packet payloads only for shared commands;
they replace the packet magic with the literal BTG mainnet value and use
this BTG history for the block, headers, and filtered-block cases.

The Testnet3 height 14300 header is copied from the BTG library's
`test/data/btg-history` fixture. Its canonical hash is
`0004171c096c6a77949455d57399f2c9eeadec83bbe4307cf7db00b2369da39a`.
Only the filtered-block envelope in the network regression is synthetic.
