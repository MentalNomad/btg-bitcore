'use strict';

var chai = require('chai');
var should = chai.should();
var Buffers = require('../lib/buffers');

describe('Buffers', function() {

  var buffs = function buffs() {
    var b = new Buffers();
    b.push(Buffer.from('0123', 'hex'));
    b.push(Buffer.from('4567', 'hex'));
    b.push(Buffer.from('89ab', 'hex'));
    b.push(Buffer.from('cdef', 'hex'));
    return b;
  };

  it('set buffers to empty if "i" is greater than the total length', function() {
    var b = buffs();
    b.length.should.equal(8);
    b.skip(100);
    b.slice().length.should.equal(0);
    b.length.should.equal(0);
  });

  it('set buffers to empty if "i" is equal than the total length', function() {
    var b = buffs();
    b.length.should.equal(8);
    b.skip(8);
    b.slice().length.should.equal(0);
    b.length.should.equal(0);
  });

  it('do not skip if "i" is zero', function() {
    var b = buffs();
    b.skip(0);
    b.length.should.equal(8);
  });

  it('remove part of the first buffer', function() {
    var b = buffs();
    b.skip(1);
    b.length.should.equal(7);
    b.slice().toString('hex').should.equal('23456789abcdef');
  });

  it('remove the first three buffers', function() {
    var b = buffs();
    b.skip(6);
    b.length.should.equal(2);
    b.slice().toString('hex').should.equal('cdef');
  });

  it('remove part of the fourth buffer', function() {
    var b = buffs();
    b.skip(7);
    b.length.should.equal(1);
    b.slice().toString('hex').should.equal('ef');
  });

});
