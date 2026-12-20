(function () {
  const $ = (selector) => document.querySelector(selector);
  const entry = $('#entry');
  const game = $('#game');
  const toast = $('#toast');
  const arena = $('#arena');
  const ctx = arena.getContext('2d');
  const PEER_OPTIONS = { host: '0.peerjs.com', port: 443, path: '/', secure: true, debug: 1 };
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const colors = ['#d7ff3f', '#ff6f91'];
  let session = null;
  let roomState = null;
  let peer = null;
  let connection = null;
  let toastTimer = 0;
  let selectedMultiplier = 2;
  let keys = new Set();
  let touchDirs = new Set();
  let lastInput = { x: 9, y: 9 };
  let lastPunchAnim = 0;
  let stateTimer = 0;
  let lastShowAt = 0;
  const pending = new Map();

  function showToast(message, error = false) {
    toast.textContent = message;
    toast.classList.toggle('error', error);
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 3000);
  }
  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  }
  function cleanName(value) {
    const name = String(value || '').replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, 18);
    return name || 'Боец';
  }
  function newCode() {
    return Array.from({ length: 8 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join('');
  }
  function makePlayer(id, name, index) {
    return { id, name: cleanName(name), chips: 1000, x: index ? 635 : 205, y: 205, hp: 100, wins: 0, color: colors[index], online: true, input: { x: 0, y: 0 }, canPunchAt: 0, downUntil: 0, lastTick: Date.now(), lastSeen: Date.now() };
  }
  function makeState(code, name) {
    return { code, players: [makePlayer('host', name, 0)], battle: null, feed: [{ id: `${Date.now()}-start`, message: `${cleanName(name)} занял угол ринга`, kind: 'good', at: Date.now() }], show: null };
  }
  function getPlayer(id = session?.playerId) {
    const player = roomState?.players.find((item) => item.id === id);
    if (player) player.lastSeen = Date.now();
    return player;
  }
  function addNote(message, kind = 'plain') {
    roomState.feed.push({ id: `${Date.now()}-${Math.random()}`, message: String(message).slice(0, 120), kind, at: Date.now() });
    if (roomState.feed.length > 12) roomState.feed.shift();
  }
  function snapshot() {
    return {
      code: roomState.code,
      players: roomState.players.map(({ id, name, chips, x, y, hp, wins, color, online }) => ({ id, name, chips, x: Math.round(x), y: Math.round(y), hp, wins, color, online })),
      battle: roomState.battle ? JSON.parse(JSON.stringify(roomState.battle)) : null,
      feed: roomState.feed.slice(-6),
      show: roomState.show,
    };
  }
  function broadcastState() {
    if (!roomState) return;
    render(snapshot());
    if (session?.role === 'host' && connection?.open) {
      try { connection.send({ type: 'state', state: snapshot() }); } catch { /* connection close handler displays status */ }
    }
  }
  function enterGame(code, playerId, role, initialState) {
    session = { code, playerId, role };
    roomState = initialState || { code, players: [], battle: null, feed: [], show: null };
    entry.classList.add('hidden');
    game.classList.remove('hidden');
    $('#roomPill').classList.remove('hidden');
    $('#roomCodeTop').textContent = code;
    history.replaceState(null, '', `${location.pathname}?room=${code}`);
    render(roomState);
    if (role === 'host') startHostClock();
    setTimeout(() => $('#arena').scrollIntoView({ behavior: 'smooth', block: 'center' }), 100);
  }
  function peerErrorMessage(error) {
    if (error?.type === 'peer-unavailable') return 'Комната не найдена или хозяин пока не в сети.';
    if (error?.type === 'unavailable-id') return 'Этот код занят. Пробуем новый код…';
    if (error?.type === 'network' || error?.type === 'server-error') return 'Сервис соединения недоступен. Проверь интернет и повтори.';
    if (error?.type === 'webrtc') return 'Браузеры не смогли открыть прямое соединение. Попробуйте другую сеть.';
    return 'Не удалось соединиться. Проверь код и интернет.';
  }
  async function createRoom() {
    const name = cleanName($('#nickname').value);
    localStorage.setItem('podval404-name', name);
    $('#createRoom').disabled = true;
    for (let attempt = 0; attempt < 8; attempt++) {
      const code = newCode();
      try {
        if (!window.Peer) throw new Error('Не загрузилась библиотека соединения. Перезагрузи страницу.');
        const candidate = new window.Peer(code, PEER_OPTIONS);
        peer = candidate;
        await new Promise((resolve, reject) => {
          const timeout = setTimeout(() => reject(new Error('PeerJS не ответил за 15 секунд.')), 15000);
          candidate.once('open', () => { clearTimeout(timeout); resolve(); });
          candidate.once('error', (error) => { clearTimeout(timeout); reject(error); });
        });
        session = { code, playerId: 'host', role: 'host' };
        roomState = makeState(code, name);
        candidate.on('connection', acceptGuest);
        candidate.on('error', (error) => showToast(peerErrorMessage(error), true));
        candidate.on('disconnected', () => { showToast('Восстанавливаем сервер связи…'); try { candidate.reconnect(); } catch { /* PeerJS reports failure through its error event */ } });
        enterGame(code, 'host', 'host', roomState);
        broadcastState();
        return;
      } catch (error) {
        try { peer?.destroy(); } catch { }
        peer = null;
        if (error?.type === 'unavailable-id') continue;
        showToast(error.message === 'PeerJS не ответил за 15 секунд.' ? 'Сервис связи не ответил. Проверь интернет и попробуй ещё раз.' : peerErrorMessage(error), true);
        $('#createRoom').disabled = false;
        return;
      }
    }
    showToast('Не нашли свободный код. Нажми «Создать» ещё раз.', true);
    $('#createRoom').disabled = false;
  }
  function acceptGuest(incoming) {
    if (connection?.open) {
      const currentGuest = roomState?.players.find((player) => player.id === 'guest');
      if (currentGuest?.online && Date.now() - currentGuest.lastSeen < 4500) { incoming.close(); return; }
      try { connection.close(); } catch { }
    }
    connection = incoming;
    incoming.on('data', (message) => receiveHostMessage(message));
    incoming.on('open', () => { if (roomState) { const guest = getPlayer('guest'); if (guest) guest.online = true; broadcastState(); } });
    incoming.on('close', () => {
      if (connection !== incoming || !roomState) return;
      const guest = getPlayer('guest');
      if (guest?.online) { guest.online = false; guest.input = { x: 0, y: 0 }; addNote(`${guest.name} потерял связь`, 'plain'); }
      broadcastState();
    });
    incoming.on('error', () => showToast('Связь с другом оборвалась.', true));
  }
  async function joinRoom() {
    const code = $('#joinCode').value.trim().toUpperCase();
    const name = cleanName($('#nickname').value);
    if (code.length !== 8) { showToast('Нужен восьмизначный код комнаты.', true); return; }
    localStorage.setItem('podval404-name', name);
    $('#joinRoom').disabled = true;
    try {
      if (!window.Peer) throw new Error('Не загрузилась библиотека соединения. Перезагрузи страницу.');
      const guestPeer = new window.Peer(PEER_OPTIONS);
      peer = guestPeer;
      guestPeer.on('error', (error) => {
        if (session) showToast(peerErrorMessage(error), true);
        else if (error?.type !== 'peer-unavailable') showToast(peerErrorMessage(error), true);
      });
      guestPeer.once('open', () => {
        const outgoing = guestPeer.connect(code, { reliable: true });
        connection = outgoing;
        outgoing.on('data', receiveGuestMessage);
        outgoing.on('open', () => {
          session = { code, playerId: 'guest', role: 'guest' };
          enterGame(code, 'guest', 'guest', null);
          outgoing.send({ type: 'join', name });
        });
        outgoing.on('close', () => { if (session?.role === 'guest') showToast('Связь с хозяином потеряна. Обнови страницу, чтобы переподключиться.', true); });
        outgoing.on('error', () => showToast('Не удалось открыть связь с хозяином.', true));
      });
      setTimeout(() => { if (!session) { try { guestPeer.destroy(); } catch { } peer = null; showToast('Не нашли комнату. Проверь код и убедись, что хозяин в сети.', true); $('#joinRoom').disabled = false; } }, 18000);
    } catch (error) {
      showToast(error.message || peerErrorMessage(error), true);
      $('#joinRoom').disabled = false;
    }
  }
  function receiveHostMessage(message) {
    if (!message || typeof message !== 'object') return;
    if (message.type === 'join') {
      let guest = getPlayer('guest');
      if (!guest) { guest = makePlayer('guest', message.name, 1); roomState.players.push(guest); }
      else { guest.name = cleanName(message.name); guest.online = true; guest.input = { x: 0, y: 0 }; }
      if (guest) guest.lastSeen = Date.now();
      addNote(`${guest.name} вышел на арену`, 'good');
      connection.send({ type: 'welcome', state: snapshot() });
      broadcastState();
    } else if (message.type === 'input') {
      const guest = getPlayer('guest');
      if (guest) guest.input = { x: clamp(message.x, -1, 1), y: clamp(message.y, -1, 1) };
      if (guest) guest.lastSeen = Date.now();
    } else if (message.type === 'request' && typeof message.requestId === 'string') {
      try {
        const result = dispatchAction('guest', message.route, message.body || {});
        connection.send({ type: 'response', requestId: message.requestId, result });
        broadcastState();
      } catch (error) {
        connection.send({ type: 'response', requestId: message.requestId, error: error.message || 'Действие не получилось.' });
      }
    }
  }
  function receiveGuestMessage(message) {
    if (!message || typeof message !== 'object') return;
    if (message.type === 'welcome' || message.type === 'state') {
      roomState = message.state;
      render(roomState);
      return;
    }
    if (message.type === 'response') {
      const request = pending.get(message.requestId);
      if (!request) return;
      pending.delete(message.requestId);
      clearTimeout(request.timer);
      if (message.error) request.reject(new Error(message.error));
      else request.resolve(message.result);
    }
  }
  function startHostClock() {
    clearInterval(stateTimer);
    stateTimer = setInterval(() => {
      if (session?.role !== 'host' || !roomState) return;
      const now = Date.now();
      const guest = roomState.players.find((player) => player.id === 'guest');
      if (guest?.online && now - guest.lastSeen > 4000) {
        guest.online = false;
        guest.input = { x: 0, y: 0 };
        addNote(`${guest.name} потерял связь`, 'plain');
        if (connection?.open) { try { connection.close(); } catch { } }
      }
      for (const player of roomState.players) {
        const dt = Math.min(.12, Math.max(.02, (now - (player.lastTick || now - 50)) / 1000));
        player.lastTick = now;
        if (player.downUntil && player.downUntil <= now) {
          player.downUntil = 0; player.hp = 100; player.x = player.color === colors[0] ? 205 : 635; player.y = 205;
          addNote(`${player.name} поднялся и готов к реваншу`, 'good');
        }
        const length = Math.hypot(player.input.x, player.input.y) || 1;
        if (!player.downUntil && player.online) {
          player.x = clamp(player.x + player.input.x / length * 205 * dt, 68, 772);
          player.y = clamp(player.y + player.input.y / length * 205 * dt, 105, 306);
        }
      }
      if (roomState.battle?.ready?.length && !roomState.battle.result && now - roomState.battle.startedAt > 30000) {
        const player = getPlayer(roomState.battle.ready[0]);
        if (player) player.chips += roomState.battle.stake;
        roomState.battle.ready = roomState.battle.ready.filter((id) => id !== player?.id);
        roomState.battle.startedAt = now;
        addNote('Ожидание батла сброшено, ставка возвращена', 'plain');
      }
      broadcastState();
    }, 100);
  }
  function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }
  function randomMultiplier() {
    const n = Math.random();
    if (n < .02) return { x: 8, label: 'хрустальный свисток', rare: true };
    if (n < .10) return { x: 3, label: 'золотая капа', rare: true };
    if (n < .28) return { x: 1.6, label: 'пояс чемпиона', rare: false };
    if (n < .63) return { x: 1, label: 'банка газировки', rare: false };
    if (n < .86) return { x: .6, label: 'потёртая перчатка', rare: false };
    return { x: .2, label: 'пластырь', rare: false };
  }
  function tryPunch(attacker) {
    const now = Date.now();
    if (attacker.downUntil > now || attacker.canPunchAt > now) return;
    attacker.canPunchAt = now + 560;
    const target = roomState.players.find((player) => player.id !== attacker.id && player.online);
    if (!target || target.downUntil > now) { addNote(`${attacker.name}: хук в воздух. Публика оценила`, 'plain'); return; }
    if (Math.hypot(target.x - attacker.x, target.y - attacker.y) > 92) { addNote(`${attacker.name} промахнулся — ${target.name} далеко`, 'plain'); return; }
    const damage = 8 + Math.floor(Math.random() * 9);
    target.hp = Math.max(0, target.hp - damage);
    addNote(`${attacker.name} попал! −${damage} здоровья у ${target.name}`, 'hit');
    if (target.hp === 0) {
      attacker.wins += 1; target.downUntil = now + 2600;
      addNote(`${target.name} в нокауте! Встаём через пару секунд`, 'ko');
    }
  }
  function doCase(player, amount) {
    const stake = Number(amount);
    if (![50, 100, 250].includes(stake)) throw new Error('Выбери один из трёх кейсов.');
    if (player.chips < stake) throw new Error('Жетонов маловато. Поиграй в ринге и собери публику.');
    const roll = randomMultiplier();
    const payout = Math.round(stake * roll.x);
    player.chips += payout - stake;
    addNote(`${player.name}: кейс «${roll.label}» · ${roll.x}× · ${payout > stake ? '+' : ''}${payout - stake} жет.`, roll.rare ? 'rare' : 'plain');
    return { label: roll.label, x: roll.x, payout, delta: payout - stake, rare: roll.rare, chips: player.chips };
  }
  function doUpgrade(player, amount, multiplier) {
    const stake = Number(amount), target = Number(multiplier);
    const odds = ({ 2: 45, 3: 29, 5: 18 })[target];
    if (![50, 100, 250].includes(stake) || !odds) throw new Error('Ставка не подошла.');
    if (player.chips < stake) throw new Error('Жетонов не хватает.');
    player.chips -= stake;
    const success = Math.random() * 100 < odds;
    if (success) player.chips += stake * target;
    addNote(success ? `${player.name} апнул ×${target}! +${stake * (target - 1)} жетонов` : `${player.name} не попал в апгрейд ×${target}`, success ? 'rare' : 'plain');
    return { success, multiplier: target, odds, chips: player.chips, delta: success ? stake * (target - 1) : -stake };
  }
  function startBattle(player) {
    const stake = 250;
    if (!roomState.battle || roomState.battle.result) roomState.battle = { stake, ready: [], result: null, startedAt: Date.now() };
    if (roomState.battle.ready.includes(player.id)) throw new Error('Ты уже в очереди на батл.');
    if (player.chips < stake) throw new Error('Для батла нужно 250 жетонов.');
    player.chips -= stake;
    roomState.battle.ready.push(player.id);
    roomState.battle.startedAt = Date.now();
    addNote(`${player.name} внёс 250 жетонов в кейс-батл`, 'plain');
    const active = roomState.players.filter((p) => p.online);
    if (active.length >= 2 && active.slice(0, 2).every((p) => roomState.battle.ready.includes(p.id))) {
      const results = active.slice(0, 2).map((p) => {
        const pulls = Array.from({ length: 3 }, randomMultiplier);
        return { id: p.id, name: p.name, pulls: pulls.map((roll) => ({ label: roll.label, x: roll.x })), score: pulls.reduce((sum, roll) => sum + roll.x, 0) };
      });
      let winner = null;
      if (results[0].score > results[1].score) winner = results[0];
      if (results[1].score > results[0].score) winner = results[1];
      if (winner) {
        getPlayer(winner.id).chips += stake * 2;
        getPlayer(winner.id).wins += 1;
        addNote(`${winner.name} забрал банк кейс-батла — 500 жетонов!`, 'rare');
      } else {
        for (const p of active.slice(0, 2)) getPlayer(p.id).chips += stake;
        addNote('Кейс-батл закончился ничьей — ставки вернулись', 'good');
      }
      roomState.battle.result = { results, winnerId: winner?.id || null, pot: stake * 2, at: Date.now() };
    }
    return roomState.battle;
  }
  function dispatchAction(playerId, route, body) {
    const player = getPlayer(playerId);
    if (route === '/api/punch') { tryPunch(player); return { ok: true }; }
    if (route === '/api/case') return doCase(player, body.amount);
    if (route === '/api/upgrade') return doUpgrade(player, body.amount, body.multiplier);
    if (route === '/api/battle/ready') return startBattle(player);
    if (route === '/api/show') {
      const cost = 25;
      if (player.chips < cost) throw new Error('На шоу нужно 25 жетонов.');
      player.chips -= cost;
      const lines = ['Пиджак остаётся на месте. Пайетки — нет.', 'Поворот, поклон и конфетти. Полный состав одежды.', 'Зал требует бис. Бис снова в пиджаке.', 'Пиксельный дым скрывает… ещё один жилет.'];
      roomState.show = { who: player.name, line: lines[Math.floor(Math.random() * lines.length)], at: Date.now() };
      addNote(`${player.name} вызвал бурлеск-шоу (25 жетонов)`, 'good');
      return { show: roomState.show, chips: player.chips };
    }
    throw new Error('Такого действия нет.');
  }
  function api(route, body = {}) {
    if (!session || !roomState) return Promise.reject(new Error('Сначала войди в комнату.'));
    if (route === '/api/input') {
      const x = clamp(Number(body.x) || 0, -1, 1), y = clamp(Number(body.y) || 0, -1, 1);
      if (session.role === 'host') { const self = getPlayer(); self.input = { x, y }; }
      else if (connection?.open) connection.send({ type: 'input', x, y });
      return Promise.resolve({});
    }
    if (session.role === 'host') {
      try { const result = dispatchAction(session.playerId, route, body); broadcastState(); return Promise.resolve(result); }
      catch (error) { return Promise.reject(error); }
    }
    if (!connection?.open) return Promise.reject(new Error('Пока нет связи с хозяином комнаты.'));
    return new Promise((resolve, reject) => {
      const requestId = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
      const timer = setTimeout(() => { pending.delete(requestId); reject(new Error('Хозяин не ответил. Попробуй ещё раз.')); }, 10000);
      pending.set(requestId, { resolve, reject, timer });
      connection.send({ type: 'request', requestId, route, body });
    });
  }
  function copyInvite() {
    const invite = `${location.origin}${location.pathname}?room=${session.code}`;
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(invite).then(() => showToast('Ссылка на комнату скопирована')).catch(() => showToast(invite));
    else showToast(invite);
  }
  function render(state) {
    if (!state || !session) return;
    const self = state.players.find((player) => player.id === session.playerId);
    $('#walletCount').textContent = self ? self.chips.toLocaleString('ru-RU') : '0';
    $('#roomCodeTop').textContent = state.code;
    const players = state.players.slice(0, 2);
    while (players.length < 2) players.push(null);
    $('#players').innerHTML = players.map((player) => {
      if (!player) return '<div class="player-card"><i class="player-badge"></i><div class="player-info"><div class="player-name">Ждём второго бойца…</div><div class="player-health"><span style="width:0%"></span></div></div><span class="player-status">СВОБОДНО</span></div>';
      const percent = Math.max(0, Math.min(100, player.hp));
      return `<div class="player-card"><i class="player-badge" style="background:${player.color}"></i><div class="player-info"><div class="player-name">${escapeHtml(player.name)}${player.id === session.playerId ? ' · ты' : ''}</div><div class="player-health"><span style="width:${percent}%;${percent < 30 ? 'background:#ff6f91' : ''}"></span></div></div><span class="player-status">${player.online ? `${percent} HP` : 'ОФЛАЙН'}</span></div>`;
    }).join('');
    $('#feed').innerHTML = (state.feed.length ? state.feed.slice(-4).reverse() : [{ message: 'Пока тихо. Слишком тихо.', kind: 'plain' }]).map((line) => `<div class="feed-line ${line.kind}">${escapeHtml(line.message)}</div>`).join('');
    renderBattle(state.battle);
    if (state.show && state.show.at > lastShowAt) {
      lastShowAt = state.show.at;
      $('#showNote').textContent = `${state.show.who}: «${state.show.line}»`;
      $('#showStage').classList.add('dancing');
      setTimeout(() => $('#showStage').classList.remove('dancing'), 2300);
    }
  }
  function renderBattle(battle) {
    const status = $('#battleStatus'), result = $('#battleResult'), button = $('#battleReady');
    if (!battle) {
      status.textContent = 'Ждём двух бойцов. Соперник тоже должен нажать кнопку.';
      result.innerHTML = ''; button.disabled = false; button.textContent = 'Внести 250 и встать в очередь'; return;
    }
    if (battle.result) {
      status.textContent = battle.result.winnerId ? 'Банк разыгран. Хотите ещё один раунд?' : 'Ничья! Ставки возвращены, можно повторить.';
      result.innerHTML = battle.result.results.map((r) => `<div class="battle-player ${r.id === battle.result.winnerId ? 'winner' : ''}"><b>${escapeHtml(r.name)}</b> · ${r.pulls.map((pull) => `${pull.x}×`).join(' / ')} = ${r.score.toFixed(1)}×${r.id === battle.result.winnerId ? ' · ПОБЕДИТЕЛЬ' : ''}</div>`).join('');
      button.disabled = false; button.textContent = 'Новый батл · 250 жетонов';
    } else {
      const paid = battle.ready.includes(session.playerId);
      status.textContent = paid ? 'Ты в очереди. Ждём, пока второй игрок внесёт ставку.' : `Уже в очереди: ${battle.ready.length}/2. Залетай в батл.`;
      result.innerHTML = ''; button.disabled = paid; button.textContent = paid ? 'Ожидание соперника…' : 'Внести 250 и встать в очередь';
    }
  }
  function getAxes() {
    let x = 0, y = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft') || touchDirs.has('left')) x -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight') || touchDirs.has('right')) x += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp') || touchDirs.has('up')) y -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown') || touchDirs.has('down')) y += 1;
    return { x, y };
  }
  async function sendInput() {
    if (!session) return;
    const next = getAxes();
    if (next.x === lastInput.x && next.y === lastInput.y && next.x === 0 && Date.now() - (window.lastIdleSent || 0) < 800) return;
    lastInput = next; window.lastIdleSent = Date.now();
    try { await api('/api/input', next); } catch { /* connection status is shown by the peer close handler */ }
  }
  async function punch() {
    if (!session) return;
    lastPunchAnim = performance.now();
    try { await api('/api/punch'); } catch (error) { showToast(error.message, true); }
  }
  function drawFighter(player, time) {
    const x = player.x, y = player.y, down = player.hp === 0, bob = down ? 0 : Math.sin(time / 160 + x) * 2, bodyY = y + bob;
    ctx.save();
    if (down) { ctx.translate(x, bodyY + 13); ctx.rotate(-.08); }
    ctx.fillStyle = '#0008'; ctx.beginPath(); ctx.ellipse(x, y + 22, down ? 26 : 20, 7, 0, 0, Math.PI * 2); ctx.fill();
    if (!down) {
      ctx.fillStyle = player.color; ctx.fillRect(x - 12, bodyY - 5, 24, 27);
      ctx.fillStyle = '#191922'; ctx.fillRect(x - 15, bodyY + 15, 13, 16); ctx.fillRect(x + 2, bodyY + 15, 13, 16);
      ctx.fillStyle = '#ded8d2'; ctx.fillRect(x - 15, bodyY + 28, 14, 4); ctx.fillRect(x + 1, bodyY + 28, 14, 4);
      const facing = x < arena.width / 2 ? 1 : -1;
      ctx.fillStyle = '#d2a27d'; ctx.fillRect(x - 7, bodyY - 18, 14, 13);
      ctx.fillStyle = '#24222a'; ctx.beginPath(); ctx.arc(x, bodyY - 19, 9, Math.PI, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillRect(x + facing * 3 - 1, bodyY - 19, 2, 2);
      ctx.fillStyle = '#d7ff3f'; ctx.fillRect(x - 2, bodyY + 1, 4, 7);
      ctx.fillStyle = player.color; ctx.beginPath(); ctx.arc(x + facing * 19, bodyY + 3, 6, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = player.color; ctx.fillRect(x - 21, bodyY - 6, 43, 16);
      ctx.fillStyle = '#d2a27d'; ctx.beginPath(); ctx.arc(x + 21, bodyY + 2, 8, 0, Math.PI * 2); ctx.fill();
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const barX = x - 31, barY = y - 51;
    ctx.fillStyle = '#09090cbb'; ctx.fillRect(barX - 1, barY - 15, 64, 30);
    ctx.textAlign = 'center'; ctx.fillStyle = '#eeeaf2'; ctx.font = '800 10px system-ui'; ctx.fillText(player.name.slice(0, 12), x, barY - 4);
    ctx.fillStyle = '#36363d'; ctx.fillRect(barX, barY + 2, 62, 5);
    ctx.fillStyle = player.hp < 32 ? '#ff6f91' : player.color; ctx.fillRect(barX, barY + 2, 62 * Math.max(0, player.hp) / 100, 5);
    if (down) { ctx.fillStyle = '#ff6f91'; ctx.font = '1000 20px system-ui'; ctx.fillText('K.O.', x, y - 66); }
    else if (!player.online) { ctx.fillStyle = '#fff'; ctx.font = '800 9px system-ui'; ctx.fillText('связь спит', x, y - 68); }
    ctx.restore();
  }
  function drawArena(time) {
    const w = arena.width, h = arena.height;
    ctx.clearRect(0, 0, w, h);
    const bg = ctx.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#241d30'); bg.addColorStop(.57, '#201b27'); bg.addColorStop(1, '#16181e');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 10; i++) {
      const x = 36 + i * 85; ctx.fillStyle = i % 2 ? '#ff6f9124' : '#d7ff3f20';
      ctx.beginPath(); ctx.moveTo(x, 12); ctx.lineTo(x - 70, 177); ctx.lineTo(x + 70, 177); ctx.closePath(); ctx.fill();
      ctx.fillStyle = i % 2 ? '#ff9bb24d' : '#e3ff7160'; ctx.beginPath(); ctx.arc(x, 13, 3, 0, Math.PI * 2); ctx.fill();
    }
    for (let i = 0; i < 46; i++) {
      const x = 12 + (i * 197 % 815), y = 72 + (i * 71 % 74);
      ctx.fillStyle = ['#d7ff3f55', '#ff6f9155', '#62ddff45', '#d2c3ff40'][i % 4];
      ctx.beginPath(); ctx.arc(x, y, 3 + (i % 3), Math.PI, 0); ctx.fill();
    }
    ctx.fillStyle = '#d7ff3f'; ctx.font = '950 10px system-ui'; ctx.textAlign = 'center'; ctx.fillText('ПОДВАЛ 404 · СЕГОДНЯ НЕ ДО СНА', w / 2, 27);
    ctx.fillStyle = '#251f2d'; ctx.fillRect(50, 133, 740, 228);
    ctx.strokeStyle = '#666070'; ctx.lineWidth = 3;
    for (const y of [159, 250, 342]) { ctx.beginPath(); ctx.moveTo(51, y); ctx.lineTo(789, y); ctx.stroke(); }
    ctx.strokeStyle = '#c9c1d425'; ctx.lineWidth = 1; ctx.strokeRect(51, 135, 738, 225);
    ctx.fillStyle = '#d7ff3f10'; ctx.fillRect(315, 220, 210, 67);
    ctx.strokeStyle = '#d7ff3f24'; ctx.lineWidth = 2; ctx.strokeRect(315, 220, 210, 67);
    ctx.fillStyle = '#dfd9e41c'; ctx.font = '1000 26px system-ui'; ctx.fillText('404', w / 2, 264);
    for (const x of [51, 770]) for (const y of [147, 329]) { ctx.fillStyle = '#ff6f91'; ctx.fillRect(x - (x < 100 ? 3 : 0), y, 17, 15); }
    if (!roomState) return;
    for (const player of roomState.players) drawFighter(player, time);
    if (performance.now() - lastPunchAnim < 180) {
      ctx.globalAlpha = Math.max(0, 1 - (performance.now() - lastPunchAnim) / 180);
      ctx.fillStyle = '#fff4af'; ctx.font = '1000 37px system-ui'; ctx.fillText('POW!', w / 2, 95); ctx.globalAlpha = 1;
    }
  }
  function updateOdds() {
    const odds = ({ 2: 45, 3: 29, 5: 18 })[selectedMultiplier];
    $('#oddsText').textContent = `${odds}%`;
    $('#oddsBar').style.width = `${odds}%`;
  }

  $('#createRoom').addEventListener('click', createRoom);
  $('#joinRoom').addEventListener('click', joinRoom);
  $('#joinCode').addEventListener('input', (event) => { event.target.value = event.target.value.toUpperCase().replace(/[^A-Z2-9]/g, '').slice(0, 8); });
  $('#joinCode').addEventListener('keydown', (event) => { if (event.key === 'Enter') joinRoom(); });
  $('#roomPill').addEventListener('click', copyInvite);
  $('#punch').addEventListener('click', punch);
  document.addEventListener('keydown', (event) => {
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    if (event.code === 'KeyJ' && !event.repeat) punch();
    keys.add(event.code);
  });
  document.addEventListener('keyup', (event) => keys.delete(event.code));
  window.addEventListener('blur', () => { keys.clear(); touchDirs.clear(); sendInput(); });
  document.querySelectorAll('[data-dir]').forEach((button) => {
    const dir = button.dataset.dir;
    button.addEventListener('pointerdown', (event) => { event.preventDefault(); touchDirs.add(dir); button.setPointerCapture(event.pointerId); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((type) => button.addEventListener(type, () => touchDirs.delete(dir)));
  });
  setInterval(sendInput, 80);
  document.querySelectorAll('[data-tab]').forEach((tab) => tab.addEventListener('click', () => {
    document.querySelectorAll('[data-tab]').forEach((other) => other.setAttribute('aria-selected', String(other === tab)));
    document.querySelectorAll('.tab-content').forEach((panel) => panel.classList.toggle('hidden', panel.id !== `tab-${tab.dataset.tab}`));
  }));
  document.querySelectorAll('[data-case]').forEach((button) => button.addEventListener('click', async () => {
    button.disabled = true;
    try {
      const result = await api('/api/case', { amount: Number(button.dataset.case) });
      $('#caseResult').textContent = result.delta >= 0 ? `Открылся «${result.label}» · ${result.x}× · забрал +${result.delta} жетонов. Осталось ${result.chips}.` : `«${result.label}» · ${result.x}× · минус ${Math.abs(result.delta)} жетонов. Осталось ${result.chips}.`;
      if (result.rare) showToast('Редкий дроп! Свисток уже слышно в соседнем подъезде.');
    } catch (error) { showToast(error.message, true); }
    finally { button.disabled = false; }
  }));
  document.querySelectorAll('[data-mult]').forEach((button) => button.addEventListener('click', () => {
    selectedMultiplier = Number(button.dataset.mult);
    document.querySelectorAll('[data-mult]').forEach((other) => other.classList.toggle('active', other === button));
    updateOdds();
  }));
  $('#upgradeGo').addEventListener('click', async () => {
    try {
      const result = await api('/api/upgrade', { amount: Number($('#upgradeStake').value), multiplier: selectedMultiplier });
      $('#upgradeResult').textContent = result.success ? `Залетело ×${result.multiplier}! Чистыми +${result.delta} жетонов. Баланс ${result.chips}.` : `Не повезло. Ставка сгорела: −${Math.abs(result.delta)} жетонов. Баланс ${result.chips}.`;
      $('#upgradeResult').style.borderColor = result.success ? '#d7ff3f7a' : '#ff6f915e';
    } catch (error) { showToast(error.message, true); }
  });
  $('#battleReady').addEventListener('click', async () => { try { await api('/api/battle/ready'); } catch (error) { showToast(error.message, true); } });
  $('#runShow').addEventListener('click', async () => {
    try {
      const result = await api('/api/show');
      $('#showNote').textContent = `${result.show.who}: «${result.show.line}»`;
      $('#showStage').classList.add('dancing'); setTimeout(() => $('#showStage').classList.remove('dancing'), 2300);
    } catch (error) { showToast(error.message, true); }
  });
  function animationFrame(time) { drawArena(time); requestAnimationFrame(animationFrame); }
  requestAnimationFrame(animationFrame);

  const roomFromLink = new URLSearchParams(location.search).get('room');
  if (roomFromLink) $('#joinCode').value = roomFromLink.toUpperCase().replace(/[^A-Z2-9]/g, '').slice(0, 8);
  $('#nickname').value = localStorage.getItem('podval404-name') || '';
  $('#nickname').addEventListener('change', () => localStorage.setItem('podval404-name', $('#nickname').value));
  $('#nickname').addEventListener('blur', () => localStorage.setItem('podval404-name', $('#nickname').value));
})();

