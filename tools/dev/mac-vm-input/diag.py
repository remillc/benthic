#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-2.0
# Development only (the macOS VM, 19 December 2026): what the installed Benthic does with the VM's mouse. In the VM the wheel
# did not scroll Benthic's lists after a click in them (it did after a click on the scroll bar), and the « × » of « À propos »
# took two clicks; on a real Mac (the mac-screens job) and in Chrome both work. This script restarts /Applications/Benthic.app
# with Chromium's debugging port (local to the VM, for this run only), records in the page every wheel, press and scroll with
# what lies under the pointer, asks the diver to do a few gestures, and sends the record to the host
# (F:\machines-virtuelles\partage\diag, through upload-server.py on port 8001).
#   curl -s 10.0.2.2:8000/d|sh
# Python's standard library only: the VM has no other package.
import base64, json, os, socket, struct, subprocess, sys, time, urllib.request

PORT = 9222
APP = '/Applications/Benthic.app'
OUT = os.path.expanduser('~/benthic-diag.txt')
lines = []


def say(text=''):
    print(text, flush=True)
    lines.append(text)


class Socket:
    """The smallest WebSocket client CDP needs: text frames, masked, one at a time."""

    def __init__(self, url):
        host_port, path = url[len('ws://'):].split('/', 1)
        host, port = host_port.split(':')
        self.s = socket.create_connection((host, int(port)), timeout=30)
        key = base64.b64encode(os.urandom(16)).decode()
        self.s.sendall(f'GET /{path} HTTP/1.1\r\nHost: {host_port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n'.encode())
        head = b''
        while b'\r\n\r\n' not in head:
            head += self.s.recv(1)
        self.n = 0

    def _read(self, n):
        data = b''
        while len(data) < n:
            chunk = self.s.recv(n - len(data))
            if not chunk:
                raise EOFError('closed')
            data += chunk
        return data

    def _frame(self):
        b1, b2 = self._read(2)
        size = b2 & 0x7F
        if size == 126:
            size = struct.unpack('>H', self._read(2))[0]
        elif size == 127:
            size = struct.unpack('>Q', self._read(8))[0]
        return b1 & 0x0F, b1 & 0x80, self._read(size)

    def call(self, method, params=None):
        self.n += 1
        payload = json.dumps({'id': self.n, 'method': method, 'params': params or {}}).encode()
        mask = os.urandom(4)
        size = len(payload)
        header = bytes([0x81]) + (bytes([0x80 | size]) if size < 126 else bytes([0x80 | 126]) + struct.pack('>H', size) if size < 65536 else bytes([0x80 | 127]) + struct.pack('>Q', size))
        self.s.sendall(header + mask + bytes(c ^ mask[i % 4] for i, c in enumerate(payload)))
        while True:
            data = b''
            while True:
                op, fin, part = self._frame()
                data += part
                if fin:
                    break
            if op != 1:
                continue
            message = json.loads(data)
            if message.get('id') == self.n:
                return message.get('result', message.get('error'))


def get(path):
    return json.loads(urllib.request.urlopen(f'http://127.0.0.1:{PORT}{path}', timeout=5).read())


# Runs in the page: a record of the mouse's events, kept on window.__bcDiag.
LOGGER = r'''
(() => {
  if (window.__bcDiag) return 'already';
  const log = (window.__bcDiag = []);
  const t0 = performance.now();
  const name = (e) => !e || !e.tagName ? String(e && e.nodeName) : e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : '');
  const scroller = (e) => {
    for (let x = e; x && x !== document.documentElement; x = x.parentElement) {
      const s = getComputedStyle(x);
      if (/(auto|scroll)/.test(s.overflowY) && x.scrollHeight > x.clientHeight + 1) return x;
    }
    return document.scrollingElement;
  };
  const add = (text) => log.push(`${Math.round(performance.now() - t0)} ${text}`);
  addEventListener('wheel', (e) => {
    const s = scroller(e.target);
    const before = s ? s.scrollTop : -1;
    const under = document.elementFromPoint(e.clientX, e.clientY);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      add(`wheel dy=${e.deltaY} mode=${e.deltaMode} trusted=${e.isTrusted} cancelable=${e.cancelable} prevented=${e.defaultPrevented} at=${Math.round(e.clientX)},${Math.round(e.clientY)} target=${name(e.target)} under=${name(under)} scroller=${name(s)} top=${before}->${s ? s.scrollTop : -1}`);
    }));
  }, { capture: true, passive: true });
  for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'pointercancel', 'lostpointercapture', 'gotpointercapture']) {
    addEventListener(type, (e) => add(`${type} btn=${e.button} buttons=${e.buttons} type=${e.pointerType ?? ''} trusted=${e.isTrusted} at=${Math.round(e.clientX)},${Math.round(e.clientY)} target=${name(e.target)} focus=${name(document.activeElement)}`), true);
  }
  let lastScroll = 0;
  document.addEventListener('scroll', (e) => {
    const now = performance.now();
    if (now - lastScroll < 150) return;
    lastScroll = now;
    add(`scroll ${name(e.target === document ? document.scrollingElement : e.target)}`);
  }, true);
  addEventListener('focus', () => add('window focus'), true);
  addEventListener('blur', (e) => e.target === window && add('window blur'), true);
  add(`start ${innerWidth}x${innerHeight} dpr=${devicePixelRatio} ua=${navigator.userAgent.replace(/.*(Chrome\/\S+).*(Electron\/\S+).*/, '$1 $2')}`);
  return 'ok';
})()
'''


