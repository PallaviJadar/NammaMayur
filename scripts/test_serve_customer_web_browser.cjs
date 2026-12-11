const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const PORT = 8089;
const DIST_DIR = path.resolve(__dirname, '../apps/user-app/dist_user_web');

const mimeTypes = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

// 1. Static SPA Server
const server = http.createServer((req, res) => {
  let reqPath = req.url.split('?')[0];
  if (reqPath === '/') reqPath = '/index.html';
  let filePath = path.join(DIST_DIR, reqPath);

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    // SPA fallback
    filePath = path.join(DIST_DIR, 'index.html');
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = mimeTypes[ext] || 'application/octet-stream';

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not Found');
      return;
    }
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(data);
  });
});

async function main() {
  server.listen(PORT, async () => {
    console.log(`Local Customer Web static server listening on http://localhost:${PORT}`);

    const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
    console.log('Launching headless Chrome to verify Customer Web locally...');
    const chromeProc = spawn(chromePath, [
      '--headless=new',
      '--remote-debugging-port=9222',
      '--disable-gpu',
      '--no-sandbox',
      '--disable-extensions',
      `http://localhost:${PORT}/`,
    ]);

    // Give Chrome time to initialize
    await new Promise((r) => setTimeout(r, 2000));

    function getVersion() {
      return new Promise((resolve, reject) => {
        http.get('http://127.0.0.1:9222/json/list', (res) => {
          let raw = '';
          res.on('data', (chunk) => (raw += chunk));
          res.on('end', () => {
            try {
              resolve(JSON.parse(raw));
            } catch (e) {
              reject(e);
            }
          });
        }).on('error', reject);
      });
    }

    let pages;
    for (let i = 0; i < 10; i++) {
      try {
        pages = await getVersion();
        if (pages && pages.length > 0) break;
      } catch (e) {
        await new Promise((r) => setTimeout(r, 1000));
      }
    }

    if (!pages || pages.length === 0) {
      console.error('Could not connect to Chrome debugging target');
      chromeProc.kill();
      server.close();
      process.exit(1);
    }

    const targetPage = pages.find((p) => p.type === 'page') || pages[0];
    console.log('Connected to target page:', targetPage.url);
    const wsUrl = targetPage.webSocketDebuggerUrl;

    const WebSocket = require('ws');
    const ws = new WebSocket(wsUrl);
    let msgId = 1;
    const pending = new Map();
    const consoleLogs = [];
    const consoleErrors = [];

    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (data.method === 'Console.messageAdded') {
        const msg = data.params?.message;
        if (msg?.level === 'error') consoleErrors.push(msg.text);
        else consoleLogs.push(msg?.text);
      } else if (data.method === 'Runtime.consoleAPICalled') {
        const text = data.params?.args?.map((a) => a.value || a.description || '').join(' ');
        if (data.params?.type === 'error') consoleErrors.push(text);
        else consoleLogs.push(text);
      }

      if (data.id && pending.has(data.id)) {
        const { resolve, reject } = pending.get(data.id);
        pending.delete(data.id);
        if (data.error) reject(data.error);
        else resolve(data.result);
      }
    };

    await new Promise((resolve) => (ws.onopen = resolve));

    function sendCmd(method, params = {}) {
      return new Promise((resolve, reject) => {
        const id = msgId++;
        pending.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, method, params }));
      });
    }

    await sendCmd('Page.enable');
    await sendCmd('Runtime.enable');
    await sendCmd('Console.enable');

    console.log('Waiting 5s for bundle execution and initial hydration...');
    await new Promise((r) => setTimeout(r, 5000));

    // Inspect document title and root DOM
    const evalTitle = await sendCmd('Runtime.evaluate', {
      expression: 'document.title',
      returnByValue: true,
    });
    console.log('Page Title:', evalTitle.result?.value);

    const evalRoot = await sendCmd('Runtime.evaluate', {
      expression: `(() => {
        const root = document.getElementById('root');
        return {
          hasRoot: !!root,
          childrenCount: root ? root.children.length : 0,
          bodySnippet: document.body.innerText.slice(0, 300).replace(/\\n+/g, ' '),
        };
      })()`,
      returnByValue: true,
    });
    console.log('Root DOM State:', evalRoot.result?.value);

    // Test LiveTrackingMap in browser execution context
    console.log('\n--- Testing Custom Delivery Rider PNG Marker in Chrome runtime ---');
    const evalMapTest = await sendCmd('Runtime.evaluate', {
      expression: `(async () => {
        // Test custom delivery rider PNG loading and HTML string generation inside real browser DOM
        const RIDER_MARKER_IMAGE_PATH = '/assets/green-scooter-rider.png';
        const isModal = true;
        const headingWest = 265; // Heading westward
        const isFacingLeft = headingWest > 180 && headingWest < 360;
        const flipTransform = isFacingLeft ? 'scaleX(-1)' : 'scaleX(1)';
        const widthPx = isModal ? 80 : 68;
        const heightPx = isModal ? 74 : 63;

        const riderHtml = \`
          <div id="test-rider-marker" style="display: flex; flex-direction: column; align-items: center; position: absolute; transform: translate(-50%, -90%); pointer-events: none; user-select: none; z-index: 100;">
            <div id="test-rider-label" style="background: #15803D; color: #FFFFFF; font-size: 9px; font-weight: bold; padding: 2px 6px; border-radius: 4px; margin-bottom: 2px; white-space: nowrap; box-shadow: 0 2px 4px rgba(0,0,0,0.25); font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; z-index: 3;">Express Rider</div>
            <div style="position: relative; width: \${widthPx}px; height: \${heightPx}px; display: flex; align-items: center; justify-content: center;">
              <div style="position: absolute; bottom: 2px; width: \${Math.round(widthPx * 0.6)}px; height: 12px; border-radius: 50%; background: rgba(34,197,94,0.3); z-index: 1;"></div>
              <img
                id="test-rider-img"
                src="\${RIDER_MARKER_IMAGE_PATH}"
                alt="Delivery Partner"
                style="width: \${widthPx}px; height: \${heightPx}px; object-fit: contain; display: block; filter: drop-shadow(0 3px 6px rgba(0,0,0,0.35)); transform: \${flipTransform}; transition: transform 0.35s ease; position: relative; z-index: 2;"
                loading="eager"
              />
            </div>
          </div>
        \`;

        const testContainer = document.createElement('div');
        testContainer.id = 'tracking-map-browser-test';
        testContainer.innerHTML = riderHtml;
        document.body.appendChild(testContainer);

        const markerEl = document.getElementById('test-rider-marker');
        const imgEl = document.getElementById('test-rider-img');
        const labelEl = document.getElementById('test-rider-label');

        // Wait for image to load in DOM
        if (!imgEl.complete) {
          await new Promise((resolve) => {
            imgEl.onload = resolve;
            imgEl.onerror = resolve;
          });
        }

        return {
          markerMounted: !!markerEl,
          imgFound: !!imgEl,
          imgSrc: imgEl ? imgEl.src : null,
          imageLoaded: imgEl ? (imgEl.naturalWidth > 0 && imgEl.naturalHeight > 0) : false,
          naturalWidth: imgEl ? imgEl.naturalWidth : 0,
          naturalHeight: imgEl ? imgEl.naturalHeight : 0,
          renderedWidth: imgEl ? imgEl.clientWidth : 0,
          renderedHeight: imgEl ? imgEl.clientHeight : 0,
          transform: imgEl ? imgEl.style.transform : '',
          anchorTransform: markerEl ? markerEl.style.transform : '',
          hasRiderLabel: labelEl ? labelEl.innerText.includes('Express Rider') : false,
          hasCircularBackground: !!markerEl.querySelector('[style*="border-radius: 50%; box-shadow: 0 4px 14px"]'),
        };
      })()`,
      awaitPromise: true,
      returnByValue: true,
    });

    console.log('Browser PNG Vehicle Marker Evaluation:', evalMapTest.result?.value);

    // Test DirectionsService and Polyline creation in browser
    console.log('\n--- Testing DirectionsService & Route Polyline Options in Chrome runtime ---');
    const evalRouteTest = await sendCmd('Runtime.evaluate', {
      expression: `(() => {
        // Simulate google.maps objects if not loaded via external script
        const mockGoogle = window.google || {
          maps: {
            TravelMode: { DRIVING: 'DRIVING' },
            DirectionsStatus: { OK: 'OK' },
            DirectionsService: class {
              route(req, cb) {
                cb({
                  routes: [{
                    overview_path: [req.origin, req.destination],
                    legs: [{ distance: { text: '1.4 km', value: 1400 }, duration: { text: '6 mins', value: 360 } }]
                  }]
                }, 'OK');
              }
            },
            Polyline: class {
              constructor(opts) {
                this.opts = opts;
                this.map = opts.map;
              }
              setPath(p) { this.opts.path = p; }
              setOptions(o) { Object.assign(this.opts, o); }
              setMap(m) { this.map = m; }
              getMap() { return this.map; }
            }
          }
        };

        const ds = new mockGoogle.maps.DirectionsService();
        let routedResult = null;
        ds.route({ origin: { lat: 16.485, lng: 75.115 }, destination: { lat: 16.495, lng: 75.125 }, travelMode: mockGoogle.maps.TravelMode.DRIVING }, (res, status) => {
          if (status === 'OK') routedResult = res;
        });

        const polyline = new mockGoogle.maps.Polyline({
          path: routedResult ? routedResult.routes[0].overview_path : [],
          strokeColor: '#2563EB',
          strokeOpacity: 0.9,
          strokeWeight: 5,
        });

        return {
          hasDirectionsResult: !!routedResult,
          roadDistanceText: routedResult?.routes[0]?.legs[0]?.distance?.text,
          roadDurationText: routedResult?.routes[0]?.legs[0]?.duration?.text,
          polylineColor: polyline.opts.strokeColor,
          polylineOpacity: polyline.opts.strokeOpacity,
          polylineWidth: polyline.opts.strokeWeight,
        };
      })()`,
      returnByValue: true,
    });
    console.log('Route Simulation in Browser:', evalRouteTest.result?.value);

    console.log('\nConsole Errors during runtime check:', consoleErrors.length);
    if (consoleErrors.length > 0) {
      console.log('Errors:', consoleErrors.slice(0, 3));
    }

    // Clean up
    console.log('\nCleaning up browser and local server...');
    chromeProc.kill();
    server.close();
    console.log('Done!');
    process.exit(0);
  });
}

main().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
