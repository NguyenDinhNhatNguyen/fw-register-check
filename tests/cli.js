// CLI spec: write the sample SoC to a temp folder, run each command, check output and exit code.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const {spawnSync} = require('child_process');
require('../site/js/samples.js');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'frc-'));
const put = (sub, list) => { fs.mkdirSync(path.join(dir, sub), {recursive: true}); for (const f of list) fs.writeFileSync(path.join(dir, sub, f.name), f.text); };
put('v1', SAMPLES.old); put('v2', SAMPLES.new); put('app/tests', SAMPLES.app); put('logs', [...SAMPLES.logA, ...SAMPLES.logB]);
fs.writeFileSync(path.join(dir, 'app', 'notes.txt'), 'IPX_NOT_C_CODE');
const run = (...args) => spawnSync(process.execPath, [path.join(__dirname, '..', 'cli.js'), ...args], {cwd: dir, encoding: 'utf8'});

let r = run('diff', '--old', 'v1', '--new', 'v2', '--app', 'app');
assert.equal(r.status, 1, 'removed macros used by the app fail the run');
assert.match(r.stdout, /TIMER0_BASE\s+removed/);
assert.match(r.stdout, /app[\\/]tests[\\/]t02_uart\.c:8\b/, 'folders are read recursively, paths printed as given');
assert.match(r.stdout, /UART_BAUD_DIV\s+text/);
assert.ok(!/notes\.txt/.test(r.stdout), 'only .c and .h files are read from a folder');

r = run('diff', '--old', 'v1', '--new', 'v1');
assert.equal(r.status, 0);
assert.match(r.stdout, /no change/i);

r = run('check', '--hdr', 'v1/gpio_regs.h', 'v1/uart_regs.h', 'v1/timer_regs.h', 'v1/soc_map.h', '--app', 'app');
assert.equal(r.status, 1);
for (const want of ['t01_gpio.c:16  rmw-w1c', 't02_uart.c:10  unknown', 't02_uart.c:19  wo-read', 't02_uart.c:22  ro-write', 't03_timer.c:9  ro-write', 't03_timer.c:12  rmw-w1c', 't02_uart.c:15  read-clears'])
  assert.ok(r.stdout.includes(want), 'missing ' + want + '\n' + r.stdout);

r = run('runs', 'logs/build_a.log', 'logs/build_b.log');
assert.equal(r.status, 1, 'a step that broke fails the run');
assert.match(r.stdout, /T01\.1\s+broke/);
assert.match(r.stdout, /T01\.3\s+fixed/);
assert.ok(!/T01\.2/.test(r.stdout), 'unchanged steps are not printed');

r = run('runs', 'logs/build_a.log');
assert.equal(r.status, 1);
assert.match(r.stdout, /3 of 6 steps fail/);

fs.writeFileSync(path.join(dir, 'ok.log'), 'case=7 verdict=OK\ncase=8 verdict=OK');
r = run('runs', 'ok.log', '--re', 'case=(?<step>\\d+) verdict=(?<result>\\w+)');
assert.equal(r.status, 0, r.stdout + r.stderr);

r = run('runs', 'ok.log', '--re', 'case=(bad');
assert.equal(r.status, 2, 'a bad pattern is a usage error');
r = run('check', '--hdr', 'missing.h', '--app', 'app');
assert.equal(r.status, 2, 'a missing file is a usage error');
assert.match(r.stderr, /missing\.h/);
r = run();
assert.equal(r.status, 2);
assert.match(r.stdout + r.stderr, /usage/i);

fs.rmSync(dir, {recursive: true, force: true});
console.log('cli tests passed');
