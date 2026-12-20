'use strict';

const BufferList = require('bl/BufferList');

class Buffers extends BufferList {
  push(buffer) {
    this.append(buffer);
    return this.length;
  }

  skip(bytes) {
    this.consume(bytes);
  }
}

module.exports = Buffers;

