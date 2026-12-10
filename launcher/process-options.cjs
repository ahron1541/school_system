const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const execute = promisify(execFile);
function quoteWindowsArgument(value) {
  return '"' + String(value).replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/g, '$1$1') + '"';
}
async function startHiddenWindowsProcess(executable, args, options) {
  const payload = Buffer.from(JSON.stringify({ executable, arguments: args.map(quoteWindowsArgument).join(' '), cwd: options.cwd, stdout: options.stdout, stderr: options.stderr }), 'utf8').toString('base64');
  const { stdout } = await execute('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'RemoteSigned', '-WindowStyle', 'Hidden', '-File', path.join(__dirname, 'Start-HiddenProcess.ps1'), '-Payload', payload], { windowsHide: true, timeout: 15000, env: options.env || process.env });
  const { pid } = JSON.parse(stdout);
  if (!Number.isInteger(pid) || pid <= 0) throw new Error('Windows did not return a valid background process.');
  return { pid, exitCode: null };
}
function backgroundOptions() {
  return { detached: true, windowsHide: true };
}
async function hideBackgroundConsole(pid) {
  if (process.platform !== 'win32') return;
  if (!Number.isInteger(pid) || pid <= 0) throw new Error('Invalid background process ID.');
  await execute('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'RemoteSigned', '-WindowStyle', 'Hidden', '-File', path.join(__dirname, 'Hide-Console.ps1'), '-ProcessId', String(pid)], { windowsHide: true, timeout: 10000 });
}
module.exports = { backgroundOptions, hideBackgroundConsole, startHiddenWindowsProcess, quoteWindowsArgument };
