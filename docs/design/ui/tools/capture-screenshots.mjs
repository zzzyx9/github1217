/**
 * 辰光 Agent · 原型页面截图脚本
 * 使用本机 Chrome Headless + DevTools Protocol（Node 内置 WebSocket / fetch，无第三方依赖）
 * 用法：node docs/design/ui/tools/capture-screenshots.mjs [页面文件名，可多个；不传则全量]
 */
import { spawn } from 'node:child_process';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import os from 'node:os';

const __dirname = dirname(fileURLToPath(import.meta.url));
const UI_DIR = resolve(__dirname, '..');
const PROTOTYPE_DIR = join(UI_DIR, 'prototype');
const OUT_DIR = join(UI_DIR, 'screenshots');

const CHROME_CANDIDATES = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
];

const PAGES = [
  ['login.html', '01-login'],
  ['index.html', '02-dashboard'],
  ['agents.html', '03-agents'],
  ['agent-create.html', '04-agent-create'],
  ['agent-detail.html', '05-agent-detail'],
  ['agent-test.html', '06-agent-test'],
  ['agent-versions.html', '07-agent-versions'],
  ['agent-monitor.html', '08-agent-monitor'],
  ['models.html', '09-models'],
  ['model-create.html', '10-model-create'],
  ['model-test.html', '11-model-test'],
  ['providers.html', '12-providers'],
  ['prompts.html', '13-prompts'],
  ['prompt-create.html', '14-prompt-create'],
  ['prompt-versions.html', '15-prompt-versions'],
  ['knowledge.html', '16-knowledge'],
  ['knowledge-create.html', '17-knowledge-create'],
  ['knowledge-detail.html', '18-knowledge-detail'],
  ['knowledge-documents.html', '19-knowledge-documents'],
  ['knowledge-segments.html', '20-knowledge-segments'],
  ['knowledge-test.html', '21-knowledge-test'],
  ['tools.html', '22-tools'],
  ['tool-create.html', '23-tool-create'],
  ['tool-detail.html', '24-tool-detail'],
  ['conversations.html', '25-conversations'],
  ['conversation-detail.html', '26-conversation-detail'],
  ['analytics-usage.html', '27-analytics-usage'],
  ['analytics-costs.html', '28-analytics-costs'],
  ['analytics-evaluation.html', '29-analytics-evaluation'],
  ['system-users.html', '30-system-users'],
  ['system-roles.html', '31-system-roles'],
  ['system-permissions.html', '32-system-permissions'],
  ['system-api-keys.html', '33-system-api-keys'],
  ['system-audit.html', '34-system-audit'],
  ['system-alerts.html', '35-system-alerts'],
  ['system-settings.html', '36-system-settings'],
  ['profile.html', '37-profile'],
  ['settings.html', '38-settings'],
  ['forbidden.html', '39-forbidden']
];

const VIEWPORT_WIDTH = 1440;
const MIN_HEIGHT = 900;
const MAX_HEIGHT = 2400;
const SCALE = 2;
const DEBUG_PORT = 9333;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function findChrome() {
  const found = CHROME_CANDIDATES.find((p) => existsSync(p));
  if (!found) throw new Error('未找到可用的 Chrome / Edge 可执行文件');
  return found;
}

