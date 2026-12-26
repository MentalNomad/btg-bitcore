'use strict';

const should = require('chai').should();
const bitcore = require('../..');
const BN = bitcore.crypto.BN;
const Signature = bitcore.crypto.Signature;
const Script = bitcore.Script;
const Transaction = bitcore.Transaction;
const Sighash = Transaction.sighash;
const SighashWitness = Transaction.SighashWitness;

// Independently generated and accepted by Bitcoin Gold Core 21.3. The full
// qualification source is recorded in the parent candidate's evidence ledger.
const P2PKH_UNSIGNED = '0200000001f72c2b558ba687a50628f3773f5c82fc8b4b2687c15f790fac131caf05286af30000000000fdffffff01f502010000000000160014fc7250a211deddc70ee5a2738de5f07817351cef00000000';
const P2WPKH_UNSIGNED = '0200000001569523837c25d09e15797ec866e44b1a5382bcd3e7e0fe46c283b7761b4928030000000000fdffffff01f502010000000000160014fc7250a211deddc70ee5a2738de5f07817351cef00000000';
const SCRIPT_CODE = '76a914fc7250a211deddc70ee5a2738de5f07817351cef88ac';
const AMOUNT = new BN(76293);
const CASES = [
  { type: 65, legacy: '25a74f349f45eb4d09751544a9ebf965f2b834fad816a2dc2a63fe4a33ccc1d6', witness: '4568d3a1faf2a3abe3150e7c6b9e45daf704bc43d17e6f57c5f3704871c01987' },
  { type: 66, legacy: '7bec50df478c4e2b6bd1bc7fbfa3d9289adee1039f8b69bb3ce1f4fdf6fdf312', witness: 'b4ac51da38d71cdded9ea81b6881ac548f6de850821e01653115d4f2eedc0b3a' },
  { type: 67, legacy: '47d85f269ab7a0d7c8df5e29cd7a4823d32cb1099c1cc2d88540b0c219e70ae7', witness: '7f04b257abfbe6cd385c79f6c546f05b7e0c96a530c23e7e7fabfe9b92dac496' },
  { type: 193, legacy: '3d52ba741d13efe6e9e8ddbcd012ec4fcb4fcbbde469b4b7d1a2c6123bd0d0be', witness: '9c6a04a5483d9de89101cc94cf9c62b47f31bacc24c7bc83052f1cc8a4caadb6' },
  { type: 194, legacy: 'e9a01b972dc1a3161c4b352a1f733c3b9eb8f8ed13dfedb9cd782c004045d148', witness: 'e614ecaf9de14e13f229b655088403854af23c3c91f77e49304d239afcae1a20' },
  { type: 195, legacy: 'a556ab0e3cc5e66b902995fe236fd1df9d0d8a8f08589d62820cb8ffcd726822', witness: '6028c246ea018915c96a26234e87dae8422fca6cb972142652b41238cfc08c47' }
];

function amountBuffer() {
  return new bitcore.encoding.BufferWriter().writeUInt64LEBN(AMOUNT).toBuffer();
}

