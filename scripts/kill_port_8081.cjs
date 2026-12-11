const { execSync } = require('child_process');

try {
  const output = execSync('netstat -ano | findstr :8081', { encoding: 'utf8' });
  const lines = output.trim().split('\n');
  const pids = new Set();
  for (const line of lines) {
    const parts = line.trim().split(/\s+/);
    const pid = parts[parts.length - 1];
    if (pid && !isNaN(parseInt(pid, 10)) && parseInt(pid, 10) > 0) {
      pids.add(parseInt(pid, 10));
    }
  }
  for (const pid of pids) {
    try {
      console.log(`Killing PID ${pid}...`);
      execSync(`taskkill /F /PID ${pid}`);
    } catch (e) {
      console.log(`Failed to kill ${pid}:`, e.message);
    }
  }
  console.log('Port 8081 freed.');
} catch (e) {
  console.log('No process found on port 8081 or already clean.');
}
