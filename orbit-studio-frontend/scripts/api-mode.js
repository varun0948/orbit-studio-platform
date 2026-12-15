import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const [database, command, ...args] = process.argv.slice(2);
const targets = { postgres: 'http://localhost:5000', mongodb: 'http://localhost:5001' };
if (!targets[database] || !['dev', 'preview'].includes(command)) {
    console.error('Choose postgres or mongodb, followed by dev or preview.');
    process.exitCode = 1;
} else {
    console.log(`Orbit Studio ${command}: ${database} API at ${targets[database]}`);
    const child = spawn(process.execPath, [fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url)),
        ...(command === 'preview' ? ['preview'] : []), ...args], {
        stdio: 'inherit', env: { ...process.env, ORBIT_STUDIO_API_TARGET: targets[database] }, windowsHide: true,
    });
    for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { child.kill(signal); });
    child.on('error', error => { console.error('Vite could not start:', error.message); process.exitCode = 1; });
    child.on('exit', code => { process.exitCode = code ?? 0; });
}
