// stress-test.mjs – Mesure de charge pour ProcuraFlow Service Factures
// Simule 50 puis 100 utilisateurs concurrents sur GET /api/factures et GET /api/health

import http from 'http';

const BASE = 'http://localhost:8084';

function httpGet(path) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const req = http.get(BASE + path, (res) => {
      let body = '';
      res.on('data', d => body += d);
      res.on('end', () => resolve({ status: res.statusCode, ms: Date.now() - t0, ok: res.statusCode < 400 }));
    });
    req.on('error', () => resolve({ status: 0, ms: Date.now() - t0, ok: false }));
    req.setTimeout(5000, () => { req.destroy(); resolve({ status: 0, ms: 5000, ok: false }); });
  });
}

function httpPost(path, body) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const data = JSON.stringify(body);
    const opts = {
      hostname: 'localhost', port: 8084, path,
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) }
    };
    const req = http.request(opts, (res) => {
      let b = '';
      res.on('data', d => b += d);
      res.on('end', () => resolve({ status: res.statusCode, ms: Date.now() - t0, ok: res.statusCode < 400 }));
    });
    req.on('error', () => resolve({ status: 0, ms: Date.now() - t0, ok: false }));
    req.setTimeout(5000, () => { req.destroy(); resolve({ status: 0, ms: 5000, ok: false }); });
    req.write(data);
    req.end();
  });
}

async function runBatch(concurrency, loops) {
  const results = [];
  const t0 = Date.now();

  for (let loop = 0; loop < loops; loop++) {
    // Each loop: concurrency users fire GET /api/health + GET /api/factures simultaneously
    const batch = [];
    for (let u = 0; u < concurrency; u++) {
      batch.push(httpGet('/api/health'));
      batch.push(httpGet('/api/factures'));
    }
    const batchResults = await Promise.all(batch);
    results.push(...batchResults);
  }

  const totalMs = Date.now() - t0;
  const times = results.map(r => r.ms);
  const errors = results.filter(r => !r.ok).length;
  const avg = Math.round(times.reduce((a, b) => a + b, 0) / times.length);
  const sorted = [...times].sort((a, b) => a - b);
  const p90 = sorted[Math.floor(sorted.length * 0.9)];
  const p95 = sorted[Math.floor(sorted.length * 0.95)];
  const min = sorted[0];
  const max = sorted[sorted.length - 1];
  const throughput = +(results.length / (totalMs / 1000)).toFixed(2);
  const errorPct = +((errors / results.length) * 100).toFixed(2);

  return { concurrency, loops, total: results.length, avg, min, max, p90, p95, throughput, errorPct, totalMs, errors };
}

async function main() {
  console.log('🚀 ProcuraFlow – Stress Test démarré');

  // Warmup
  await httpGet('/api/health');

  console.log('\n📊 Test 50 utilisateurs (10 loops)...');
  const r50 = await runBatch(50, 10);
  console.log(JSON.stringify(r50));

  console.log('\n📊 Test 100 utilisateurs (10 loops)...');
  const r100 = await runBatch(100, 10);
  console.log(JSON.stringify(r100));

  // Output final JSON for HTML report generation
  const output = { r50, r100, timestamp: new Date().toISOString() };
  console.log('\n__RESULTS__' + JSON.stringify(output) + '__END__');
}

main();

