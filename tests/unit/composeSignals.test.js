import { describe, it } from 'vitest';
import assert from 'assert';
import { AbortController as PolyfillAbortController } from 'abortcontroller-polyfill/dist/cjs-ponyfill.js';
import composeSignals from '../../lib/helpers/composeSignals.js';

describe('helpers::composeSignals', () => {
  const runIfAbortController = typeof AbortController === 'function' ? it : it.skip;

  runIfAbortController('should abort when any of the signals abort', () => {
    let called;

    const controllerA = new AbortController();
    const controllerB = new AbortController();

    const signal = composeSignals([controllerA.signal, controllerB.signal]);

    signal.addEventListener('abort', () => {
      called = true;
    });

    controllerA.abort(new Error('test'));

    assert.ok(called);
  });

  runIfAbortController('should abort on timeout', async () => {
    const signal = composeSignals([], 100);

    await new Promise((resolve) => {
      signal.addEventListener('abort', resolve);
    });

    assert.match(String(signal.reason), /timeout of 100ms exceeded/);
  });

  it('should return undefined if signals and timeout are not provided', () => {
    const signal = composeSignals([]);

    assert.strictEqual(signal, undefined);
  });

  runIfAbortController('ignores a shared unsubscribe member during signal cleanup', async () => {
    const controller = new PolyfillAbortController();
    let calls = 0;
    Object.defineProperty(Object.prototype, 'unsubscribe', {
      configurable: true,
      writable: true,
      value: function () {
        calls++;
      },
    });
    try {
      const signal = composeSignals([controller.signal]);
      signal.unsubscribe();
      await new Promise((resolve) => {
        setImmediate(resolve);
      });
      assert.strictEqual(calls, 0);
      controller.abort();
      assert.strictEqual(signal.aborted, false);
    } finally {
      delete Object.prototype.unsubscribe;
    }
  });

  runIfAbortController('does not crash on a non-callable polluted unsubscribe member', async () => {
    const controller = new PolyfillAbortController();
    Object.defineProperty(Object.prototype, 'unsubscribe', {
      configurable: true,
      writable: true,
      value: 'polluted',
    });
    try {
      const signal = composeSignals([controller.signal]);
      assert.doesNotThrow(() => controller.abort());
      await new Promise((resolve) => {
        setImmediate(resolve);
      });
      assert.strictEqual(signal.aborted, true);
    } finally {
      delete Object.prototype.unsubscribe;
    }
  });

  runIfAbortController('retains an explicitly supplied signal cleanup method', async () => {
    const controller = new PolyfillAbortController();
    let calls = 0;
    controller.signal.unsubscribe = function (listener) {
      calls++;
      this.removeEventListener('abort', listener);
    };
    const signal = composeSignals([controller.signal]);
    signal.unsubscribe();
    signal.unsubscribe();
    await new Promise((resolve) => {
      setImmediate(resolve);
    });
    assert.strictEqual(calls, 1);
  });
});
