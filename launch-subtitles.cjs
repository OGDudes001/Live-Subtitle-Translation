const { spawn } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const { existsSync, readFileSync } = require('node:fs');
const { createServer } = require('node:http');
const { join } = require('node:path');
const { createInterface } = require('node:readline');

const host = '127.0.0.1';
const port = 8765;
const token = randomBytes(32).toString('hex');
const page = readFileSync(join(__dirname, 'index.html'), 'utf8').replace(
    '</head>', `<meta name="caption-overlay" content="${token}">\n</head>`
);
const overlay = spawn('powershell.exe', [
    '-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass',
    '-File', join(__dirname, 'caption-overlay.ps1')
], { windowsHide: true, stdio: ['pipe', 'pipe', 'inherit'] });

let ready = false;
let lastSequence = 0;
overlay.stdin.on('error', error => console.error(error.message));
overlay.on('error', error => {
    console.error(`Could not start the overlay: ${error.message}`);
    process.exitCode = 1;
});
overlay.on('exit', code => {
    ready = false;
    if (code) console.error(`Windows overlay exited with code ${code}.`);
    server.close();
});

const server = createServer(async (request, response) => {
    const origin = `http://${host}:${server.address().port}`;
    if (request.headers.host !== origin.slice(7)) {
        response.writeHead(403).end();
        return;
    }
    if (request.method === 'GET' && request.url === '/') {
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }).end(page);
        return;
    }
    if (request.method !== 'POST' || request.url !== '/overlay') {
        response.writeHead(404).end();
        return;
    }
    if (request.headers.origin !== origin || request.headers['x-caption-token'] !== token) {
        response.writeHead(403).end();
        return;
    }
    if (!ready || !overlay.stdin.writable) {
        response.writeHead(503).end();
        return;
    }
    const length = Number(request.headers['content-length']);
    if (!Number.isSafeInteger(length) || length < 1 || length > 16384) {
        response.writeHead(413).end();
        return;
    }
    let payload;
    try {
        request.setEncoding('utf8');
        let body = '';
        for await (const chunk of request) body += chunk;
        payload = JSON.parse(body);
        if (!payload || typeof payload.enabled !== 'boolean' ||
            typeof payload.text !== 'string' || !Number.isSafeInteger(payload.sequence)) {
            throw new Error('Invalid caption update');
        }
    } catch {
        response.writeHead(400).end();
        return;
    }
    if (payload.sequence > lastSequence) {
        lastSequence = payload.sequence;
        const text = payload.enabled ? payload.text.slice(0, 2000) : '';
        overlay.stdin.write(JSON.stringify({ text }) + '\n');
    }
    response.writeHead(204).end();
});

createInterface({ input: overlay.stdout }).once('line', line => {
    if (line.trim() !== 'ready') return;
    ready = true;
    server.listen(port, host, () => {
        const url = `http://${host}:${server.address().port}/`;
        console.log(`Open in Chrome: ${url}\nKeep this launcher open while using floating captions.`);
        if (!process.argv.includes('--no-browser')) {
            const chrome = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA]
                .filter(Boolean)
                .map(folder => join(folder, 'Google', 'Chrome', 'Application', 'chrome.exe'))
                .find(existsSync);
            const browser = chrome
                ? spawn(chrome, [url], { stdio: 'ignore' })
                : spawn('powershell.exe', ['-NoProfile', '-Command', `Start-Process '${url}'`], {
                    windowsHide: true, stdio: 'ignore'
                });
            browser.on('error', () => console.error('Open the printed URL manually.'));
            browser.unref();
        }
    });
});

server.on('error', error => {
    console.error(`Could not start the local caption page: ${error.message}`);
    overlay.stdin.end();
    process.exitCode = 1;
});

process.on('SIGINT', () => {
    overlay.stdin.end();
    server.close();
});
