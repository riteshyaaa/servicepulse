import { createApp } from './app.js';
import { loadData } from './services/data.js';

try {
  const data = await loadData();
  const port = Number(process.env.PORT) || 3001;
  const server = createApp(data).listen(port, '0.0.0.0', () => {
    console.log(`ServicePulse API listening on port ${port} (${data.records.length} retained records)`);
  });
  server.on('error', error => { console.error(`Server failed: ${error.message}`); process.exit(1); });
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(() => process.exit(0)));
} catch (error) {
  console.error(`Cannot load data/service-usage.json: ${error.message}`);
  process.exit(1);
}
