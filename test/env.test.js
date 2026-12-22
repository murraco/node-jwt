const fs = require('fs');
const os = require('os');
const path = require('path');
const { assert } = require('chai');

const loadEnv = require('../config/load-env');

describe('loadEnv', () => {
  let dir;
  let file;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'node-jwt-env-'));
    file = path.join(dir, '.env');
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
    delete process.env.NODE_JWT_TEST_FROM_FILE;
    delete process.env.NODE_JWT_TEST_ALREADY_SET;
  });

  it('copies the values of the file into process.env', () => {
    fs.writeFileSync(file, 'NODE_JWT_TEST_FROM_FILE=from-file\n');

    loadEnv(file);

    assert.equal(process.env.NODE_JWT_TEST_FROM_FILE, 'from-file');
  });

  it('keeps a variable that is already set in the environment', () => {
    process.env.NODE_JWT_TEST_ALREADY_SET = 'from-shell';
    fs.writeFileSync(file, 'NODE_JWT_TEST_ALREADY_SET=from-file\n');

    loadEnv(file);

    assert.equal(process.env.NODE_JWT_TEST_ALREADY_SET, 'from-shell');
  });

  it('does nothing when the file does not exist', () => {
    assert.doesNotThrow(() => loadEnv(path.join(dir, 'missing.env')));
  });
});

describe('index.js', () => {
  it('loads .env before the app reads its environment config', () => {
    const source = fs.readFileSync(path.join(__dirname, '..', 'index.js'), 'utf8');
    const loadCall = source.indexOf("require('./config/load-env')()");
    const appRequire = source.indexOf("require('./config/express')");

    assert.isAtLeast(loadCall, 0, 'index.js must call load-env');
    assert.isBelow(loadCall, appRequire);
  });
});
