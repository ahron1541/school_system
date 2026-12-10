const { createApp } = require('./app/app');
const { readEnv } = require('./shared/config/env');
const { diagnostics } = require('./shared/diagnostics');

// Observe fatal errors without suppressing Node's normal nonzero exit.
process.on('uncaughtExceptionMonitor', (error) => diagnostics.record('PROCESS_FATAL', { code: error.code }));

async function start(){try {
  const config = readEnv();
  const app = createApp(config);
  try { await require('./features/violations/entry-restrictions').assertEnforcementReady(app.locals.db,config); }
  catch(error){await app.locals.db.close();throw error;}
  const server = app.listen(config.port, config.host, () => {
    diagnostics.record('SERVER_STARTED');
    if (!config.secureCookies) console.warn('[SECURITY] HTTP-compatible cookies enabled. Configure trusted browser HTTPS before enabling COOKIE_SECURE.');
    console.log(`[SERVER] Listening on http://${config.host}:${config.port}`);
    console.log('[SERVER] Staff access requires sign-in. Records are stored in local PostgreSQL.');
  });
  server.on('error', (error) => {
    diagnostics.record('SERVER_LISTEN_FAILED', { code: error.code });
    console.error(error.code === 'EADDRINUSE' ? '[SERVER] Port in use. Choose another PORT in .env.' : '[SERVER] Could not start server. Check HOST and PORT.');
    process.exitCode = 1;
  });
  function shutdown() {
    diagnostics.record('SERVER_STOP_REQUESTED');
    server.close(async () => { await app.locals.db.close(); process.exit(0); });
    setTimeout(() => process.exit(1), 5000).unref();
  }
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
} catch (error) {
  diagnostics.record('SERVER_START_FAILED', { code: error.code });
  console.error(`[CONFIG] ${error.message}`);
  process.exitCode = 1;
}}
start();
