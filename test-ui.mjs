import { chromium } from 'playwright';
import { mkdirSync } from 'fs';

const OUT = 'C:/Workspace/repos/guitar-tuner/screenshots';
mkdirSync(OUT, { recursive: true });

// Try system Edge or Chrome (these support media APIs in headless mode)
const browser = await chromium.launch({
    channel: 'msedge',
    headless: true,
    args: [
        '--use-fake-ui-for-media-stream',
        '--use-fake-device-for-media-stream',
        '--allow-file-access-from-files',
    ],
});

const ctx = await browser.newContext({ permissions: ['microphone'] });
const page = await ctx.newPage();
page.on('console', m => console.log('[browser]', m.type(), m.text()));
page.on('pageerror', e => console.error('[pageerror]', e));

// Inject a mock that returns a 440 Hz oscillator stream so we can test pitch detection
await page.addInitScript(() => {
    const _gum = navigator.mediaDevices?.getUserMedia?.bind(navigator.mediaDevices);
    navigator.mediaDevices = navigator.mediaDevices || {};
    navigator.mediaDevices.getUserMedia = async (constraints) => {
        if (!constraints?.audio) return _gum ? _gum(constraints) : Promise.reject(new Error('no audio'));
        // Create a 440 Hz (A4) oscillator stream
        const ac  = new AudioContext();
        const osc = ac.createOscillator();
        osc.type = 'sawtooth';     // richer harmonics, closer to a guitar string
        osc.frequency.value = 440; // A4
        const dest = ac.createMediaStreamDestination();
        osc.connect(dest);
        osc.start();
        console.log('[mock] returning 440 Hz sawtooth stream');
        return dest.stream;
    };
    window.__mockFreq = (hz) => {
        // Allows changing the frequency mid-test
        window.__oscCtx?.close();
    };
});

await page.goto('http://localhost:8765/', { waitUntil: 'load' });
await page.screenshot({ path: `${OUT}/01-idle.png`, fullPage: true });
console.log('Shot 1: idle');

// Start the tuner
await page.click('#start-btn');
await page.waitForTimeout(2500); // let the pitch detection settle

await page.screenshot({ path: `${OUT}/02-listening.png`, fullPage: true });

const note   = await page.textContent('#note-name');
const freq   = await page.textContent('#freq-display');
const cents  = await page.textContent('#cents-display');
const status = await page.textContent('#status');
const btn    = await page.textContent('#start-btn');

console.log('Status :', status);
console.log('Button :', btn);
console.log('Note   :', note);
console.log('Freq   :', freq);
console.log('Cents  :', cents);

// Stop
await page.click('#start-btn');
await page.waitForTimeout(400);
await page.screenshot({ path: `${OUT}/03-stopped.png`, fullPage: true });
console.log('Shot 3: stopped');

await browser.close();
console.log('\nScreenshots saved to', OUT);