async function waitForTarget() {
  for (let i = 0; i < 80; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`);
      const list = await res.json();
      const page = list.find((t) => t.type === 'page');
      if (page && page.webSocketDebuggerUrl) return page;
    } catch (e) { /* retry */ }
    await sleep(150);
  }
  throw new Error('无法连接 Chrome DevTools Protocol');
}

function createCdp(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let seq = 0;
  const pending = new Map();
  const events = [];
  const ready = new Promise((resolveReady, rejectReady) => {
    ws.addEventListener('open', () => resolveReady());
    ws.addEventListener('error', (e) => rejectReady(new Error('WebSocket 连接失败: ' + (e.message || ''))));
  });
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString('utf8'));
    if (msg.id && pending.has(msg.id)) {
      const { resolve: res, reject: rej } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) rej(new Error(msg.error.message || JSON.stringify(msg.error)));
      else res(msg.result);
    } else if (msg.method) {
      events.push(msg);
    }
  });
  return {
    ready,
    send(method, params = {}) {
      return new Promise((res, rej) => {
        const id = ++seq;
        pending.set(id, { resolve: res, reject: rej });
        ws.send(JSON.stringify({ id, method, params }));
      });
    },
    close() { try { ws.close(); } catch (e) { /* ignore */ } }
  };
}

async function main() {
  const filters = process.argv.slice(2);
  const targets = PAGES.filter(([file]) => !filters.length || filters.some((f) => file === f || file.startsWith(f)));
  if (!targets.length) {
    console.error('没有匹配的页面:', filters.join(', '));
    process.exit(1);
  }

  await mkdir(OUT_DIR, { recursive: true });
  let errorCount = 0;
  const chrome = findChrome();
  const profileDir = join(os.tmpdir(), 'cg-proto-chrome-' + Date.now());
  const proc = spawn(chrome, [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--no-first-run',
    '--no-default-browser-check',
    `--remote-debugging-port=${DEBUG_PORT}`,
    '--remote-allow-origins=*',
    `--user-data-dir=${profileDir}`,
    `--window-size=${VIEWPORT_WIDTH},${MIN_HEIGHT}`,
    'about:blank'
  ], { stdio: 'ignore' });

  try {
    const target = await waitForTarget();
    const cdp = createCdp(target.webSocketDebuggerUrl);
    await cdp.ready;
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    // 在页面脚本执行前注入错误收集器
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
      source: [
        'window.__protoErrors = [];',
        'window.addEventListener("error", function (e) {',
        '  window.__protoErrors.push(String(e.message || e.error || "unknown error"));',
        '});',
        'window.addEventListener("unhandledrejection", function (e) {',
        '  window.__protoErrors.push("unhandled rejection: " + String(e.reason));',
        '});'
      ].join('\n')
    });
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: VIEWPORT_WIDTH, height: MIN_HEIGHT, deviceScaleFactor: SCALE, mobile: false
    });

    for (const [file, name] of targets) {
      // 每页开始前重置视口高度，否则上一页撑高后的 document 高度会成为本页的测量下限
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: VIEWPORT_WIDTH, height: MIN_HEIGHT, deviceScaleFactor: SCALE, mobile: false
      });
      const url = pathToFileURL(join(PROTOTYPE_DIR, file)).href;
      await cdp.send('Page.navigate', { url });
      for (let i = 0; i < 60; i++) {
        const r = await cdp.send('Runtime.evaluate', { expression: 'document.readyState', returnByValue: true });
        if (r.result && r.result.value === 'complete') break;
        await sleep(100);
      }
      await sleep(500);
      // 等待字体与图表渲染完成
      await cdp.send('Runtime.evaluate', { expression: 'document.fonts && document.fonts.ready ? document.fonts.ready.then(() => true) : true', awaitPromise: true });
      await sleep(250);

      // 收集页面运行期错误，避免渲染异常被静默截图
      const errRes = await cdp.send('Runtime.evaluate', {
        expression: 'JSON.stringify(window.__protoErrors || [])',
        returnByValue: true
      });
      const pageErrors = JSON.parse(errRes.result.value || '[]');
      if (pageErrors.length) {
        console.warn(`  ! ${file} 存在脚本错误: ${pageErrors.join(' | ')}`);
        errorCount += pageErrors.length;
      }

      const sizeRes = await cdp.send('Runtime.evaluate', {
        expression: 'Math.ceil(Math.max(document.documentElement.scrollHeight, document.body.scrollHeight, window.innerHeight))',
        returnByValue: true
      });
      const rawHeight = Number(sizeRes.result.value) || MIN_HEIGHT;
      const height = Math.max(MIN_HEIGHT, Math.min(MAX_HEIGHT, rawHeight));
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: VIEWPORT_WIDTH, height, deviceScaleFactor: SCALE, mobile: false
      });
      await sleep(450);

      const shot = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true });
      const outPath = join(OUT_DIR, `${name}.png`);
      await writeFile(outPath, Buffer.from(shot.data, 'base64'));
      console.log(`✓ ${name}.png (${VIEWPORT_WIDTH}x${height} → ${VIEWPORT_WIDTH * SCALE}x${height * SCALE})\t${file}`);
    }
    cdp.close();
    console.log(errorCount ? `\n完成：共 ${targets.length} 页，发现 ${errorCount} 处脚本错误` : `\n完成：共 ${targets.length} 页，无脚本错误`);
    if (errorCount) process.exitCode = 2;
  } finally {
    proc.kill();
    await sleep(300);
    await rm(profileDir, { recursive: true, force: true }).catch(() => {});
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
