import * as THREE from './three.module.js?v=complete';

(() => {
  const $ = (s) => document.querySelector(s);
  const PEER_OPTIONS = { host: '0.peerjs.com', port: 443, path: '/', secure: true, debug: 0 };
  const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const START_HP = 300, ROUND_MS = 60000, BREAK_MS = 20000;
  const items = [
    { id: 'sneakers', name: 'Кроссовки перемотки', icon: '👟', desc: '+8% к скорости передвижения', kind: 'speed' },
    { id: 'pothelmet', name: 'Шлем-кастрюля', icon: '🪖', desc: '+30 к максимальному здоровью', kind: 'maxhp' },
    { id: 'foil', name: 'Тёплая фольга', icon: '🧤', desc: '+1 урон кулаком. Маленький апгрейд', kind: 'damage' },
    { id: 'kick', name: 'Инструкция по карате', icon: '🦵', desc: 'Открывает сильный удар с ноги · Q', kind: 'kick' },
    { id: 'bubble', name: 'Пупырчатая броня', icon: '🫧', desc: 'Блок поглощает ещё 10% урона', kind: 'guard' },
    { id: 'compote', name: 'Банка бабушкиного компота', icon: '🫙', desc: 'Восстанавливает 45 здоровья прямо сейчас', kind: 'heal' },
  ];
  const $entry = $('#entry'), $game = $('#game'), $toast = $('#toast');
  let peer = null, conn = null, session = null, state = null, hostTimer = 0, heartbeat = 0, toastTimer = 0;
  let input = { x: 0, z: 0, block: false }, keySet = new Set(), touchSet = new Set(), pending = new Map(), requestNo = 0;
  let lastSnapshotAt = 0, lastStateSig = '', currentOfferId = '', lastActionId = '', screenPhase = '', matchTimerUi = 0;
  let scene, camera, renderer, arenaReady = false, enemyRig = null, ownHands = {}, kickBoot = null, worldFighters = new Map(), renderFrame = 0;
  let hitMessageTimer = 0, punchAnimation = { left: 0, right: 0, kick: 0 }, actionSerial = 0;
  const clamp = (n, min, max) => Math.max(min, Math.min(max, Number.isFinite(n) ? n : 0));
  const escapeHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const cleanName = (s) => String(s || '').replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, 18) || 'Боец';
  const randomCode = () => Array.from({ length: 8 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');
  function toast(message, error = false) { $toast.textContent = message; $toast.classList.toggle('error', error); $toast.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $toast.classList.remove('show'), 2600); }
  function namePrefill() { try { $('#nickname').value = localStorage.getItem('podval404-name') || ''; } catch {} }
  function rememberName(n) { try { localStorage.setItem('podval404-name', n); } catch {} }
  function newPlayer(id, name, index) {
    return { id, name: cleanName(name), online: true, ready: false, color: index ? '#ff718f' : '#d8ff3f', hp: START_HP, maxHp: START_HP, x: index ? 3.2 : -3.2, z: 0, totalDamage: 0, coins: 0, speed: 1, bonusDamage: 0, guardBonus: 0, kick: false, perks: [], input: { x: 0, z: 0, block: false }, lastPunch: { left: 0, right: 0 }, lastKick: 0, lastSeen: Date.now() };
  }
  function newState(code, name) { return { code, phase: 'lobby', round: 0, phaseEndsAt: 0, players: [newPlayer('host', name, 0)], lastAction: null, offers: null, offerId: '', winnerId: null, winReason: '', feed: [] }; }
  const playerById = (id) => state?.players.find((p) => p.id === id) || null;
  const me = () => playerById(session?.playerId);
  function snapshot() {
    const copy = JSON.parse(JSON.stringify(state));
    for (const p of copy.players) { delete p.input; delete p.lastPunch; delete p.lastKick; delete p.lastSeen; }
    return copy;
  }
  function broadcast() {
    if (!state) return;
    const snap = snapshot(); render(snap);
    if (session?.role === 'host' && conn?.open) { try { conn.send({ type: 'state', state: snap }); } catch {} }
  }
  function setScreen(phase) {
    const desired = phase === 'fight' ? 'fight' : phase === 'break' ? 'break' : phase === 'result' ? 'result' : 'lobby';
    if (screenPhase === desired) return;
    screenPhase = desired;
    $('#lobbyScreen').classList.toggle('hidden', desired !== 'lobby');
    $('#fightScreen').classList.toggle('hidden', desired !== 'fight');
    $('#breakScreen').classList.toggle('hidden', desired !== 'break');
    $('#resultScreen').classList.toggle('hidden', desired !== 'result');
    $('#gameSub').textContent = desired === 'fight' ? 'Только вид бойца · встречный хук рядом' : desired === 'break' ? 'Перерыв · выбери один трофей' : desired === 'result' ? 'Финальный гонг' : 'Оба игрока нажмите «Готов»';
    if (desired === 'fight') { initArena(); resizeArena(); }
  }
  function enterRoom(code, playerId, role, initial) {
    session = { code, playerId, role }; state = initial;
    $entry.classList.add('hidden'); $game.classList.remove('hidden');
    $('#roomCodeTop').textContent = code; $('#roomCode').textContent = code; $('#roomPill').classList.remove('hidden');
    history.replaceState(null, '', `${location.pathname}?room=${encodeURIComponent(code)}`);
    if (role === 'host') startHostClock();
    if (role === 'guest') startHeartbeat();
    render(snapshot());
    $('#game').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function peerError(error) {
    if (error?.type === 'peer-unavailable') return 'Комнату не нашли. Проверь код и онлайн ли хозяин.';
    if (error?.type === 'unavailable-id') return 'Код занят. Создаём новый…';
    if (error?.type === 'network' || error?.type === 'server-error') return 'Сервис соединения недоступен. Проверь интернет.';
    if (error?.type === 'webrtc') return 'Браузеры не смогли соединиться напрямую. Попробуйте другую сеть.';
    return 'Не удалось соединиться. Проверь код и интернет.';
  }
  async function createRoom() {
    const name = cleanName($('#nickname').value); rememberName(name); $('#createRoom').disabled = true;
    for (let attempt = 0; attempt < 8; attempt++) {
      try {
        if (!window.Peer) throw new Error('Не загрузилась связь PeerJS. Обнови страницу.');
        const code = randomCode(), candidate = new window.Peer(code, PEER_OPTIONS); peer = candidate;
        await new Promise((resolve, reject) => { const t = setTimeout(() => reject(new Error('timeout')), 15000); candidate.once('open', () => { clearTimeout(t); resolve(); }); candidate.once('error', (e) => { clearTimeout(t); reject(e); }); });
        state = newState(code, name); session = { code, playerId: 'host', role: 'host' };
        candidate.on('connection', acceptGuest);
        candidate.on('error', (e) => toast(peerError(e), true));
        candidate.on('disconnected', () => { toast('Восстанавливаем сервер связи…'); try { candidate.reconnect(); } catch {} });
        enterRoom(code, 'host', 'host', state); broadcast(); return;
      } catch (e) {
        try { peer?.destroy(); } catch {} peer = null;
        if (e?.type === 'unavailable-id') continue;
        toast(e?.message === 'timeout' ? 'Сервис связи не ответил. Проверь интернет.' : peerError(e), true); $('#createRoom').disabled = false; return;
      }
    }
    toast('Не нашли свободный код. Нажми «Создать» ещё раз.', true); $('#createRoom').disabled = false;
  }
  function markGuestOffline(incoming = conn) {
    if (!state || incoming !== conn) return;
    const guest = playerById('guest');
    if (guest?.online) { guest.online = false; guest.ready = false; guest.input = { x: 0, z: 0, block: false }; if (state.phase === 'fight' || state.phase === 'break') { state.phase = 'lobby'; state.round = 0; state.phaseEndsAt = 0; state.offers = null; state.offerId = ''; for (const p of state.players) { p.hp = p.maxHp; p.ready = false; p.totalDamage = 0; p.perks = []; p.speed = 1; p.bonusDamage = 0; p.guardBonus = 0; p.kick = false; p.maxHp = START_HP; } } toast('Соперник потерял связь. Матч сброшен к готовности.', true); broadcast(); }
  }
  function acceptGuest(incoming) {
    const existing = playerById('guest');
    if (conn?.open && existing?.online && Date.now() - existing.lastSeen < 5000) { try { incoming.close(); } catch {} return; }
    if (conn?.open) { try { conn.close(); } catch {} }
    conn = incoming; incoming._podJoined = false; incoming._podTimes = [];
    incoming.on('data', (msg) => receiveHostMessage(msg, incoming));
    incoming.on('open', () => {});
    incoming.on('close', () => markGuestOffline(incoming));
    incoming.on('error', () => toast('Связь с другом оборвалась.', true));
  }
  async function joinRoom() {
    const code = $('#joinCode').value.trim().toUpperCase(), name = cleanName($('#nickname').value);
    if (!/^[A-HJ-NP-Z2-9]{8}$/.test(code)) { toast('Код комнаты должен быть из 8 символов.', true); return; }
    rememberName(name); $('#joinRoom').disabled = true;
    try {
      if (!window.Peer) throw new Error('Не загрузилась связь PeerJS.');
      const guestPeer = new window.Peer(PEER_OPTIONS); peer = guestPeer;
      guestPeer.on('error', (e) => { if (!session && e?.type !== 'peer-unavailable') toast(peerError(e), true); });
      guestPeer.once('open', () => {
        const outgoing = guestPeer.connect(code, { reliable: true }); conn = outgoing;
        outgoing.on('data', receiveGuestMessage);
        outgoing.on('open', () => { session = { code, playerId: 'guest', role: 'guest' }; outgoing.send({ type: 'join', name }); });
        outgoing.on('close', () => { if (session?.role === 'guest') toast('Связь с хозяином потеряна. Обнови страницу.', true); });
        outgoing.on('error', () => toast('Не удалось открыть связь с хозяином.', true));
      });
      setTimeout(() => { if (!session) { try { guestPeer.destroy(); } catch {} peer = null; toast('Комнату не нашли. Проверь код и хозяина.', true); $('#joinRoom').disabled = false; } }, 18000);
    } catch (e) { toast(e.message || peerError(e), true); $('#joinRoom').disabled = false; }
  }
  function validMessage(message) { if (!message || typeof message !== 'object' || Array.isArray(message)) return false; try { return JSON.stringify(message).length <= 12000; } catch { return false; } }
  function receiveHostMessage(message, from) {
    if (from !== conn || !validMessage(message) || !state) return;
    const now = Date.now();
    if (message.type === 'join') {
      if (from._podJoined || typeof message.name !== 'string') return;
      const guest = playerById('guest');
      if (guest?.online && now - guest.lastSeen < 5000) { try { from.close(); } catch {} return; }
      if (guest) Object.assign(guest, newPlayer('guest', message.name, 1)); else state.players.push(newPlayer('guest', message.name, 1));
      from._podJoined = true; playerById('guest').lastSeen = now;
      try { from.send({ type: 'welcome', state: snapshot() }); } catch {}
      broadcast(); return;
    }
    if (!from._podJoined) return;
    const guest = playerById('guest'); if (!guest?.online) return;
    guest.lastSeen = now;
    if (message.type === 'input') {
      guest.input = { x: clamp(message.x, -1, 1), z: clamp(message.z, -1, 1), block: message.block === true };
      return;
    }
    if (message.type === 'leave') { markGuestOffline(from); return; }
    if (message.type !== 'request' || typeof message.id !== 'string' || message.id.length > 80) return;
    from._podTimes = from._podTimes.filter((t) => now - t < 1000);
    if (from._podTimes.length >= 16) { try { from.send({ type: 'response', id: message.id, error: 'Слишком много действий за секунду.' }); } catch {} return; }
    from._podTimes.push(now);
    try { const result = dispatch('guest', message.route, message.body); from.send({ type: 'response', id: message.id, result }); broadcast(); }
    catch (e) { try { from.send({ type: 'response', id: message.id, error: e.message || 'Действие не выполнено.' }); } catch {} }
  }
  function receiveGuestMessage(message) {
    if (!validMessage(message)) return;
    if (message.type === 'welcome' || message.type === 'state') {
      if (message.type === 'welcome' && !state) enterRoom(session.code, 'guest', 'guest', message.state);
      else if (session) { state = message.state; render(state); }
    } else if (message.type === 'response' && typeof message.id === 'string') {
      const pendingReq = pending.get(message.id); if (!pendingReq) return; pending.delete(message.id); clearTimeout(pendingReq.timer);
      if (message.error) pendingReq.reject(new Error(String(message.error).slice(0, 120))); else pendingReq.resolve(message.result);
    }
  }
  function startHeartbeat() {
    clearInterval(heartbeat); heartbeat = setInterval(() => { if (session?.role !== 'guest' || !conn?.open) return; const a = readInput(); try { conn.send({ type: 'input', x: a.x, z: a.z, block: a.block }); } catch {} }, 120);
  }
  function startHostClock() {
    clearInterval(hostTimer); hostTimer = setInterval(() => {
      if (session?.role !== 'host' || !state) return;
      const now = Date.now(), guest = playerById('guest');
      if (guest?.online && now - guest.lastSeen > 5500) { markGuestOffline(conn); return; }
      if (state.phase === 'fight') {
        for (const p of state.players) {
          if (!p.online) continue;
          const v = p.input, mag = Math.hypot(v.x, v.z) || 1, blockScale = v.block ? .57 : 1;
          const speed = 3.5 * p.speed * blockScale;
          p.x = clamp(p.x + (v.x / mag) * speed * .09, -6.1, 6.1);
          p.z = clamp(p.z + (v.z / mag) * speed * .09, -3.7, 3.7);
        }
        if (now >= state.phaseEndsAt) endRound();
      } else if (state.phase === 'break' && now >= state.phaseEndsAt) {
        for (const p of state.players) if (!p.chosenOffer && state.offers?.[p.id]) applyItem(p, items[state.offers[p.id][Math.floor(Math.random() * 3)].itemIndex]);
        startRound();
      }
      if (now - lastSnapshotAt >= 100) { lastSnapshotAt = now; broadcast(); }
    }, 40);
  }
  function startRound() {
    state.round = Math.min(5, state.round + 1); state.phase = 'fight'; state.phaseEndsAt = Date.now() + ROUND_MS;
    state.offers = null; state.offerId = '';
    const host = playerById('host'), guest = playerById('guest');
    if (host) { host.hp = host.maxHp; host.x = -3.1; host.z = 0; host.input = { x: 0, z: 0, block: false }; }
    if (guest) { guest.hp = guest.maxHp; guest.x = 3.1; guest.z = 0; guest.input = { x: 0, z: 0, block: false }; }
    state.lastAction = { id: `round-${state.round}-${Date.now()}`, kind: 'bell', at: Date.now() };
    showRoundToast(`РАУНД ${state.round} · ПОЕХАЛИ`);
    broadcast();
  }
  function makeOffers() {
    const out = {};
    for (const p of state.players.filter((x) => x.online)) {
      const pool = items.map((item, index) => ({ itemIndex: index }));
      for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
      out[p.id] = pool.slice(0, 3);
    }
    return out;
  }
  function endRound() {
    if (state.round >= 5) { const a = playerById('host'), b = playerById('guest'); const winner = a.totalDamage === b.totalDamage ? null : a.totalDamage > b.totalDamage ? a : b; finishMatch(winner?.id || null, 'score'); return; }
    state.phase = 'break'; state.phaseEndsAt = Date.now() + BREAK_MS; state.offers = makeOffers(); state.offerId = `offer-${state.round}-${Date.now()}`;
    for (const p of state.players) { p.chosenOffer = false; p.input = { x: 0, z: 0, block: false }; }
    state.lastAction = { id: `break-${state.round}-${Date.now()}`, kind: 'bell', at: Date.now() };
    broadcast();
  }
  function finishMatch(winnerId, reason) { state.phase = 'result'; state.phaseEndsAt = 0; state.winnerId = winnerId; state.winReason = reason; for (const p of state.players) p.input = { x: 0, z: 0, block: false }; broadcast(); }
  function showRoundToast(text) { const el = $('#roundToast'); el.textContent = text; el.classList.add('show'); setTimeout(() => el.classList.remove('show'), 1500); }
  function attack(attacker, hand) {
    const now = Date.now();
    if (state.phase !== 'fight') throw new Error('Раунд сейчас не идёт.');
    if (hand === 'kick') {
      if (!attacker.kick) throw new Error('Сначала выбери предмет «Инструкция по карате».');
      if (now - attacker.lastKick < 3600) return { ok: false, reason: 'НОГА ОТДЫХАЕТ' };
      attacker.lastKick = now;
    } else {
      if (hand !== 'left' && hand !== 'right') throw new Error('Неизвестный удар.');
      if (now - attacker.lastPunch[hand] < 470) return { ok: false, reason: 'ПЕРЧАТКА ОТДЫХАЕТ' };
      attacker.lastPunch[hand] = now;
    }
    const target = state.players.find((p) => p.id !== attacker.id && p.online);
    if (!target) throw new Error('Соперник не подключён.');
    const dist = Math.hypot(target.x - attacker.x, target.z - attacker.z);
    const baseDamage = hand === 'kick' ? 23 : 14 + attacker.bonusDamage;
    const hit = dist <= (hand === 'kick' ? 3.8 : 3.1);
    let damage = 0;
    if (hit) {
      damage = Math.max(1, Math.round(baseDamage * (target.input.block ? Math.max(.22, .42 - target.guardBonus) : 1)));
      target.hp = Math.max(0, target.hp - damage); attacker.totalDamage += damage; attacker.coins += 4;
      const direction = target.x >= attacker.x ? 1 : -1; target.x = clamp(target.x + direction * .12, -6.1, 6.1);
    }
    state.lastAction = { id: `${Date.now()}-${++actionSerial}`, actor: attacker.id, target: target.id, kind: hand, hit, damage, blocked: hit && target.input.block, at: now };
    if (target.hp <= 0) finishMatch(attacker.id, 'knockout');
    return { ok: true, hit, damage, blocked: target.input.block };
  }
  function applyItem(p, item) {
    if (!item) return;
    p.perks.push(item.id);
    if (item.kind === 'speed') p.speed = Math.min(1.32, p.speed + .08);
    if (item.kind === 'maxhp') { p.maxHp = Math.min(420, p.maxHp + 30); p.hp = Math.min(p.maxHp, p.hp + 30); }
    if (item.kind === 'damage') p.bonusDamage = Math.min(4, p.bonusDamage + 1);
    if (item.kind === 'kick') p.kick = true;
    if (item.kind === 'guard') p.guardBonus = Math.min(.18, p.guardBonus + .1);
    if (item.kind === 'heal') p.hp = Math.min(p.maxHp, p.hp + 45);
  }
  function dispatch(id, route, body) {
    const p = playerById(id); if (!p || !p.online) throw new Error('Игрок больше не подключён.');
    if (route === 'ready') {
      if (state.phase !== 'lobby') throw new Error('Комната уже играет матч.');
      p.ready = body?.ready === true;
      const a = playerById('host'), b = playerById('guest');
      if (a?.online && b?.online && a.ready && b.ready) startRound();
      return { ready: p.ready };
    }
    if (route === 'attack') return attack(p, body?.hand);
    if (route === 'pick') {
      if (state.phase !== 'break') throw new Error('Предметы выбирают только в перерыве.');
      if (p.chosenOffer) throw new Error('Ты уже выбрал предмет.');
      const slot = Number(body?.slot), offer = state.offers?.[id]?.[slot];
      if (!Number.isInteger(slot) || slot < 0 || slot > 2 || !offer) throw new Error('Такого предмета нет на рулетке.');
      applyItem(p, items[offer.itemIndex]); p.chosenOffer = true; p.chosenItemId = items[offer.itemIndex].id;
      return { item: items[offer.itemIndex].id };
    }
    if (route === 'rematch') {
      if (state.phase !== 'result') throw new Error('Матч ещё не закончен.');
      state = newState(session.code, playerById('host')?.name || 'Хозяин');
      const g = playerById('guest');
      if (!g) state.players.push(newPlayer('guest', 'Друг', 1));
      else Object.assign(g, newPlayer('guest', g.name, 1));
      state.players[0].online = true; if (conn?.open) state.players[1].online = true;
      return { ok: true };
    }
    throw new Error('Такого действия нет.');
  }
  function api(route, body = {}) {
    if (!session || !state) return Promise.reject(new Error('Сначала войди в комнату.'));
    if (session.role === 'host') { try { const result = dispatch('host', route, body); broadcast(); return Promise.resolve(result); } catch (e) { return Promise.reject(e); } }
    if (!conn?.open) return Promise.reject(new Error('Связь с хозяином потеряна.'));
    return new Promise((resolve, reject) => { const id = `${Date.now()}-${++requestNo}`; const timer = setTimeout(() => { pending.delete(id); reject(new Error('Хозяин не ответил.')); }, 7000); pending.set(id, { resolve, reject, timer }); try { conn.send({ type: 'request', id, route, body }); } catch { clearTimeout(timer); pending.delete(id); reject(new Error('Связь оборвалась.')); } });
  }
  function setInput(next) {
    input = { x: clamp(next.x, -1, 1), z: clamp(next.z, -1, 1), block: !!next.block };
    if (session?.role === 'host') { const p = playerById('host'); if (p) p.input = { ...input }; }
    else if (session?.role === 'guest' && conn?.open) { try { conn.send({ type: 'input', ...input }); } catch {} }
  }
  function readInput() {
    const side = session?.playerId === 'guest' ? -1 : 1;
    let x = 0, z = 0;
    if (keySet.has('KeyW') || touchSet.has('up')) x += side;
    if (keySet.has('KeyS') || touchSet.has('down')) x -= side;
    if (keySet.has('KeyA') || keySet.has('ArrowLeft') || touchSet.has('left')) z += side;
    if (keySet.has('KeyD') || keySet.has('ArrowRight') || touchSet.has('right')) z -= side;
    const m = Math.hypot(x, z); if (m > 1) { x /= m; z /= m; }
    return { x, z, block: keySet.has('KeyF') || touchSet.has('block') };
  }
  function updateInput() { if (session?.role === 'host' || session?.role === 'guest') setInput(readInput()); }
  function renderRoster(s) {
    const players = s.players.slice(0, 2); while (players.length < 2) players.push(null);
    $('#roster').innerHTML = players.map((p, i) => p ? `<div class="roster-player"><div class="roster-avatar">${i ? '02' : '01'}</div><div><div class="roster-name">${escapeHtml(p.name)}${p.id === session.playerId ? ' · ты' : ''}</div><div class="roster-state">${p.online ? 'Подключён к комнате' : 'Не в сети'}</div></div><span class="ready-badge ${p.ready ? 'ready' : ''}">${p.ready ? 'ГОТОВ' : 'ЖДЁТ'}</span></div>` : '<div class="roster-player"><div class="roster-avatar">02</div><div><div class="roster-name">Ждём второго игрока…</div><div class="roster-state">Отправь другу ссылку с кодом комнаты</div></div><span class="ready-badge">ОФЛАЙН</span></div>').join('');
    const self = s.players.find((p) => p.id === session.playerId), all = s.players.length === 2 && s.players.every((p) => p.online);
    $('#readyButton').disabled = !all;
    $('#readyButton').textContent = self?.ready ? 'Снять готовность' : 'Я готов';
    $('#lobbyStatus').textContent = !all ? 'Ждём, пока второй боец подключится по ссылке.' : s.players.every((p) => p.ready) ? 'Перчатки проверены. Раунд начинается…' : self?.ready ? 'Ты готов. Ждём отметку соперника.' : 'Оба на месте. Нажмите «Я готов», чтобы начать.';
  }
  function drawRewards(s) {
    if (s.offerId !== currentOfferId) {
      currentOfferId = s.offerId;
      const offers = s.offers?.[session.playerId] || [];
      $('#rewardGrid').innerHTML = offers.map((o, slot) => { const item = items[o.itemIndex]; return `<button class="reward-card rolling" type="button" data-slot="${slot}" aria-label="Выбрать ${escapeHtml(item.name)}"><span class="roulette-label">РУЛЕТКА 0${slot + 1}</span><span class="reward-icon">🎰</span><span class="reward-name">Крутится…</span><span class="reward-desc">Сейчас выпадет предмет</span></button>`; }).join('');
      setTimeout(() => { if (state?.offerId !== currentOfferId) return; [...$('#rewardGrid').children].forEach((el, i) => { const o = offers[i], item = o && items[o.itemIndex]; if (!item) return; el.classList.remove('rolling'); el.classList.add('reveal'); el.querySelector('.reward-icon').textContent = item.icon; el.querySelector('.reward-name').textContent = item.name; el.querySelector('.reward-desc').textContent = item.desc; }); }, 1250);
    }
    const self = s.players.find((p) => p.id === session.playerId);
    [...$('#rewardGrid').children].forEach((el) => { const chosen = self?.chosenItemId && items[Number(s.offers?.[session.playerId]?.[Number(el.dataset.slot)]?.itemIndex)]?.id === self.chosenItemId; el.classList.toggle('selected', !!chosen); el.disabled = !!self?.chosenOffer; });
    $('#breakAfterRound').textContent = String(s.round); $('#breakTimer').textContent = String(Math.max(0, Math.ceil((s.phaseEndsAt - Date.now()) / 1000)));
    $('#pickStatus').textContent = self?.chosenOffer ? `Выбран предмет. ${self.name}: ${items.find((x) => x.id === self.chosenItemId)?.name || 'готово'}.` : 'Выбери один предмет. Если не успеешь, выпадет случайный.';
  }
  function renderResult(s) {
    const self = s.players.find((p) => p.id === session.playerId), enemy = s.players.find((p) => p.id !== session.playerId), won = s.winnerId === session.playerId, tied = !s.winnerId;
    $('#resultIcon').textContent = tied ? '🤝' : won ? '🏆' : '🥊'; $('#resultTitle').textContent = tied ? 'Ничья!' : won ? 'Кубок твой!' : 'Реванш?';
    $('#resultCopy').textContent = s.winReason === 'knockout' ? `${won ? 'Ты отправил соперника в нокаут.' : 'Соперник попал в нокаут.'} Матч завершён в раунде ${s.round}.` : 'Пятый гонг. Победитель определяется по суммарному нанесённому урону.';
    $('#myDamage').textContent = String(self?.totalDamage || 0); $('#enemyDamage').textContent = String(enemy?.totalDamage || 0);
  }
  function render(s) {
    if (!session || !s) return;
    if (session.role === 'guest') state = s;
    setScreen(s.phase);
    $('#roomCodeTop').textContent = s.code; $('#roomCode').textContent = s.code;
    if (s.phase === 'lobby') renderRoster(s);
    if (s.phase === 'fight') {
      const self = s.players.find((p) => p.id === session.playerId), enemy = s.players.find((p) => p.id !== session.playerId);
      if (self && enemy) {
        $('#selfName').textContent = self.name; $('#enemyName').textContent = enemy.name;
        $('#selfHp').textContent = `${self.hp} / ${self.maxHp}`; $('#enemyHp').textContent = `${enemy.hp} / ${enemy.maxHp}`;
        $('#selfBar').style.width = `${Math.max(0, self.hp / self.maxHp * 100)}%`; $('#enemyBar').style.width = `${Math.max(0, enemy.hp / enemy.maxHp * 100)}%`;
        $('#roundNo').textContent = `РАУНД ${s.round}/5`; $('#roundTimer').textContent = `${Math.max(0, Math.ceil((s.phaseEndsAt - Date.now()) / 1000))} СЕК`;
        $('#kickButton').classList.toggle('hidden', !self.kick);
      }
      if (s.lastAction?.id && s.lastAction.id !== lastActionId) { lastActionId = s.lastAction.id; if (s.lastAction.kind === 'left' || s.lastAction.kind === 'right' || s.lastAction.kind === 'kick') { if (s.lastAction.actor === session.playerId) animatePunch(s.lastAction.kind); if (s.lastAction.target === session.playerId && s.lastAction.hit) showHit(s.lastAction.blocked ? `БЛОК · −${s.lastAction.damage}` : `−${s.lastAction.damage} HP`); } else if (s.lastAction.kind === 'bell') showRoundToast(s.phase === 'break' ? 'ПЕРЕРЫВ · 20 СЕКУНД' : `РАУНД ${s.round} · ПОЕХАЛИ`); }
    }
    if (s.phase === 'break') drawRewards(s);
    if (s.phase === 'result') renderResult(s);
  }
  function showHit(text) { const el = $('#hudMessage'); el.textContent = text; el.classList.add('show'); clearTimeout(hitMessageTimer); hitMessageTimer = setTimeout(() => el.classList.remove('show'), 650); }
  function initArena() {
    if (arenaReady || !$('#arena')) return;
    const mount = $('#arena');
    try {
      scene = new THREE.Scene(); scene.background = new THREE.Color('#16151e'); scene.fog = new THREE.Fog('#16151e', 14, 34);
      camera = new THREE.PerspectiveCamera(67, 1, .1, 80); camera.position.set(-3.1, 1.64, -1.05); scene.add(camera);
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' }); renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.2; mount.appendChild(renderer.domElement);
      scene.add(new THREE.HemisphereLight('#d8e6ff', '#25202b', 2.1));
      const key = new THREE.DirectionalLight('#fff1d2', 3.4); key.position.set(-3, 10, 4); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); scene.add(key);
      const rim = new THREE.PointLight('#d8ff3f', 35, 18); rim.position.set(0, 4.5, -4.8); scene.add(rim);
      const pink = new THREE.PointLight('#ff648f', 28, 16); pink.position.set(3, 3, 4.6); scene.add(pink);
      addWorld(); addFirstPersonHands(); arenaReady = true; resizeArena(); renderWorld();
      if ('ResizeObserver' in window) new ResizeObserver(resizeArena).observe(mount); else window.addEventListener('resize', resizeArena);
    } catch (e) { toast('3D не запустилось. Обнови страницу в современном браузере.', true); console.error(e); }
  }
  function box(w, h, d, color, options = {}) { const material = new THREE.MeshStandardMaterial({ color, roughness: options.roughness ?? .68, metalness: options.metalness ?? 0, emissive: options.emissive || '#000000', emissiveIntensity: options.emissiveIntensity || 0 }); const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material); mesh.castShadow = true; mesh.receiveShadow = true; return mesh; }
  function addWorld() {
    const floor = box(24, .45, 18, '#24232a'); floor.position.set(0, -.26, 0); scene.add(floor);
    const mat = box(13.5, .08, 9.5, '#403b4b'); mat.position.y = .015; scene.add(mat);
    for (let i = -6; i <= 6; i++) { const line = box(.035, .012, 8.7, i % 2 ? '#514a5c' : '#4a4555'); line.position.set(i, .064, 0); scene.add(line); }
    const borderMat = '#d8ff3f';
    for (const z of [-4.25, 4.25]) for (const y of [.42, .78, 1.14]) { const rail = box(13.2, .07, .07, y === .78 ? '#66606e' : '#8b8790', { metalness: .12 }); rail.position.set(0, y, z); scene.add(rail); }
    for (const x of [-6.55, 6.55]) for (const y of [.42, .78, 1.14]) { const rail = box(.07, .07, 8.5, y === .78 ? '#66606e' : '#8b8790', { metalness: .12 }); rail.position.set(x, y, 0); scene.add(rail); }
    for (const x of [-6.55, 6.55]) for (const z of [-4.25, 4.25]) { const post = box(.25, 1.55, .25, borderMat, { emissive: '#758e0d', emissiveIntensity: .25 }); post.position.set(x, .65, z); scene.add(post); }
    for (let side = -1; side <= 1; side += 2) {
      const ledge = box(19, .45, 1.4, '#211e28'); ledge.position.set(0, .05, side * 6.4); scene.add(ledge);
      for (let i = 0; i < 19; i++) { const c = ['#d8ff3f','#ff718f','#69dbff','#ffca66'][i % 4]; const blockCrowd = box(.38, .48 + (i % 3) * .1, .34, c, { emissive: c, emissiveIntensity: .1 }); blockCrowd.position.set(-8.5 + i * .95, .53 + (i % 3) * .04, side * 6.2); scene.add(blockCrowd); }
      const railSign = box(12, .34, .2, side > 0 ? '#34303d' : '#2c2d33'); railSign.position.set(0, 1.35, side * 5.3); scene.add(railSign);
    }
    const center = box(2.5, .04, .75, '#d8ff3f', { emissive: '#d8ff3f', emissiveIntensity: .35 }); center.position.y = .09; scene.add(center);
  }
  function makeFighter(color) {
    const root = new THREE.Group(); const suit = new THREE.MeshStandardMaterial({ color, roughness: .65, emissive: color, emissiveIntensity: .05 }); const skin = new THREE.MeshStandardMaterial({ color: '#b98369', roughness: .82 }); const dark = new THREE.MeshStandardMaterial({ color: '#171820', roughness: .75 }); const eye = new THREE.MeshStandardMaterial({ color: '#f5f2e9', roughness: .4 });
    const torso = new THREE.Mesh(new THREE.BoxGeometry(.78, .92, .48), suit); torso.position.y = 1.22; torso.castShadow = true; root.add(torso);
    const belt = new THREE.Mesh(new THREE.BoxGeometry(.8, .13, .5), new THREE.MeshStandardMaterial({ color: '#d8d1c5', metalness: .2, roughness: .4 })); belt.position.y = .76; root.add(belt);
    const head = new THREE.Mesh(new THREE.BoxGeometry(.48, .5, .46), skin); head.position.y = 1.95; head.castShadow = true; root.add(head);
    const hair = new THREE.Mesh(new THREE.BoxGeometry(.5, .13, .48), dark); hair.position.set(0, 2.22, -.01); root.add(hair);
    for (const x of [-.12, .12]) { const e = new THREE.Mesh(new THREE.BoxGeometry(.07, .055, .025), eye); e.position.set(x, 2.01, .245); root.add(e); const pupil = new THREE.Mesh(new THREE.BoxGeometry(.025, .04, .02), dark); pupil.position.set(x + .012, 2.0, .263); root.add(pupil); }
    const legs = [];
    for (const x of [-.22, .22]) { const leg = new THREE.Group(); leg.position.set(x, .7, 0); const thigh = new THREE.Mesh(new THREE.BoxGeometry(.28, .62, .32), dark); thigh.position.y = -.18; thigh.castShadow = true; leg.add(thigh); const shoe = new THREE.Mesh(new THREE.BoxGeometry(.34, .19, .48), suit); shoe.position.set(0, -.48, .08); shoe.castShadow = true; leg.add(shoe); root.add(leg); legs.push(leg); }
    const arms = [];
    for (const x of [-.48, .48]) { const arm = new THREE.Group(); arm.position.set(x, 1.57, .02); const sleeve = new THREE.Mesh(new THREE.BoxGeometry(.27, .38, .3), suit); sleeve.position.y = -.12; sleeve.castShadow = true; arm.add(sleeve); const forearm = new THREE.Mesh(new THREE.BoxGeometry(.22, .4, .24), skin); forearm.position.y = -.42; arm.add(forearm); const glove = new THREE.Mesh(new THREE.BoxGeometry(.37, .34, .34), new THREE.MeshStandardMaterial({ color, roughness: .48, metalness: .04 })); glove.position.set(0, -.62, .1); glove.castShadow = true; arm.add(glove); root.add(arm); arms.push(arm); }
    root.userData = { arms, legs, suitColor: color, recoil: 0 };
    return root;
  }
  function addFirstPersonHands() {
    for (const [name, side] of [['left', -1], ['right', 1]]) {
      const group = new THREE.Group(); group.position.set(side * .48, -.51, -1.0); group.rotation.z = side * -.12;
      const sleeve = box(.27, .46, .26, name === 'left' ? '#d8ff3f' : '#d1d1d5'); sleeve.position.y = -.17; group.add(sleeve);
      const glove = box(.37, .31, .34, name === 'left' ? '#d8ff3f' : '#f0eee6', { metalness: .04 }); glove.position.set(0, .12, -.04); group.add(glove);
      camera.add(group); ownHands[name] = group;
    }
    const boot = box(.48, .25, .65, '#d8ff3f', { metalness: .04 }); boot.position.set(.03, -.78, -1.0); boot.visible = false; camera.add(boot); kickBoot = boot;
  }
  function fighterFor(p) { let rig = worldFighters.get(p.id); if (!rig) { rig = makeFighter(p.color); scene.add(rig); worldFighters.set(p.id, rig); } return rig; }
  function resizeArena() { if (!renderer || !camera) return; const r = $('#arena').getBoundingClientRect(); if (r.width < 5 || r.height < 5) return; renderer.setSize(r.width, r.height, false); camera.aspect = r.width / r.height; camera.updateProjectionMatrix(); }
  function animatePunch(which) { punchAnimation[which] = performance.now(); }
  function renderWorld() {
    renderFrame = requestAnimationFrame(renderWorld);
    if (!renderer || !state || state.phase !== 'fight') return;
    const self = playerById(session?.playerId), enemy = state.players.find((p) => p.id !== session?.playerId && p.online);
    if (!self || !enemy) return;
    const now = performance.now(); camera.position.set(self.x, 1.64, self.z); const dx = enemy.x - self.x, dz = enemy.z - self.z; const angle = Math.atan2(dx, dz); camera.rotation.order = 'YXZ'; camera.rotation.y = angle; camera.rotation.x = THREE.MathUtils.degToRad(-2); camera.rotation.z = 0;
    // Keep the 3D opponent facing the camera and animate each visible blocky limb locally.
    for (const p of state.players) {
      if (p.id === self.id || !p.online) continue;
      const rig = fighterFor(p); const t = now / 1000;
      const awayX = p.x >= self.x ? 1 : -1; const recoil = state.lastAction?.target === p.id && state.lastAction.hit ? Math.max(0, 1 - (Date.now() - state.lastAction.at) / 300) : 0;
      rig.position.set(p.x + awayX * recoil * .14, .08 + Math.sin(t * 3.2) * .025, p.z); rig.rotation.y = Math.atan2(self.x - p.x, self.z - p.z); rig.rotation.z = recoil * awayX * -.12;
      rig.userData.arms.forEach((arm, idx) => { const sideName = idx === 0 ? 'left' : 'right'; const act = state.lastAction; const punch = act?.actor === p.id && act.kind === sideName ? Math.max(0, 1 - (Date.now() - act.at) / 380) : 0; arm.rotation.x = -.9 * punch; arm.position.z = .02 + .34 * punch; });
      rig.userData.legs.forEach((leg, i) => { leg.rotation.x = Math.sin(t * 4 + i * Math.PI) * .035; });
    }
    for (const [which, group] of Object.entries(ownHands)) { const start = punchAnimation[which]; const age = start ? (now - start) / 1000 : 99; const punch = age < .38 ? Math.sin(Math.PI * Math.min(1, age / .38)) : 0; const sign = which === 'left' ? 1 : -1; group.position.x = sign * (.48 - .19 * punch); group.position.z = -1 - .63 * punch; group.rotation.x = -.3 * punch; group.rotation.y = sign * .15 * punch; }
    if (kickBoot) { const age = (now - punchAnimation.kick) / 1000; const k = age >= 0 && age < .48 ? Math.sin(Math.PI * age / .48) : 0; kickBoot.visible = k > .02; kickBoot.position.set(.03, -.78 + .3 * k, -1 - .8 * k); kickBoot.rotation.x = -.15 * k; }
    renderer.render(scene, camera);
  }
  async function doReady() { const p = me(); try { await api('ready', { ready: !p?.ready }); } catch (e) { toast(e.message, true); } }
  async function doAttack(hand) { if (state?.phase !== 'fight') return; animatePunch(hand); try { const result = await api('attack', { hand }); if (result?.reason) showHit(result.reason); else if (result?.hit) showHit(result.blocked ? `БЛОК · −${result.damage}` : `ПОПАЛ · −${result.damage}`); else if (result?.ok) showHit('МИМО'); } catch (e) { toast(e.message, true); } }
  async function chooseOffer(slot) { try { await api('pick', { slot }); } catch (e) { toast(e.message, true); } }
  async function rematch() { try { await api('rematch'); } catch (e) { toast(e.message, true); } }
  async function copyRoomLink() { const link = `${location.origin}${location.pathname}?room=${session.code}`; try { await navigator.clipboard.writeText(link); toast('Ссылка на комнату скопирована'); } catch { toast(link); } }
  $('#createRoom').addEventListener('click', createRoom); $('#joinRoom').addEventListener('click', joinRoom); $('#readyButton').addEventListener('click', doReady); $('#copyLink').addEventListener('click', copyRoomLink); $('#roomPill').addEventListener('click', copyRoomLink); $('#rematchButton').addEventListener('click', rematch);
  $('#joinCode').addEventListener('input', (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z2-9]/g, '').slice(0, 8); }); $('#joinCode').addEventListener('keydown', (e) => { if (e.key === 'Enter') joinRoom(); });
  $('#leftPunch').addEventListener('click', () => doAttack('left')); $('#rightPunch').addEventListener('click', () => doAttack('right')); $('#kickButton').addEventListener('click', () => doAttack('kick'));
  $('#blockButton').addEventListener('pointerdown', (e) => { e.preventDefault(); touchSet.add('block'); e.currentTarget.classList.add('pressed'); updateInput(); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => $('#blockButton').addEventListener(ev, (e) => { touchSet.delete('block'); e.currentTarget.classList.remove('pressed'); updateInput(); }));
  $('#rewardGrid').addEventListener('click', (e) => { const card = e.target.closest('[data-slot]'); if (card) chooseOffer(Number(card.dataset.slot)); });
  document.querySelectorAll('[data-dir]').forEach((button) => {
    const dir = button.dataset.dir;
    button.addEventListener('pointerdown', (e) => { e.preventDefault(); touchSet.add(dir); button.classList.add('pressed'); button.setPointerCapture?.(e.pointerId); updateInput(); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => button.addEventListener(ev, () => { touchSet.delete(dir); button.classList.remove('pressed'); updateInput(); }));
  });
  document.addEventListener('keydown', (e) => {
    if (['INPUT','TEXTAREA'].includes(document.activeElement?.tagName)) return;
    if (['KeyW','KeyA','KeyS','KeyD','ArrowLeft','ArrowRight','KeyF'].includes(e.code)) { e.preventDefault(); keySet.add(e.code); updateInput(); }
    if (e.repeat) return;
    if (e.code === 'KeyJ') doAttack('left'); if (e.code === 'KeyK') doAttack('right'); if (e.code === 'KeyQ' && !$('#kickButton').classList.contains('hidden')) doAttack('kick');
  });
  document.addEventListener('keyup', (e) => { keySet.delete(e.code); updateInput(); });
  window.addEventListener('blur', () => { keySet.clear(); touchSet.clear(); updateInput(); });
  setInterval(() => { if (session) { updateInput(); if (state?.phase === 'fight' && session.role === 'host') broadcast(); if (state?.phase === 'fight' && session.role === 'guest' && conn?.open) { $('#roundTimer').textContent = `${Math.max(0, Math.ceil((state.phaseEndsAt - Date.now()) / 1000))} СЕК`; } if (state?.phase === 'break') $('#breakTimer').textContent = String(Math.max(0, Math.ceil((state.phaseEndsAt - Date.now()) / 1000))); } }, 100);
  window.addEventListener('beforeunload', () => { try { if (session?.role === 'guest' && conn?.open) conn.send({ type: 'leave' }); } catch {} });
  namePrefill();
  const invited = new URLSearchParams(location.search).get('room'); if (invited && /^[A-HJ-NP-Z2-9]{8}$/i.test(invited)) $('#joinCode').value = invited.toUpperCase();
})();

