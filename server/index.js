import { createApp } from './app.js';
import { loadData } from './services/data.js';

try {
  const data = await loadData();
  const server = createApp(data).listen(3001, '127.0.0.1', () => {
    console.log(`ServicePulse API: http://127.0.0.1:3001 (${data.records.length} retained records)`);
  });
  server.on('error', error => { console.error(`Server failed: ${error.message}`); process.exit(1); });
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(() => process.exit(0)));
} catch (error) {
  console.error(`Cannot load data/service-usage.json: ${error.message}`);
  process.exit(1);
}
