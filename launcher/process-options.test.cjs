const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { backgroundOptions } = require('./process-options.cjs');
const execute = promisify(execFile);

test('Windows background startup retains a hidden inheritable console', { skip: process.platform !== 'win32' }, async () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const { startHiddenWindowsProcess } = require('./process-options.cjs');
  const directory = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'tapat-console-'));
  let child;
  try {
    child = await startHiddenWindowsProcess(process.execPath, ['-e', 'setTimeout(()=>{},30000)'], {
      cwd: directory, stdout: path.join(directory, 'stdout.log'), stderr: path.join(directory, 'stderr.log'),
    });
    assert.doesNotThrow(() => process.kill(child.pid, 0));
    const result = await execute('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'RemoteSigned', '-File', path.join(__dirname, 'Hide-Console.ps1'), '-ProcessId', String(child.pid), '-InspectOnly'], { windowsHide: true, timeout: 10000 });
    assert.deepEqual(JSON.parse(result.stdout), { hasConsole: true, visible: false });
  } finally {
    if (child) {
      try { process.kill(child.pid); } catch (error) { if (error.code !== 'ESRCH') throw error; }
    }
  }
});

test('background startup preserves independent process lifetime', () => {
  assert.deepEqual(backgroundOptions('win32'), { detached: true, windowsHide: true });
  assert.deepEqual(backgroundOptions('linux'), { detached: true, windowsHide: true });
});

test('background child survives launcher exit and has no visible Windows main window', async () => {
  const optionsPath = require.resolve('./process-options.cjs');
  const parent = `
    const {spawn}=require('node:child_process');
    const {backgroundOptions,hideBackgroundConsole}=require(${JSON.stringify(optionsPath)});
    const child=spawn(process.execPath,['-e','setTimeout(()=>{},30000)'],{...backgroundOptions(),stdio:'ignore'});
    child.on('error',()=>process.exit(1));
    child.on('spawn',async()=>{try{await hideBackgroundConsole(child.pid);console.log(child.pid);child.unref();}catch(error){child.kill();console.error(error.message);process.exitCode=1;}});
  `;
  const { stdout } = await execute(process.execPath, ['-e', parent], { windowsHide: true, timeout: 15000 });
  const pid = Number(stdout.trim());
  assert.ok(Number.isInteger(pid) && pid > 0);
  try {
    assert.doesNotThrow(() => process.kill(pid, 0), 'Child must survive its launcher exiting');
    if (process.platform === 'win32') {
      const result = await execute('powershell.exe', ['-NoProfile', '-Command', `(Get-Process -Id ${pid}).MainWindowHandle.ToInt64()`], { windowsHide: true, timeout: 8000 });
      assert.equal(result.stdout.trim(), '0');
    }
  } finally {
    // Only this isolated, newly-created test child is stopped, never the app/database.
    try { process.kill(pid); } catch (error) { if (error.code !== 'ESRCH') throw error; }
  }
});
