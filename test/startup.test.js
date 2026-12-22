process.env.NODE_ENV = 'test';

const { execFile, spawn } = require('child_process');
const net = require('net');
const path = require('path');
const { assert } = require('chai');

const config = require('../config/env');

const entry = path.join(__dirname, '..', 'index.js');

// The child runs index.js, which reads .env; variables set here win over the file, so the
// run does not depend on one.
const childEnv = (extra) => ({
  ...process.env,
  NODE_ENV: 'test',
  DB_HOST: config.mysql.host,
  DB_PORT: String(config.mysql.port),
  DB_NAME: config.mysql.database,
  DB_USER: config.mysql.username,
  DB_PASSWORD: config.mysql.password,
  ...extra,
});

const run = (extra) => new Promise((resolve) => {
  execFile(process.execPath, [entry], { env: childEnv(extra), timeout: 15000 }, (error, stdout, stderr) => {
    resolve({ code: error ? error.code : 0, stdout, stderr });
  });
});

const listenOnFreePort = () => new Promise((resolve) => {
  const server = net.createServer();
  server.listen(0, () => resolve(server));
});

const close = (server) => new Promise((resolve) => { server.close(resolve); });

describe('Startup', function startup() {
  this.timeout(20000);

  const assertOneLineFailure = ({ code, stderr }, pattern) => {
    assert.equal(code, 1);
    assert.lengthOf(stderr.trim().split('\n'), 1, stderr);
    assert.match(stderr, pattern);
  };

  it('exits with one line when the database refuses the connection', async () => {
    const result = await run({ DB_HOST: '127.0.0.1', DB_PORT: '1' });

    assertOneLineFailure(result, /^Unable to start: connect ECONNREFUSED 127\.0\.0\.1:1\n$/);
  });

  it('names the address when a host name resolves to several', async () => {
    const result = await run({ DB_HOST: 'localhost', DB_PORT: '1' });

    assertOneLineFailure(result, /^Unable to start: connect ECONNREFUSED \S+:1\n$/);
  });

  it('exits with one line when the port is taken', async () => {
    const blocker = await listenOnFreePort();

    try {
      const result = await run({ PORT: String(blocker.address().port) });

      assertOneLineFailure(result, /^Unable to start: .*EADDRINUSE/);
    } finally {
      await close(blocker);
    }
  });

  it('prepares the schema, listens and answers', async () => {
    const probe = await listenOnFreePort();
    const { port } = probe.address();
    await close(probe);

    const child = spawn(process.execPath, [entry], {
      env: childEnv({ PORT: String(port) }),
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    try {
      await new Promise((resolve, reject) => {
        child.stdout.on('data', (chunk) => {
          if (String(chunk).includes('running')) {
            resolve();
          }
        });
        child.on('exit', (code) => reject(new Error(`index.js exited with code ${code}`)));
      });

      const res = await fetch(`http://127.0.0.1:${port}/api-status`);

      assert.deepEqual(await res.json(), { status: 'ok' });
    } finally {
      child.kill();
    }
  });
});