describe('Bitcoin Gold ForkID 79 signing', function() {
  it('defines and validates the BTG signature modifier', function() {
    Signature.SIGHASH_FORKID.should.equal(0x40);
    new Signature({ nhashtype: 0x41 }).hasDefinedHashtype().should.equal(true);
    new Signature({ nhashtype: 0xc3 }).hasDefinedHashtype().should.equal(true);
  });

  for (const vector of CASES) {
    it('matches Core digest vectors for sighash ' + vector.type, function() {
      const script = Script.fromHex(SCRIPT_CODE);
      const legacyDigest = Sighash.sighash(
        new Transaction(P2PKH_UNSIGNED), vector.type, 0, script, AMOUNT
      );
      Buffer.from(legacyDigest).reverse().toString('hex').should.equal(vector.legacy);

      const writer = new bitcore.encoding.BufferWriter();
      writer.writeVarintNum(script.toBuffer().length);
      writer.write(script.toBuffer());
      const witnessDigest = SighashWitness.sighash(
        new Transaction(P2WPKH_UNSIGNED), vector.type, 0, writer.toBuffer(), amountBuffer()
      );
      witnessDigest.toString('hex').should.equal(vector.witness);
    });
  }

  it('uses ForkID by default and keeps only the low byte in the signature', function() {
    const privateKey = new bitcore.PrivateKey('1'.padStart(64, '0'));
    const address = privateKey.toAddress('regtest');
    const transaction = new Transaction()
      .from({
        txId: '11'.repeat(32),
        outputIndex: 0,
        script: Script.buildPublicKeyHashOut(address).toHex(),
        satoshis: 100000
      })
      .to(address, 90000)
      .sign(privateKey);
    const txSignature = Signature.fromTxFormat(transaction.inputs[0].script.chunks[0].buf);
    txSignature.nhashtype.should.equal(0x41);
  });

  it('rejects missing ForkID and missing spent amounts', function() {
    const tx = new Transaction(P2PKH_UNSIGNED);
    const script = Script.fromHex(SCRIPT_CODE);
    (function() { Sighash.sighash(tx, Signature.SIGHASH_ALL, 0, script, AMOUNT); })
      .should.throw(/SIGHASH_FORKID/);
    (function() { Sighash.sighash(tx, 0x41, 0, script); })
      .should.throw(/spent output amount/);
  });

  it('honors an explicitly supplied zero spent amount during witness verification', function() {
    const privateKey = new bitcore.PrivateKey('2'.padStart(64, '0'));
    const witnessScript = Script.buildWitnessV0Out(privateKey.publicKey);
    const transaction = new Transaction()
      .from({
        txId: '33'.repeat(32),
        outputIndex: 0,
        script: witnessScript.toHex(),
        satoshis: 100000
      })
      .to(privateKey.toAddress('regtest'), 90000)
      .sign(privateKey);
    const signature = Signature.fromTxFormat(transaction.inputs[0].getWitnesses()[0]);
    const scriptCode = Script.buildPublicKeyHashOut(privateKey.toAddress('regtest'));

    transaction.checkEcdsaSignature(signature, privateKey.publicKey, 0, scriptCode, 100000).should.equal(true);
    transaction.checkEcdsaSignature(signature, privateKey.publicKey, 0, scriptCode, 0).should.equal(false);
    transaction.checkEcdsaSignature(signature, privateKey.publicKey, 0, scriptCode, 99999).should.equal(false);
    transaction.checkEcdsaSignature(signature, privateKey.publicKey, 0, scriptCode).should.equal(true);

    transaction.inputs[0].prevTxId[0] ^= 0xff;
    transaction.checkEcdsaSignature(signature, privateKey.publicKey, 0, scriptCode, 100000).should.equal(false);
  });

  it('rejects automatic and directly exported BTG Taproot signing and verification', function() {
    const privateKey = new bitcore.PrivateKey('3'.padStart(64, '0'));
    const taprootScript = Script.buildWitnessV1Out(privateKey.publicKey);
    const utxo = {
      txId: '44'.repeat(32),
      outputIndex: 0,
      script: taprootScript.toHex(),
      satoshis: 100000
    };
    const expected = /Taproot signing and verification are not qualified/;

    (function() { new Transaction().from(utxo); }).should.throw(expected);

    const TaprootInput = Transaction.Input.Taproot;
    const directInput = new TaprootInput();
    (function() { directInput.getSignatures(); }).should.throw(expected);
    (function() { directInput.getSighash(); }).should.throw(expected);
    (function() { directInput.isValidSignature(); }).should.throw(expected);
    (function() { directInput.addSignature(); }).should.throw(expected);
    (function() {
      new Transaction().checkSchnorrSignature(Buffer.alloc(64), Buffer.alloc(32), 0, Signature.Version.TAPROOT);
    }).should.throw(expected);
    (function() { Transaction.SighashSchnorr.sighash(); }).should.throw(expected);
    (function() { Transaction.SighashSchnorr.sign(); }).should.throw(expected);
    (function() { Transaction.SighashSchnorr.verify(); }).should.throw(expected);
  });
});