def main():
    say(f'Benthic : diagnostic de la souris ({time.strftime("%Y-%m-%d %H:%M")})')
    subprocess.run(['osascript', '-e', 'quit app "Benthic"'], capture_output=True)
    time.sleep(3)
    subprocess.run(['open', '-n', '-a', APP, '--args', f'--remote-debugging-port={PORT}'], check=True)
    page = None
    for _ in range(60):
        try:
            page = next((t for t in get('/json') if t.get('type') == 'page' and '-window=1' not in t.get('url', '')), None)
            if page:
                break
        except Exception:
            pass
        time.sleep(1)
    if not page:
        say("Benthic n'a pas ouvert son port de diagnostic.")
        return
    try:
        browser = Socket(get('/json/version')['webSocketDebuggerUrl'])
        info = browser.call('SystemInfo.getInfo')
        status = info.get('gpu', {}).get('featureStatus', {})
        say('gpu ' + ' '.join(f'{k}={status.get(k)}' for k in ['gpu_compositing', 'rasterization', 'webgl', 'video_decode']))
        say('gpu device ' + json.dumps([d.get('deviceString') or d.get('vendorString') for d in info.get('gpu', {}).get('devices', [])]))
    except Exception as e:
        say(f'gpu ? {e}')
    ws = Socket(page['webSocketDebuggerUrl'])
    ws.call('Page.enable')
    ws.call('Page.addScriptToEvaluateOnNewDocument', {'source': LOGGER})
    time.sleep(4)
    ws.call('Runtime.evaluate', {'expression': LOGGER})
    say('url ' + page.get('url', ''))

    def record(step):
        value = ws.call('Runtime.evaluate', {'expression': 'JSON.stringify((window.__bcDiag || []).splice(0))', 'returnByValue': True})
        events = json.loads(value.get('result', {}).get('value') or '[]')
        say(f'--- {step} ({len(events)})')
        for line in events[:80]:
            say(line)

    record('au départ')
    steps = [
        ('roulette sans clic', 'Mettez le pointeur sur la liste des plongées, sans cliquer, et tournez la roulette 3 crans vers le bas.'),
        ('clic puis roulette', 'Cliquez une fois dans la liste (sur une plongée), puis tournez la roulette 3 crans.'),
        ('barre puis roulette', 'Cliquez sur la barre de défilement de la liste, puis tournez la roulette 3 crans sur la liste.'),
        ('clic encore puis roulette', 'Cliquez encore une fois dans la liste, puis tournez la roulette 3 crans.'),
        ('à propos', 'Ouvrez « À propos de Benthic » (menu Benthic), puis cliquez UNE fois sur le × et attendez 2 secondes. S’il reste ouvert, cliquez une 2e fois.'),
    ]
    for i, (step, text) in enumerate(steps, 1):
        print(f'\n{i}. {text}\n   Puis appuyez sur Entrée ici.', flush=True)
        try:
            input()
        except EOFError:
            pass
        time.sleep(1)
        record(step)
    print('\n6. Chrome : une page avec un cadre qui défile va s’ouvrir. Cliquez dans le cadre gris, tournez la roulette, puis répondez ici : le cadre a-t-il défilé ? (o/n)', flush=True)
    subprocess.run(['open', '-a', 'Google Chrome', 'http://10.0.2.2:8000/diag/nested.html'], capture_output=True)
    try:
        say('chrome cadre imbriqué : ' + input().strip())
    except EOFError:
        pass
    with open(OUT, 'w') as f:
        f.write('\n'.join(lines) + '\n')
    name = f'benthic-diag-{time.strftime("%H%M%S")}.txt'
    sent = subprocess.run(['curl', '-s', '-m', '10', '-T', OUT, f'http://10.0.2.2:8001/{name}'], capture_output=True, text=True)
    print(f'\nFini. Rapport : {OUT}' + (f' (envoyé : {name})' if sent.returncode == 0 and 'ok' in sent.stdout else ' (non envoyé : copiez ce fichier)'), flush=True)
    print('Vous pouvez quitter Benthic et le rouvrir normalement.', flush=True)


main()
