//Parte 1/3 (linhas 1–1226)
(() => {
	'use strict';

	const APP_VERSION = 'v2026.12.29-build0059';
	const STORAGE_KEY = 'war_companion_v2';
	const PREFS_STORAGE_KEY = 'war_companion_prefs_v1';
	const HOLD_UNLOCK_MS = 650;
	const BATTLE_HISTORY_LIMIT = 20;
	const DEBUG_LOG_LIMIT = 150;
	
	const ARMY_COLORS = {
		black: 'Preto',
		white: 'Branco',
		red: 'Vermelho',
		blue: 'Azul',
		green: 'Verde',
		yellow: 'Amarelo'
	};

	const DEFAULT_PREFS = {
		v: 1,
		soundEnabled: true,
		vibrateEnabled: true,
		battleEffectsEnabled: true,
		debugLogEnabled: false,
		debugLog: []
	};

	function normalizePrefs(rawPrefs, fallbackSource = null) {
		const p = rawPrefs && typeof rawPrefs === 'object' ? rawPrefs : {};
		const fb = fallbackSource && typeof fallbackSource === 'object' ? fallbackSource : {};
		const pickBool = (key, defVal) => {
			if (typeof p[key] === 'boolean') return p[key];
			if (typeof fb[key] === 'boolean') return fb[key];
			return defVal;
		};
		const rawLogs = Array.isArray(p.debugLog)
			? p.debugLog
			: (Array.isArray(fb.debugLog) ? fb.debugLog : []);
		return {
			v: 1,
			soundEnabled: pickBool('soundEnabled', DEFAULT_PREFS.soundEnabled),
			vibrateEnabled: pickBool('vibrateEnabled', DEFAULT_PREFS.vibrateEnabled),
			battleEffectsEnabled: pickBool('battleEffectsEnabled', DEFAULT_PREFS.battleEffectsEnabled),
			debugLogEnabled: Boolean(p.debugLogEnabled ?? fb.debugLogEnabled ?? false),
			debugLog: rawLogs.filter(x => x && typeof x === 'object').slice(0, DEBUG_LOG_LIMIT)
		};
	}

	function loadPrefs(legacyParsedState = null) {
		try {
			const raw = localStorage.getItem(PREFS_STORAGE_KEY);
			if (raw) return normalizePrefs(JSON.parse(raw), legacyParsedState);
		} catch (_) {}
		return normalizePrefs(null, legacyParsedState);
	}

	function savePrefs(nextPrefs = prefs) {
		try {
			const normalized = normalizePrefs(nextPrefs);
			prefs = normalized;
			localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(normalized));
		} catch (_) {}
	}

	function escapeHtml(str) {
		return String(str || '').replace(/[&<>"']/g, ch => ({
			'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
		}[ch]));
	}

	function getMyIdentity() {
		const color = ARMY_COLORS[state.playerColor] ? state.playerColor : null;
		const nick = typeof state.playerNick === 'string' ? state.playerNick.trim().slice(0, 14) : '';
		if (!color && !nick) return null;
		return { color, nick };
	}

	function renderArmyDotHtml(color) {
		if (!color || !ARMY_COLORS[color]) return '';
		return `<span class="army-dot ${color}" title="Exército ${ARMY_COLORS[color]}" aria-hidden="true"></span>`;
	}

	function formatActorLabel(actor) {
		if (!actor) return '';
		const cName = actor.color ? ARMY_COLORS[actor.color] : '';
		if (actor.nick && cName) return `${actor.nick} (${cName})`;
		return actor.nick || cName || '';
	}

	
	window.addEventListener('keydown', (e) => {
		if (e.key === 'Escape' || e.key === 'Esc' || e.keyCode === 27) {
			const openModals = document.querySelectorAll('.modal-backdrop.open');
			if (openModals.length > 0) {
				e.preventDefault();
				openModals.forEach(m => m.classList.remove('open'));
			}
		}
	}, true);

	// Posições exatas (linha, coluna) no grid 3x3 para os pontinhos de 1 a 6
	const PIP_COORDS = {
		1: [[2, 2]],
		2: [[1, 1], [3, 3]],
		3: [[1, 1], [2, 2], [3, 3]],
		4: [[1, 1], [1, 3], [3, 1], [3, 3]],
		5: [[1, 1], [1, 3], [2, 2], [3, 1], [3, 3]],
		6: [[1, 1], [1, 3], [2, 1], [2, 3], [3, 1], [3, 3]]
	};

	const shakeTimers = { red: [null, null, null], yellow: [null, null, null] };
	const holdState = {
		red: [null, null, null],
		yellow: [null, null, null]
	};

	let toastTimer = null;
	let savePillTimer = null;
	let resetConfirmTimer = null;
	let isResetConfirming = false;
	let rollAllConfirmTimer = null;
	let isRollAllConfirming = false;
	let matchEndConfirmTimer = null;
	let isMatchEndConfirming = false;
	let battleHistClearConfirmTimer = null;
	let isBattleHistClearConfirming = false;
	let matchTickInterval = null;

	const ROLL_ALL_DEFAULT_HTML = `
		<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
			<rect x="3" y="3" width="18" height="18" rx="4"/>
			<circle cx="8.5" cy="8.5" r="1.2" fill="currentColor"/>
			<circle cx="15.5" cy="15.5" r="1.2" fill="currentColor"/>
			<circle cx="12" cy="12" r="1.2" fill="currentColor"/>
		</svg>
		Rolar Tudo
	`;

	const ROLL_ALL_CONFIRM_HTML = `
		<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
			<path d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
		</svg>
		Confirmar?
	`;

	const RESET_DEFAULT_HTML = `
		<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
			<path d="M3 12a9 9 0 1 0 3-6.7L3 8m0-5v5h5"/>
		</svg>
	`;

	const RESET_CONFIRM_HTML = `
		<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
			<path d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
		</svg>
	`;

	const FS_EXPAND_SVG = `
		<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
			<path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/>
		</svg>
	`;

	const FS_COMPRESS_SVG = `
		<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
			<path d="M4 14h6v6m10-10h-6V4m0 6 7-7M3 21l7-7"/>
		</svg>
	`;

	const SKULL_SVG = `
		<svg class="capsule-skull" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
			<path d="M12 2C7.58 2 4 5.36 4 9.5c0 2.38 1.19 4.47 3 5.74V18a1 1 0 0 0 1 1h2v-2h1.5v2h1v-2H14v2h2a1 1 0 0 0 1-1v-2.76c1.81-1.27 3-3.36 3-5.74C20 5.36 16.42 2 12 2zm-3 9.5A1.5 1.5 0 1 1 9 8.5a1.5 1.5 0 0 1 0 3zm6 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3z"/>
		</svg>
	`;

	const SOLDIER_ICON_SVG = `
		<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
			<path d="M12 3a4 4 0 0 0-4 4v1h8V7a4 4 0 0 0-4-4z"/>
			<circle cx="12" cy="10.2" r="2.6"/>
			<path d="M6.5 20.5a5.5 5.5 0 0 1 11 0v.5h-11v-.5z"/>
		</svg>
	`;

	function pad2(n) {
		return String(n).padStart(2, '0');
	}

	function formatTimeHHMM(ts) {
		if (!ts) return '';
		const d = new Date(ts);
		return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
	}

	function formatDateTime(ts) {
		if (!ts) return '--/--/---- --:--';
		const d = new Date(ts);
		return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
	}

	function formatDuration(ms) {
		const totalSec = Math.max(0, Math.floor(ms / 1000));
		const h = Math.floor(totalSec / 3600);
		const m = Math.floor((totalSec % 3600) / 60);
		const s = totalSec % 60;
		return `${pad2(h)}:${pad2(m)}:${pad2(s)}`;
	}

	function rollDieFair() {
		if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
			const arr = new Uint32Array(1);
			const limit = Math.floor(0x100000000 / 6) * 6;
			let val;
			do {
				window.crypto.getRandomValues(arr);
				val = arr[0];
			} while (val >= limit);
			return (val % 6) + 1;
		}
		return Math.floor(Math.random() * 6) + 1;
	}

	function logAction(action, detail = '') {
		if (!prefs.debugLogEnabled) return;
		if (!Array.isArray(prefs.debugLog)) prefs.debugLog = [];
		const d = new Date();
		const ts = `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}.${String(d.getMilliseconds()).padStart(3, '0')}`;
		const entry = {
			ts,
			action,
			detail,
			red: [...state.red],
			yellow: [...state.yellow],
			sorted: Boolean(state.sorted),
			hasPreSort: Boolean(state.preSort),
			hasResult: Boolean(state.battleResult)
		};
		prefs.debugLog.unshift(entry);
		if (prefs.debugLog.length > DEBUG_LOG_LIMIT) {
			prefs.debugLog.length = DEBUG_LOG_LIMIT;
		}
		savePrefs(prefs);
		updateDebugUI();
	}

	function updateBattleEffectsUI() {
		const chkFx = document.getElementById('chk-battle-effects');
		if (chkFx) chkFx.checked = Boolean(prefs.battleEffectsEnabled);
	}
  
	const LOCK_ICON_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;margin-right:4px;"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>`;

	function setRollBtnLockVisual(btn, baseLabel, locked, reasonTitle) {
		if (!btn) return;
		btn.disabled = locked;
		btn.classList.toggle('is-locked', locked);
		btn.setAttribute('aria-disabled', String(locked));
		btn.style.opacity = locked ? '0.52' : '';
		btn.style.filter = locked ? 'grayscale(0.55) saturate(0.6)' : '';
		btn.style.cursor = locked ? 'not-allowed' : '';
		btn.title = locked ? reasonTitle : baseLabel;
		btn.innerHTML = locked ? `${LOCK_ICON_SVG}${baseLabel}` : baseLabel;
	}

	function syncManualRollFlags() {
		const hasRed = Array.isArray(state.red) && state.red.some(v => v !== null);
		const hasYellow = Array.isArray(state.yellow) && state.yellow.some(v => v !== null);
		if (!hasRed) state.manualAtkRolled = false;
		if (!hasYellow) state.manualDefRolled = false;
		if (!hasRed && !hasYellow) {
			state.atkRolled = false;
			state.defRolled = false;
		}
	}
  
	function updateRollButtonsUI() {
		syncManualRollFlags();
		const isSplit = Boolean(state.splitRollButtons);
		const hasResult = Boolean(state.battleResult && state.battleResult.duelsCount > 0) || Boolean(state.sorted);

		const mode = state.rollButtonMode || (state.splitRollButtons ? 'split' : 'all');
		const btnAll = document.getElementById('btn-roll-all');
		const splitWrap = document.getElementById('split-roll-actions');
		const sel = document.getElementById('sel-roll-button-mode');
		const chkSplit = document.getElementById('chk-split-roll');
		const btnAtk = document.getElementById('btn-roll-atk');
		const btnDef = document.getElementById('btn-roll-def');

		if (btnAll) btnAll.style.display = mode === 'all' ? '' : 'none';
		if (splitWrap) splitWrap.style.display = mode === 'split' ? 'grid' : 'none';
		if (sel) sel.value = mode;
		if (chkSplit) chkSplit.checked = isSplit;

		const manualAtk = Boolean(state.manualAtkRolled);
		const manualDef = Boolean(state.manualDefRolled);
		const lockAll = hasResult || manualAtk || manualDef;
		const lockAtk = hasResult || Boolean(state.atkRolled) || manualAtk;
		const lockDef = hasResult || Boolean(state.defRolled) || manualDef;

		const reasonAll = hasResult
			? 'Resultado definido — use Reset'
			: 'Dados sorteados manualmente — conclua ou use Reset';
		const reasonAtk = hasResult
			? 'Resultado definido — use Reset'
			: 'Ataque já sorteado — use Batalhar ou Reset';
		const reasonDef = hasResult
			? 'Resultado definido — use Reset'
			: 'Defesa já sorteada — use Batalhar ou Reset';

		setRollBtnLockVisual(btnAll, 'Rolar Tudo', lockAll, reasonAll);
		setRollBtnLockVisual(btnAtk, 'Rolar Ataque', lockAtk, reasonAtk);
		setRollBtnLockVisual(btnDef, 'Rolar Defesa', lockDef, reasonDef);
	}

	function updateDebugUI() {
		const chk = document.getElementById('chk-debug-log');
		const cnt = document.getElementById('debug-log-count');
		const btnCopy = document.getElementById('btn-debug-copy');
		const btnClear = document.getElementById('btn-debug-clear');
		if (chk) chk.checked = Boolean(prefs.debugLogEnabled);
		const len = Array.isArray(prefs.debugLog) ? prefs.debugLog.length : 0;
		if (cnt) cnt.textContent = `${len} evento${len === 1 ? '' : 's'}${prefs.debugLogEnabled ? ' (gravando)' : ''}`;
		if (btnCopy) btnCopy.disabled = len === 0;
		if (btnClear) btnClear.disabled = len === 0;
	}

	function copyDebugLog() {
		const items = Array.isArray(prefs.debugLog) ? prefs.debugLog : [];
		if (items.length === 0) return;
		const lines = [
			`War Companion ${APP_VERSION} - Log de ações (${items.length} eventos, mais recente primeiro)`,
			`Estado atual: red=[${state.red.join(',')}] yellow=[${state.yellow.join(',')}] sorted=${state.sorted} hasPreSort=${Boolean(state.preSort)} hasResult=${Boolean(state.battleResult)}`,
			'---'
		];
		items.forEach(e => {
			const extra = e.detail ? ` (${e.detail})` : '';
			lines.push(`[${e.ts}] ${e.action}${extra} | R=[${e.red.join(',')}] Y=[${e.yellow.join(',')}] sorted=${e.sorted} pre=${e.hasPreSort} res=${e.hasResult}`);
		});
		const text = lines.join('\n');
		if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
			navigator.clipboard.writeText(text)
				.then(() => showToast('Log copiado! Cole aqui no chat'))
				.catch(() => {
					prompt('Copie o log abaixo:', text);
				});
		} else {
			prompt('Copie o log abaixo:', text);
		}
	}

	function showToast(message) {
		const el = document.getElementById('toast');
		if (!el) return;
		if (toastTimer) clearTimeout(toastTimer);
		el.textContent = message;
		el.classList.add('show');
		toastTimer = setTimeout(() => {
			el.classList.remove('show');
			toastTimer = null;
		}, 1800);
	}

	function defaultMatch() {
		return {
			status: 'idle',
			startedAt: null,
			elapsedMs: 0,
			lastResumedAt: null,
			turns: 0
		};
	}

	function defaultState() {
		return {
			playerColor: null,
			playerNick: '',
			atkActor: null,
			defActor: null,
			lastResetColor: null,
			red: [null, null, null],
			yellow: [null, null, null],
			trades: [],
			battleHistory: [],
			sorted: false,
			unsortedView: false,
			preSort: null,
			battleResult: null,
			battleFxKind: null,
			splitRollButtons: false,
			atkRolled: false,
			defRolled: false,
			manualAtkRolled: false,
			manualDefRolled: false,
			match: defaultMatch()
		};
	}

	function isValidDieValue(v) {
		return v === null || (Number.isInteger(v) && v >= 1 && v <= 6);
	}

	function normalizeTrades(rawTrades) {
		if (!Array.isArray(rawTrades)) return [];
		return rawTrades
			.map(item => {
				if (Number.isInteger(item) && item > 0) {
					return { value: item, time: '', color : null };
				}
				if (item && Number.isInteger(item.value) && item.value > 0) {
					return { value: item.value, time: typeof item.time === 'string' ? item.time : '', color: item.color && ARMY_COLORS[item.color] ? item.color : null };
				}
				return null;
			})
			.filter(Boolean);
	}
	
	const BATTLE_FX_META = {
		blitzkrieg:  { label: 'Blitzkrieg • 666 VS 111', pillClass: 'blitzkrieg', bannerClass: 'fx-blitzkrieg', sound: 'blitzkrieg', toast: 'BLITZKRIEG! TUDO contra NADA!' },
		muralha:     { label: 'Muralha Divina • 111 vs 666', pillClass: 'muralha', bannerClass: 'fx-muralha', sound: 'muralha', toast: 'MURALHA DIVINA! Defesa perfeita!' },
		massacre:    { label: 'Massacre • 3 ATK', pillClass: 'massacre', bannerClass: 'fx-massacre', sound: 'massacre', toast: 'MASSACRE! Ataque de sucesso!' },
		blindado:    { label: 'Blindado • 3 DEF', pillClass: 'blindado', bannerClass: 'fx-blindado', sound: 'blindado', toast: 'BLINDADO! Defesa de sucesso!' },
		esmagadora:  { label: 'Conquista Esmagadora • 666 vs 1', pillClass: 'esmagadora', bannerClass: 'fx-esmagadora', sound: 'esmagadora', toast: 'CONQUISTA ESMAGADORA! Ataque sem pena!' },
		milagre:     { label: 'Milagre no Empate', pillClass: 'milagre', bannerClass: 'fx-milagre', sound: 'milagre', toast: 'MILAGRE NO EMPATE! Defesa segurou o 6!' },
		davi:        { label: 'Davi × Golias', pillClass: 'davi', bannerClass: 'fx-davi', sound: 'davi', toast: 'DAVI × GOLIAS! O solitário venceu!' },
		humilhacao:  { label: 'Humilhação', pillClass: 'humilhacao', bannerClass: 'fx-humilhacao', sound: 'humilhacao', toast: 'HUMILHAÇÃO! Isso foi uma investida?!' },
		stalingrado: { label: 'Estalingrado • 666×666', pillClass: 'stalingrado', bannerClass: 'fx-stalingrado', sound: 'stalingrado', toast: 'ESTALINGRADO! Cerco de ferro — ninguém recua no 666×666!' },
		fiasco:      { label: 'Fiasco Coletivo • 1×1', pillClass: 'fiasco', bannerClass: 'fx-fiasco', sound: 'fiasco', toast: 'FIASCO COLETIVO! Batalha de tapas?!' },
		conquista:   { label: 'Conquista', pillClass: 'conquista', bannerClass: 'fx-conquista', sound: 'conquista', toast: 'CONQUISTA! O ataque avançou!' },
	};

	function loadState() {
		try {
			const raw = localStorage.getItem(STORAGE_KEY);
			if (!raw) return defaultState();
			const parsed = JSON.parse(raw);
			
			const playerColor = parsed.playerColor && ARMY_COLORS[parsed.playerColor] ? parsed.playerColor : null;
			const playerNick = typeof parsed.playerNick === 'string' ? parsed.playerNick : '';
			const normalizeActor = (a) => {
				if (!a || typeof a !== 'object') return null;
				const color = a.color && ARMY_COLORS[a.color] ? a.color : null;
				const nick = typeof a.nick === 'string' ? a.nick.trim().slice(0, 14) : '';
				return (color || nick) ? { color, nick } : null;
			};
			const atkActor = normalizeActor(parsed.atkActor);
			const defActor = normalizeActor(parsed.defActor);
			const lastResetColor = parsed.lastResetColor && ARMY_COLORS[parsed.lastResetColor] ? parsed.lastResetColor : null;
			
			const red = Array.isArray(parsed.red) && parsed.red.length === 3 && parsed.red.every(isValidDieValue)
				? parsed.red : [null, null, null];
			const yellow = Array.isArray(parsed.yellow) && parsed.yellow.length === 3 && parsed.yellow.every(isValidDieValue)
				? parsed.yellow : [null, null, null];
			const trades = normalizeTrades(parsed.trades);
			const sorted = Boolean(parsed.sorted);
			const unsortedView = Boolean(parsed.unsortedView);

			const rawMatch = parsed.match && typeof parsed.match === 'object' ? parsed.match : {};
			const validStatuses = ['idle', 'running', 'paused', 'ended'];
			const match = {
				status: validStatuses.includes(rawMatch.status) ? rawMatch.status : 'idle',
				startedAt: typeof rawMatch.startedAt === 'number' ? rawMatch.startedAt : null,
				elapsedMs: typeof rawMatch.elapsedMs === 'number' && rawMatch.elapsedMs >= 0 ? rawMatch.elapsedMs : 0,
				lastResumedAt: typeof rawMatch.lastResumedAt === 'number' ? rawMatch.lastResumedAt : null,
				turns: Number.isInteger(rawMatch.turns) && rawMatch.turns >= 0 ? rawMatch.turns : 0
			};

			const battleHistory = normalizeBattleHistory(parsed.battleHistory);
			const rawPreSort = parsed.preSort;
			const validPreSort = (
				rawPreSort &&
				Array.isArray(rawPreSort.red) && rawPreSort.red.length === 3 && rawPreSort.red.every(isValidDieValue) &&
				Array.isArray(rawPreSort.yellow) && rawPreSort.yellow.length === 3 && rawPreSort.yellow.every(isValidDieValue)
			) ? { red: [...rawPreSort.red], yellow: [...rawPreSort.yellow] } : null;
			const rawRes = parsed.battleResult;
			const validBattleResult = (
				rawRes &&
				Array.isArray(rawRes.duels) && rawRes.duels.length === 3 &&
				Number.isInteger(rawRes.atkLoss) && rawRes.atkLoss >= 0 &&
				Number.isInteger(rawRes.defLoss) && rawRes.defLoss >= 0 &&
				Number.isInteger(rawRes.duelsCount) && rawRes.duelsCount >= 0
			) ? {
				duels: rawRes.duels.map(d => d ? {
					r: d.r, y: d.y, atkWon: Boolean(d.atkWon), isTie: Boolean(d.isTie)
				} : null),
				atkLoss: rawRes.atkLoss,
				defLoss: rawRes.defLoss,
				duelsCount: rawRes.duelsCount
			} : null;
			const validFxKinds = ['massacre', 'blindado', 'blitzkrieg', 'muralha', 'fiasco', 'esmagadora', 'davi', 'milagre', 'humilhacao', 'conquista', 'stalingrado'];
			const rawFx = (parsed.battleFxKind === 'trap_banker' || parsed.battleFxKind === 'banker_trap' || parsed.battleFxKind === 'bunker_trap') ? 'stalingrado' : parsed.battleFxKind;
			const battleFxKind = validFxKinds.includes(rawFx)
				? rawFx
				: null;
			const splitRollButtons = Boolean(parsed.splitRollButtons);
			const rollButtonMode = ['all', 'split', 'hidden'].includes(parsed.rollButtonMode)
				? parsed.rollButtonMode
				: (parsed.splitRollButtons ? 'split' : 'all');
			const atkRolled = Boolean(parsed.atkRolled);
			const defRolled = Boolean(parsed.defRolled);
			const manualAtkRolled = Boolean(parsed.manualAtkRolled);
			const manualDefRolled = Boolean(parsed.manualDefRolled);
			return { playerColor, playerNick, atkActor, defActor, lastResetColor, red, yellow, trades, battleHistory, sorted, unsortedView, preSort: validPreSort, battleResult: validBattleResult, battleFxKind, splitRollButtons, rollButtonMode, atkRolled, defRolled, manualAtkRolled, manualDefRolled, match };
		} catch (err) {
			return defaultState();
		}
	}

	let legacyStateCache = null;
	try {
		const rawLegacy = localStorage.getItem(STORAGE_KEY);
		if (rawLegacy) legacyStateCache = JSON.parse(rawLegacy);
	} catch (_) {}

	let state = loadState();
	let prefs = loadPrefs(legacyStateCache);
	if (!localStorage.getItem(PREFS_STORAGE_KEY)) {
		savePrefs(prefs);
	}
	legacyStateCache = null;

	// =========================================================
	// MOTOR DE ÁUDIO OFFLINE (WEB AUDIO API)
	// =========================================================
	const SOUND_ON_SVG = `
		<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
			<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>
			<path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>
			<path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>
		</svg>
	`;

	const SOUND_OFF_SVG = `
		<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
			<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>
			<line x1="23" y1="9" x2="17" y2="15"/>
			<line x1="17" y1="9" x2="23" y2="15"/>
		</svg>
	`;

	let audioCtx = null;

	function getAudioCtx() {
		if (!prefs.soundEnabled) return null;
		try {
			const Ctx = window.AudioContext || window.webkitAudioContext;
			if (!Ctx) return null;
			if (!audioCtx) audioCtx = new Ctx();
			if (audioCtx.state === 'suspended') {
				audioCtx.resume().catch(() => {});
			}
			return audioCtx;
		} catch (err) {
			return null;
		}
	}

	function playTone(freqStart, freqEnd, duration, type = 'sine', gainPeak = 0.08, delay = 0) {
		const ctx = getAudioCtx();
		if (!ctx) return;
		try {
			const now = ctx.currentTime + delay;
			const osc = ctx.createOscillator();
			const gain = ctx.createGain();
			osc.type = type;
			osc.frequency.setValueAtTime(freqStart, now);
			if (freqEnd && freqEnd !== freqStart) {
				osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
			}
			gain.gain.setValueAtTime(0.0001, now);
			gain.gain.linearRampToValueAtTime(gainPeak, now + 0.008);
			gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

			osc.connect(gain);
			gain.connect(ctx.destination);
			osc.start(now);
			osc.stop(now + duration + 0.01);
		} catch (err) {}
	}

	function playNoiseBurst(filterFreq = 1800, duration = 0.04, gainPeak = 0.09, delay = 0, q = 1.8) {
		const ctx = getAudioCtx();
		if (!ctx) return;
		try {
			const now = ctx.currentTime + delay;
			const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * duration));
			const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
			const data = buffer.getChannelData(0);
			for (let i = 0; i < bufferSize; i++) {
				data[i] = Math.random() * 2 - 1;
			}
			const noise = ctx.createBufferSource();
			noise.buffer = buffer;

			const filter = ctx.createBiquadFilter();
			filter.type = 'bandpass';
			filter.frequency.setValueAtTime(filterFreq, now);
			filter.Q.setValueAtTime(q, now);

			const gain = ctx.createGain();
			gain.gain.setValueAtTime(gainPeak, now);
			gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

			noise.connect(filter);
			filter.connect(gain);
			gain.connect(ctx.destination);
			noise.start(now);
			noise.stop(now + duration + 0.01);
		} catch (err) {}
	}

	function playSound(type, delaySec = 0) {
		if (!prefs.soundEnabled) return;
		const delayMs = Math.max(0, Number(delaySec) || 0) * 1000;
	
		const run = () => {
			const ctx = getAudioCtx();
			if (!ctx) return;
	
			switch (type) {
				case 'rollAll': {
					// Pequeno jitter extra entre os "cliques" do combo
					const jitter = Math.floor(Math.random() * 65);
					setTimeout(() => {
						playTone(ctx, { freq: 210, endFreq: 130, duration: 0.08, gain: 0.08, type: 'triangle' });
					}, jitter);
					setTimeout(() => {
						playTone(ctx, { freq: 290, endFreq: 175, duration: 0.09, gain: 0.07, type: 'triangle' });
					}, 55 + jitter);
					break;
				}
				case 'die': {
					const jitter = 0.94 + Math.random() * 0.12;
					playNoiseBurst(1600 * jitter, 0.042, 0.11, 0, 1.9);
					playTone(220 * jitter, 110 * jitter, 0.04, 'triangle', 0.045, 0);
					break;
				}
				case 'sort':
					playTone(320, 680, 0.075, 'sine', 0.055, 0);
					playTone(760, 760, 0.035, 'triangle', 0.05, 0.07);
					break;
				case 'lock':
					playTone(150, 95, 0.055, 'triangle', 0.07, 0);
					break;
				case 'warn':
					playTone(440, 400, 0.06, 'sine', 0.055, 0);
					break;
				case 'reset':
					playTone(420, 180, 0.12, 'sine', 0.06, 0);
					break;
				case 'tradeAdd':
					playTone(523.25, 523.25, 0.065, 'sine', 0.06, 0);
					playTone(659.25, 659.25, 0.095, 'sine', 0.07, 0.06);
					break;
				case 'undo':
					playTone(420, 260, 0.07, 'sine', 0.055, 0);
					break;
				case 'clear':
					playTone(240, 110, 0.13, 'triangle', 0.07, 0);
					break;
				case 'turn':
					playTone(720, 560, 0.038, 'triangle', 0.05, 0);
					break;
				case 'matchStart':
					playTone(440, 587.33, 0.08, 'sine', 0.06, 0);
					break;
				case 'matchPause':
					playTone(440, 329.63, 0.08, 'sine', 0.055, 0);
					break;
				case 'matchEnd':
					playTone(329.63, 329.63, 0.08, 'triangle', 0.055, 0);
					playTone(220, 196, 0.15, 'triangle', 0.065, 0.085);
					break;
				case 'massacre':
					// Impacto grave (sub-kick) + rajada filtrada sem agudos estridentes
					playTone(135, 42, 0.24, 'sine', 0.16, 0);
					playNoiseBurst(520, 0.11, 0.13, 0.01, 1.1);
					// Acorde de poder grave (Fá/Dó / quinta encorpada)
					playTone(110, 110, 0.22, 'sawtooth', 0.045, 0.09);
					playTone(164.81, 164.81, 0.24, 'triangle', 0.08, 0.09);
					// Segundo golpe de confirmação
					playTone(146.83, 52, 0.26, 'sine', 0.14, 0.22);
					playTone(220, 220, 0.28, 'triangle', 0.075, 0.24);
					break;
				case 'blindado':
					playTone(190, 95, 0.11, 'triangle', 0.09, 0);
					playTone(280, 140, 0.14, 'sawtooth', 0.045, 0.07);
					playTone(140, 85, 0.16, 'triangle', 0.085, 0.15);
					break;
				case 'blitzkrieg':
					playTone(165, 38, 0.32, 'sine', 0.18, 0);
					playNoiseBurst(780, 0.16, 0.14, 0.02, 1.2);
					playTone(220, 110, 0.22, 'sawtooth', 0.06, 0.12);
					playTone(330, 165, 0.25, 'triangle', 0.08, 0.22);
					break;
				case 'muralha':
					// Impacto de escudo maciço + acorde dourado
					playTone(120, 48, 0.26, 'sine', 0.16, 0);
					playNoiseBurst(620, 0.12, 0.12, 0.01, 1.3);
					playTone(293.66, 293.66, 0.28, 'triangle', 0.09, 0.06);
					playTone(440, 440, 0.3, 'triangle', 0.085, 0.11);
					playTone(587.33, 587.33, 0.34, 'sine', 0.09, 0.16);
					playTone(880, 880, 0.38, 'sine', 0.075, 0.22);
					break;
				case 'fiasco':
					playTone(180, 75, 0.22, 'triangle', 0.07, 0);
					break;
				case 'esmagadora':
					playTone(150, 44, 0.28, 'sine', 0.17, 0);
					playNoiseBurst(680, 0.14, 0.13, 0.01, 1.2);
					playTone(220, 110, 0.22, 'sawtooth', 0.055, 0.1);
					break;
				case 'davi':
					playTone(392, 587.33, 0.14, 'triangle', 0.08, 0);
					playTone(587.33, 880, 0.22, 'sine', 0.08, 0.1);
					break;
				case 'milagre':
					playTone(523.25, 523.25, 0.2, 'sine', 0.08, 0);
					playTone(659.25, 659.25, 0.24, 'triangle', 0.08, 0.08);
					playTone(1046.5, 1046.5, 0.34, 'sine', 0.07, 0.16);
					break;
				case 'conquista':
					playTone(392, 523.25, 0.09, 'triangle', 0.07, 0);
					playTone(523.25, 659.25, 0.14, 'sine', 0.07, 0.08);
					break;
				case 'humilhacao':
					playTone(220, 110, 0.18, 'sawtooth', 0.06, 0);
					playTone(146.83, 82.41, 0.26, 'triangle', 0.08, 0.1);
					break;
				case 'stalingrado':
					// Clink metálico duplo de cofre + fechamento grave
					playTone(880, 1174.66, 0.06, 'triangle', 0.065, 0);
					playTone(1046.5, 1396.91, 0.07, 'triangle', 0.065, 0.08);
					playTone(140, 48, 0.28, 'sine', 0.16, 0.18);
					playNoiseBurst(700, 0.09, 0.11, 0.18, 1.4);
					break;
				case 'audit':
					playTone(587.33, 587.33, 0.06, 'sine', 0.045, 0);
					playTone(880, 880, 0.09, 'sine', 0.045, 0.055);
					break;
			}
		};
	
		if (delayMs > 0) setTimeout(run, delayMs);
		else run();
	}

	// =========================================================
	// MOTOR DE VIBRAÇÃO TÁTIL (VIBRATION API - ANDROID/COMPATÍVEIS)
	// =========================================================
	const VIBRATE_ON_SVG = `
		<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
			<rect x="7" y="4" width="10" height="16" rx="2"/>
			<path d="M3 8v8M21 8v8"/>
		</svg>
	`;

	const VIBRATE_OFF_SVG = `
		<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
			<rect x="7" y="4" width="10" height="16" rx="2"/>
			<line x1="2" y1="2" x2="22" y2="22"/>
		</svg>
	`;

	const VIBRATE_PATTERNS = {
		die: 18,
		rollAll: [20, 30, 20, 30, 45],
		sort: [15, 25, 15],
		lock: [35, 35, 35],
		warn: 25,
		reset: 60,
		tradeAdd: [20, 40, 30],
		undo: 15,
		clear: 70,
		turn: 15,
		matchStart: [18, 25, 18],
		matchPause: 25,
		matchEnd: [45, 40, 65],
		massacre: [45, 25, 65, 25, 110],
		blindado: [55, 30, 55],
		blitzkrieg: [60, 25, 80, 25, 130],
		muralha: [55, 25, 80, 25, 130],
		fiasco: [25, 50, 25],
		esmagadora: [50, 20, 80, 20, 100],
		davi: [25, 25, 45, 25, 70],
		milagre: [35, 30, 55, 30, 90],
		conquista: [25, 20, 40],
		humilhacao: [45, 35, 45, 35, 45],
		stalingrado: [30, 40, 75],
		audit: [12, 20, 12]
	};

	function supportsVibration() {
		return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
	}

	function vibratePattern(pattern) {
		if (!prefs.vibrateEnabled || !supportsVibration()) return false;
		try {
			return Boolean(navigator.vibrate(pattern));
		} catch (err) {
			return false;
		}
	}

	function vibrateAction(name) {
		if (!prefs.vibrateEnabled) return;
		const pattern = VIBRATE_PATTERNS[name];
		if (pattern !== undefined) vibratePattern(pattern);
	}

	const SOUND_VIBRATE_SVG = `
		<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
			<!-- Alto-falante à esquerda -->
			<polygon points="8 6 4 9.5 1.5 9.5 1.5 14.5 4 14.5 8 18 8 6"/>
			<path d="M10.5 9.5a3.5 3.5 0 0 1 0 5"/>
			<!-- Celular vibrando à direita -->
			<rect x="14.5" y="5.5" width="5.5" height="13" rx="1.4"/>
			<path d="M22.2 8.5v7"/>
		</svg>
	`;

	function updateAudioVibrateButton() {
		const btn = document.getElementById('btn-sound');
		if (!btn) return;
		const sOn = Boolean(prefs.soundEnabled);
		const vOn = Boolean(prefs.vibrateEnabled);

		btn.classList.remove('active', 'vibrate-only', 'muted');

		let label = '';
		if (sOn && vOn) {
			btn.innerHTML = SOUND_VIBRATE_SVG;
			btn.classList.add('active');
			label = 'Modo atual: Som + Vibração (toque para alternar)';
		} else if (sOn && !vOn) {
			btn.innerHTML = SOUND_ON_SVG;
			btn.classList.add('active');
			label = 'Modo atual: Som (toque para alternar)';
		} else if (!sOn && vOn) {
			btn.innerHTML = VIBRATE_ON_SVG;
			btn.classList.add('vibrate-only');
			label = 'Modo atual: Vibração (toque para alternar)';
		} else {
			btn.innerHTML = SOUND_OFF_SVG;
			btn.classList.add('muted');
			label = 'Modo atual: Silencioso / Nenhum (toque para alternar)';
		}

		btn.title = label;
		btn.setAttribute('aria-label', label);
	}

	function cycleAudioVibrateMode() {
		const sOn = Boolean(prefs.soundEnabled);
		const vOn = Boolean(prefs.vibrateEnabled);

		if (sOn && vOn) {
			// 1. Som + Vibração -> 2. Só Som
			prefs.soundEnabled = true;
			prefs.vibrateEnabled = false;
			if (supportsVibration()) {
				try { navigator.vibrate(0); } catch (_) {}
			}
			playSound('turn');
			showToast('Modo: Apenas Som');
		} else if (sOn && !vOn) {
			// 2. Só Som -> 3. Só Vibração
			prefs.soundEnabled = false;
			prefs.vibrateEnabled = true;
			vibratePattern([18, 25, 18]);
			showToast('Modo: Apenas Vibração');
		} else if (!sOn && vOn) {
			// 3. Só Vibração -> 4. Nenhum
			prefs.soundEnabled = false;
			prefs.vibrateEnabled = false;
			if (supportsVibration()) {
				try { navigator.vibrate(0); } catch (_) {}
			}
			showToast('Modo: Nenhum (Silencioso)');
		} else {
			// 4. Nenhum -> 1. Som + Vibração
			prefs.soundEnabled = true;
			prefs.vibrateEnabled = true;
			playSound('turn');
			showToast('Modo: Som + Vibração');
		}

		savePrefs(prefs);
		updateAudioVibrateButton();
	}


	let isApplyingRemoteState = false;

	function saveState() {
		try {
			localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
			const pill = document.getElementById('save-pill');
			if (pill) {
				pill.classList.add('show');
				clearTimeout(savePillTimer);
				savePillTimer = setTimeout(() => pill.classList.remove('show'), 1100);
			}
		} catch (err) {}

		if (!isApplyingRemoteState && typeof broadcastRoomState === 'function') {
			broadcastRoomState();
		}
	}

	function getTradeValue(tradeNumber) {
		const fixed = [4, 6, 8, 10, 12];
		if (tradeNumber <= 0) return 0;
		if (tradeNumber <= fixed.length) return fixed[tradeNumber - 1];
		return 15 + (tradeNumber - 6) * 5;
	}

	function syncResetConfirmVisual() {
		const active = Boolean(isResetConfirming);
		const card = document.querySelector('.battle-card');
		const btnReset = document.getElementById('btn-reset');
		const rollIds = ['btn-roll-all', 'btn-roll-atk', 'btn-roll-def'];
  
		if (card) {
			card.classList.toggle('reset-pending', active);
			if (active) card.setAttribute('data-reset-confirm', '1');
			else card.removeAttribute('data-reset-confirm');
		}
  
		if (active) {
			rollIds.forEach(id => {
				const el = document.getElementById(id);
				if (!el) return;
				el.disabled = true;
				el.setAttribute('aria-disabled', 'true');
				el.style.opacity = '0.42';
				el.style.pointerEvents = 'none';
			});
		} else {
			rollIds.forEach(id => {
				const el = document.getElementById(id);
				if (!el) return;
				el.style.pointerEvents = '';
			});
			updateRollButtonsUI();
		}
  
		document.querySelectorAll('.die').forEach(die => {
			die.setAttribute('aria-disabled', String(active));
			die.style.pointerEvents = active ? 'none' : '';
			die.style.opacity = active ? '0.65' : '';
		});
  
		if (!btnReset) return;
		if (active) {
			btnReset.classList.add('btn-confirm-reset');
			btnReset.setAttribute('data-confirming', '1');
			btnReset.setAttribute('aria-pressed', 'true');
			btnReset.style.background = '#dc2626';
			btnReset.style.borderColor = '#fca5a5';
			btnReset.style.color = '#ffffff';
			btnReset.style.boxShadow = '0 0 0 3px rgba(220, 38, 38, 0.38)';
			btnReset.title = 'Clique novamente para confirmar o reset';
			btnReset.innerHTML = `<span style="font-size:11px;font-weight:800;">Reset?</span>`;
		} else {
			btnReset.classList.remove('btn-confirm-reset');
			btnReset.removeAttribute('data-confirming');
			btnReset.removeAttribute('aria-pressed');
			btnReset.style.background = '';
			btnReset.style.borderColor = '';
			btnReset.style.color = '';
			btnReset.style.boxShadow = '';
			btnReset.title = 'Resetar dados';
		}
	}
  
	function clearResetConfirm() {
		if (resetConfirmTimer) {
			clearTimeout(resetConfirmTimer);
			resetConfirmTimer = null;
		}
		isResetConfirming = false;
		syncResetConfirmVisual();
		updateResetButtonState();
	}

	function clearRollAllConfirm() {
		if (rollAllConfirmTimer) {
			clearTimeout(rollAllConfirmTimer);
			rollAllConfirmTimer = null;
		}
		isRollAllConfirming = false;
		const btn = document.getElementById('btn-roll-all');
		if (btn) {
			btn.classList.remove('btn-confirm-reset');
		}
		updateRollButtonsUI();
	}

	function clearMatchEndConfirm() {
		if (matchEndConfirmTimer) {
			clearTimeout(matchEndConfirmTimer);
			matchEndConfirmTimer = null;
		}
		isMatchEndConfirming = false;
		const btn = document.getElementById('btn-match-end');
		if (btn) {
			btn.classList.remove('btn-confirm-reset');
			btn.textContent = 'Encerrar';
		}
	}

	function clearBattleHistClearConfirm() {
		if (battleHistClearConfirmTimer) {
			clearTimeout(battleHistClearConfirmTimer);
			battleHistClearConfirmTimer = null;
		}
		isBattleHistClearConfirming = false;
		const btn = document.getElementById('btn-battle-hist-clear');
		if (btn) {
			btn.classList.remove('btn-confirm-reset');
			btn.textContent = 'Limpar';
		}
	}

	function clearAllConfirms() {
		clearResetConfirm();
		clearRollAllConfirm();
		clearMatchEndConfirm();
		clearBattleHistClearConfirm();
	}

	function updateResetButtonState() {
		const btn = document.getElementById('btn-reset');
		if (!btn) return;
		const anyActive = [...state.red, ...state.yellow].some(v => v !== null);
		btn.disabled = !anyActive;
		if (!anyActive && isResetConfirming) clearResetConfirm();

		if (!isResetConfirming) {
			const dotHtml = state.lastResetColor && ARMY_COLORS[state.lastResetColor]
				? `<span class="army-dot ${state.lastResetColor} reset-by-dot" title="Último reset: Exército ${ARMY_COLORS[state.lastResetColor]}" aria-hidden="true"></span>`
				: '';
			btn.innerHTML = RESET_DEFAULT_HTML + dotHtml;
		}
	}


	function triggerLockShake(color, index) {
		const selector = `.die[data-color="${color}"][data-index="${index}"]`;
		const el = document.querySelector(selector);
		if (!el) return;

		if (shakeTimers[color][index]) clearTimeout(shakeTimers[color][index]);
		el.classList.remove('locked-shake');
		void el.offsetWidth;
		el.classList.add('locked-shake');

		shakeTimers[color][index] = setTimeout(() => {
			const current = document.querySelector(selector);
			if (current) current.classList.remove('locked-shake');
			shakeTimers[color][index] = null;
		}, 260);
	}

	function renderDiePipsOnly(el, color, value) {
		if (!el || value === null) return;
		el.querySelectorAll('.pip, .die-lock-icon, .die-empty-mark').forEach(node => node.remove());
		const holdSvg = el.querySelector('.die-hold-svg');
		const coords = PIP_COORDS[value] || [];
		for (let i = 0; i < coords.length; i++) {
			const [row, col] = coords[i];
			const pip = document.createElement('span');
			pip.className = 'pip';
			pip.style.gridRow = String(row);
			pip.style.gridColumn = String(col);
			if (holdSvg) el.insertBefore(pip, holdSvg);
			else el.appendChild(pip);
		}
		const lockIcon = document.createElement('span');
		lockIcon.className = 'die-lock-icon';
		lockIcon.setAttribute('aria-hidden', 'true');
		lockIcon.innerHTML = `<svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`;
		if (holdSvg) el.insertBefore(lockIcon, holdSvg);
		else el.appendChild(lockIcon);
	}

	function animateDie(color, index) {
		const selector = `.die[data-color="${color}"][data-index="${index}"]`;
		const el = document.querySelector(selector);
		if (!el) return;

		const finalVal = state[color][index];
		if (finalVal === null) return;

		el.classList.remove('rolling');
		void el.offsetWidth;
		el.classList.add('rolling');

		let ticks = 0;
		const shuffleInterval = setInterval(() => {
			const current = document.querySelector(selector);
			const latestVal = state[color][index];
			if (!current || latestVal === null || ticks >= 4) {
				clearInterval(shuffleInterval);
				if (current && latestVal !== null) renderDiePipsOnly(current, color, latestVal);
				return;
			}
			const fakeVal = Math.floor(Math.random() * 6) + 1;
			renderDiePipsOnly(current, color, fakeVal);
			ticks++;
		}, 70);

		setTimeout(() => {
			clearInterval(shuffleInterval);
			const current = document.querySelector(selector);
			const latestVal = state[color][index];
			if (current) {
				if (latestVal !== null) renderDiePipsOnly(current, color, latestVal);
				current.classList.remove('rolling');
			}
		}, 700);
	}

	function cancelDieHold(color, index, showFeedback = false) {
		const h = holdState[color][index];
		if (!h) return;
		if (h.rafId) cancelAnimationFrame(h.rafId);
		holdState[color][index] = null;

		const selector = `.die[data-color="${color}"][data-index="${index}"]`;
		const el = document.querySelector(selector);
		if (el) {
			el.classList.remove('holding');
			const prog = el.querySelector('.ring-progress');
			if (prog) prog.style.strokeDashoffset = '100';
		}
		if (showFeedback) {
			playSound('lock');
			triggerLockShake(color, index);
			showToast('Segure para limpar este dado');
		}
	}

	function cancelAllDieHolds() {
		['red', 'yellow'].forEach(color => {
			for (let i = 0; i < 3; i++) cancelDieHold(color, i, false);
		});
	}

	function startDieHold(color, index, pointerId) {
		clearAllConfirms();
		const value = state[color][index];

		if (state.sorted) {
			playSound('lock');
			triggerLockShake(color, index);
			showToast('Batalha travada — use Resetar');
			return;
		}

		if (value === null) {
			rollDie(color, index);
			return;
		}

		cancelAllDieHolds();

		const startTs = performance.now();
		const selector = `.die[data-color="${color}"][data-index="${index}"]`;
		const el = document.querySelector(selector);
		if (el) {
			el.classList.add('holding');
			const prog = el.querySelector('.ring-progress');
			if (prog) prog.style.strokeDashoffset = '96';
		}
		vibratePattern(12);

		const entry = { pointerId, rafId: null, completed: false };
		holdState[color][index] = entry;

		const tick = (now) => {
			if (holdState[color][index] !== entry) return;
			const progress = Math.min(1, (now - startTs) / HOLD_UNLOCK_MS);
			const currentEl = document.querySelector(selector);
			if (currentEl) {
				const prog = currentEl.querySelector('.ring-progress');
				if (prog) prog.style.strokeDashoffset = String((1 - progress) * 100);
			}
			if (progress >= 1) {
				entry.completed = true;
				cancelDieHold(color, index, false);
				clearDie(color, index);
				return;
			}
			entry.rafId = requestAnimationFrame(tick);
		};

		entry.rafId = requestAnimationFrame(tick);
	}

	function buildDie(color, index, value, outcomeClass) {
		const btn = document.createElement('button');
		btn.type = 'button';
		btn.dataset.color = color;
		btn.dataset.index = String(index);
		btn.setAttribute(
			'aria-label',
			`Dado ${color === 'red' ? 'de ataque' : 'de defesa'} ${index + 1}${value ? ', valor ' + value : ', vazio'}`
		);

		if (value === null) {
			btn.className = `die neutral${state.sorted ? ' locked-state' : ''}`;
			const mark = document.createElement('span');
			mark.className = 'die-empty-mark';
			mark.textContent = '?';
			btn.appendChild(mark);
			if (state.sorted) {
				const lockIcon = document.createElement('span');
				lockIcon.className = 'die-lock-icon';
				lockIcon.setAttribute('aria-hidden', 'true');
				lockIcon.innerHTML = `<svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`;
				btn.appendChild(lockIcon);
			}
		} else {
			btn.className = `die ${color}${outcomeClass ? ' ' + outcomeClass : ''}`;
			const coords = PIP_COORDS[value] || [];
			for (let i = 0; i < coords.length; i++) {
				const [row, col] = coords[i];
				const pip = document.createElement('span');
				pip.className = 'pip';
				pip.style.gridRow = String(row);
				pip.style.gridColumn = String(col);
				btn.appendChild(pip);
			}

			const lockIcon = document.createElement('span');
			lockIcon.className = 'die-lock-icon';
			lockIcon.setAttribute('aria-hidden', 'true');
			lockIcon.innerHTML = `<svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`;
			btn.appendChild(lockIcon);
		}

		const ns = 'http://www.w3.org/2000/svg';
		const holdSvg = document.createElementNS(ns, 'svg');
		holdSvg.setAttribute('class', 'die-hold-svg');
		holdSvg.setAttribute('viewBox', '0 0 100 100');
		holdSvg.setAttribute('aria-hidden', 'true');

		const track = document.createElementNS(ns, 'rect');
		track.setAttribute('class', 'ring-track');
		track.setAttribute('x', '3');
		track.setAttribute('y', '3');
		track.setAttribute('width', '94');
		track.setAttribute('height', '94');
		track.setAttribute('rx', '21');
		track.setAttribute('ry', '21');

		const prog = document.createElementNS(ns, 'rect');
		prog.setAttribute('class', 'ring-progress');
		prog.setAttribute('x', '3');
		prog.setAttribute('y', '3');
		prog.setAttribute('width', '94');
		prog.setAttribute('height', '94');
		prog.setAttribute('rx', '21');
		prog.setAttribute('ry', '21');
		prog.setAttribute('pathLength', '100');
		prog.style.strokeDasharray = '100';
		prog.style.strokeDashoffset = '100';

		holdSvg.appendChild(track);
		holdSvg.appendChild(prog);
		btn.appendChild(holdSvg);

		btn.addEventListener('pointerdown', (e) => {
			if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
			e.preventDefault();
			try { btn.setPointerCapture(e.pointerId); } catch (_) {}
			startDieHold(color, index, e.pointerId);
		});

		const finishHold = (e) => {
			const h = holdState[color][index];
			if (!h || h.pointerId !== e.pointerId) return;
			cancelDieHold(color, index, !h.completed && state[color][index] !== null && !state.sorted);
		};
		btn.addEventListener('pointerup', finishHold);
		btn.addEventListener('pointercancel', finishHold);
		btn.addEventListener('contextmenu', (e) => e.preventDefault());
		return btn;
	}

	function buildLossCapsule(side, label, losses) {
		const ariaSide = side === 'atk' ? 'Ataque' : 'Defesa';
		const numText = losses > 0 ? `-${losses}` : '0';

		let tokensHtml = '';
		if (losses > 0) {
			for (let i = 0; i < losses; i++) {
				tokensHtml += `<span class="soldier-token" aria-hidden="true">${SOLDIER_ICON_SVG}<span class="x-mark">×</span></span>`;
			}
		} else {
			tokensHtml = `<span class="no-loss-label">Sem perdas</span>`;
		}

		return `
			<div class="loss-capsule ${side}${losses === 0 ? ' zero' : ''}" aria-label="${ariaSide} perdeu ${losses} exército${losses === 1 ? '' : 's'}">
				<span class="capsule-tag">${label}</span>
				<div class="capsule-main">
					${SKULL_SVG}
					<span class="capsule-num">${numText}</span>
				</div>
				<div class="capsule-tokens">${tokensHtml}</div>
			</div>
		`;
	}

	let specialFxTimer = null;
	let isRevealPending = false;
	let revealResultTimer = null;

	function clearRevealTimer() {
		if (revealResultTimer) {
			clearTimeout(revealResultTimer);
			revealResultTimer = null;
		}
		isRevealPending = false;
	}

	function scheduleResultReveal(delayMs = 620) {
		if (revealResultTimer) clearTimeout(revealResultTimer);
		isRevealPending = true;
		revealResultTimer = setTimeout(() => {
			revealResultTimer = null;
			isRevealPending = false;
			renderDice();
		}, delayMs);
	}

	function getSpecialOutcome(res) {
		if (!res || res.duelsCount < 1 || !Array.isArray(res.duels)) return null;
		const redVals = state.red.filter(v => v !== null);
		const yellowVals = state.yellow.filter(v => v !== null);
		if (redVals.length === 0 || yellowVals.length === 0) return null;

		const rAll6 = redVals.every(v => v === 6);
		const yAll6 = yellowVals.every(v => v === 6);
		const rAll1 = redVals.every(v => v === 1);
		const yAll1 = yellowVals.every(v => v === 1);
		const rMax = Math.max(...redVals);
		const yMax = Math.max(...yellowVals);

		// 1. LENDÁRIOS (3x3 exatos / mínimo 4 dados no Fiasco)
		if (redVals.length === 3 && yellowVals.length === 3 && rAll6 && yAll6) return 'stalingrado';
		if (rAll1 && yAll1 && (redVals.length + yellowVals.length >= 4)) return 'fiasco';
		if (redVals.length === 3 && yellowVals.length === 3 && rAll6 && yAll1) return 'blitzkrieg';
		if (redVals.length === 3 && yellowVals.length === 3 && yAll6 && rAll1) return 'muralha';

		// 2. SITUACIONAIS DE DESTAQUE
		// Conquista Esmagadora (ataque maior vence todos os duelos contra 2+ dados com 6 vs <=2)
		if (redVals.length > yellowVals.length && yellowVals.length >= 2 && res.atkLoss === 0 && res.defLoss === res.duelsCount) {
			if (rMax === 6 && yMax <= 2) return 'esmagadora';
		}

		// Milagre no Empate (defesa em desvantagem empata no 6 e não perde nada)
		if (yellowVals.length < redVals.length && res.defLoss === 0 && res.duels.some(d => d && d.isTie && d.r === 6 && d.y === 6)) {
			return 'milagre';
		}

		// Davi x Golias (1 dado vencendo 2 ou 3 dados, com pelo menos um 6 na mesa)
		if ((redVals.length === 1 && yellowVals.length >= 2 && res.defLoss === 1 && res.atkLoss === 0) ||
			(yellowVals.length === 1 && redVals.length >= 2 && res.atkLoss === 1 && res.defLoss === 0)) {
			if (yMax === 6 || rMax === 6) return 'davi';
		}

		// Humilhação (ataque em vantagem numérica perde todos os duelos contra 2+ dados)
		if (redVals.length > yellowVals.length && yellowVals.length >= 2 && res.defLoss === 0 && res.atkLoss === res.duelsCount) {
			return 'humilhacao';
		}

		// 3. VITÓRIAS LIMPAS EM BATALHA COMPLETA (3x3)
		if (res.duelsCount === 3 && redVals.length === 3 && yellowVals.length === 3 && res.atkLoss === 0 && res.defLoss === 3) {
			return 'massacre';
		}
		if (res.duelsCount === 3 && redVals.length === 3 && yellowVals.length === 3 && res.atkLoss === 3 && res.defLoss === 0) {
			return 'blindado';
		}

		// 4. PADRÃO DE AVANÇO
		if (yellowVals.length > 0 && res.defLoss === yellowVals.length) {
			return 'conquista';
		}

		return null;
	}


	function createCrackOverlay(color) {
		const ns = 'http://www.w3.org/2000/svg';
		const svg = document.createElementNS(ns, 'svg');
		svg.setAttribute('class', 'die-crack-svg');
		svg.setAttribute('viewBox', '0 0 100 100');
		svg.setAttribute('aria-hidden', 'true');

		const strokeColor = color === 'yellow' ? 'rgba(69, 26, 3, 0.92)' : 'rgba(254, 202, 202, 0.9)';
		const glowColor = color === 'yellow' ? 'rgba(255, 255, 255, 0.45)' : 'rgba(15, 23, 42, 0.72)';

		const paths = [
			'M 12 8 L 36 32 L 28 54 L 54 74 L 44 95',
			'M 36 32 L 66 24 L 88 10',
			'M 54 74 L 82 66 L 94 90',
			'M 28 54 L 8 68'
		];

		paths.forEach((d, i) => {
			const shadow = document.createElementNS(ns, 'path');
			shadow.setAttribute('d', d);
			shadow.setAttribute('fill', 'none');
			shadow.setAttribute('stroke', glowColor);
			shadow.setAttribute('stroke-width', i === 0 ? '4.8' : '3.6');
			shadow.setAttribute('stroke-linecap', 'round');
			shadow.setAttribute('stroke-linejoin', 'round');
			svg.appendChild(shadow);

			const line = document.createElementNS(ns, 'path');
			line.setAttribute('d', d);
			line.setAttribute('fill', 'none');
			line.setAttribute('stroke', strokeColor);
			line.setAttribute('stroke-width', i === 0 ? '2.4' : '1.7');
			line.setAttribute('stroke-linecap', 'round');
			line.setAttribute('stroke-linejoin', 'round');
			svg.appendChild(line);
		});

		return svg;
	}
	//Parte 2/3 (linhas 1227–2399)
	function applyCrackedDice(kind) {
		document.querySelectorAll('.die-crack-svg').forEach(n => n.remove());
		document.querySelectorAll('.die.cracked-yellow, .die.cracked-red').forEach(d => {
			d.classList.remove('cracked-yellow', 'cracked-red');
		});
		if (!kind || !prefs.battleEffectsEnabled) return;

		const targetColor = (kind === 'massacre' || kind === 'blitzkrieg' || kind === 'esmagadora')
			? 'yellow'
			: (kind === 'blindado' || kind === 'muralha' ? 'red' : null);
		if (!targetColor) return;

		document.querySelectorAll(`.die.${targetColor}`).forEach((d, idx) => {
			d.classList.add(`cracked-${targetColor}`);
			d.appendChild(createCrackOverlay(targetColor));
			d.style.animationDelay = `${idx * 55}ms`;
		});
	}
	
	let fxOverlayTimer = null;

	const BATTLE_FX_THEME = {
		blitzkrieg: 'theme-red',
		massacre: 'theme-red',
		esmagadora: 'theme-red',
		conquista: 'theme-red',
		muralha: 'theme-gold',
		blindado: 'theme-gold',
		fiasco: 'theme-gold',
		stalingrado: 'theme-gold',
		davi: 'theme-cyan',
		milagre: 'theme-emerald',
		humilhacao: 'theme-purple'
	};

	function hideBattleFxOverlay() {
		if (fxOverlayTimer) {
			clearTimeout(fxOverlayTimer);
			fxOverlayTimer = null;
		}
		const overlay = document.getElementById('battle-fx-overlay');
		if (overlay) overlay.classList.remove('show');
	}

	function showBattleFxOverlay(kind, meta, durationMs = 2400) {
		const overlay = document.getElementById('battle-fx-overlay');
		const card = document.getElementById('battle-fx-card');
		const kicker = document.getElementById('battle-fx-kicker');
		const heading = document.getElementById('battle-fx-heading');
		const desc = document.getElementById('battle-fx-desc');
		if (!overlay || !card || !meta) return;

		hideBattleFxOverlay();

		const parts = meta.label.split(' • ');
		kicker.textContent = parts[1] || 'Evento de Batalha';
		heading.textContent = parts[0];
		const toastParts = meta.toast.split('! ');
		desc.textContent = toastParts[1] || meta.toast;

		card.className = `battle-fx-card ${BATTLE_FX_THEME[kind] || 'theme-gold'}`;
		void overlay.offsetWidth;
		overlay.classList.add('show');

		fxOverlayTimer = setTimeout(hideBattleFxOverlay, durationMs);
	}

	const fxOverlayEl = document.getElementById('battle-fx-overlay');
	if (fxOverlayEl) {
		fxOverlayEl.addEventListener('pointerdown', hideBattleFxOverlay);
	}

	function triggerSpecialBattleEffect(kind, delayMs = 0, persist = true) {
		if (!kind || !prefs.battleEffectsEnabled) return;
		if (specialFxTimer) {
			clearTimeout(specialFxTimer);
			specialFxTimer = null;
		}
		const run = () => {
			const banner = document.getElementById('result-banner');
			const pill = document.getElementById('result-special-pill');
			if (!banner || !pill) return;

			state.battleFxKind = kind;
			if (persist) saveState();

			banner.classList.remove('fx-massacre', 'fx-blindado', 'fx-blitzkrieg', 'fx-muralha', 'fx-fiasco', 'fx-esmagadora', 'fx-davi', 'fx-milagre', 'fx-humilhacao', 'fx-conquista', 'fx-stalingrado');
			pill.className = 'result-special-pill show';
			void banner.offsetWidth;

			const meta = BATTLE_FX_META[kind];
			if (meta) {
				pill.textContent = meta.label;
				pill.classList.add(meta.pillClass);
				banner.classList.add(meta.bannerClass);
				if (kind === 'massacre' || kind === 'blitzkrieg' || kind === 'esmagadora') {
					document.querySelectorAll('.die.red').forEach((d, idx) => {
						d.classList.remove('massacre-die');
						void d.offsetWidth;
						setTimeout(() => d.classList.add('massacre-die'), idx * 70);
					});
					applyCrackedDice('massacre');
				} else if (kind === 'muralha') {
					document.querySelectorAll('.die.yellow').forEach((d, idx) => {
						d.classList.remove('muralha-die');
						void d.offsetWidth;
						setTimeout(() => d.classList.add('muralha-die'), idx * 70);
					});
					applyCrackedDice('blindado');
				} else if (kind === 'blindado') {
					applyCrackedDice('blindado');
				} else if (kind === 'stalingrado') {
					document.querySelectorAll('.die.red, .die.yellow').forEach((d, idx) => {
						d.classList.remove('stalingrado-die');
						void d.offsetWidth;
						setTimeout(() => d.classList.add('stalingrado-die'), idx * 55);
					});
					applyCrackedDice('blindado');
				}
				playSound(meta.sound);
				showBattleFxOverlay(kind, meta, 4_000);
			}
			specialFxTimer = null;
		};
		if (delayMs > 0) specialFxTimer = setTimeout(run, delayMs);
		else run();
	}

	const prevLossMarkers = {
		atk: [false, false, false],
		def: [false, false, false]
	};

	let peekedBattle = null;

	function renderDice() {
		const rowsContainer = document.getElementById('duel-rows');
		const banner = document.getElementById('result-banner');
		const summary = document.getElementById('result-summary');

		rowsContainer.innerHTML = '';

		const isPeeking = Boolean(peekedBattle);
		const battleCard = document.querySelector('.battle-card');
		const peekPill = document.getElementById('history-peek-pill');
		if (battleCard) battleCard.classList.toggle('is-history-peek', isPeeking);
		if (peekPill) {
			if (isPeeking) {
				peekPill.textContent = `Histórico ${peekedBattle.label || ''}`.trim();
				peekPill.classList.add('show');
			} else {
				peekPill.textContent = '';
				peekPill.classList.remove('show');
			}
		}
		
		const lockedResult = isPeeking ? peekedBattle.battleResult : state.battleResult;
		const showBattleResult = Boolean(lockedResult && lockedResult.duelsCount > 0) && (isPeeking || !isRevealPending);
		const isUnsortedView = !isPeeking && Boolean(state.unsortedView);
		const nextLossMarkers = {
			atk: [false, false, false],
			def: [false, false, false]
		};

		const displayRed = isPeeking
			? peekedBattle.red
			: ((isUnsortedView && state.preSort) ? state.preSort.red : state.red);
		const displayYellow = isPeeking
			? peekedBattle.yellow
			: ((isUnsortedView && state.preSort) ? state.preSort.yellow : state.yellow);

		for (let i = 0; i < 3; i++) {
			const r = displayRed[i];
			const y = displayYellow[i];

			let redOutcome = '';
			let yellowOutcome = '';
			let badgeClass = 'duel-badge';
			let badgeText = 'vs';

			const d = (!isUnsortedView && showBattleResult && lockedResult.duels) ? lockedResult.duels[i] : null;
			if (d) {
				if (d.atkWon) {
					badgeClass = 'duel-badge atk-win';
					badgeText = `${d.r}×${d.y}\nATK`;
					redOutcome = 'win';
					yellowOutcome = 'loss';
				} else {
					badgeClass = 'duel-badge def-win';
					badgeText = d.isTie ? `${d.r}×${d.y}\nEMP` : `${d.r}×${d.y}\nDEF`;
					yellowOutcome = 'win';
					redOutcome = 'loss';
				}
			}

			const row = document.createElement('div');
			row.className = 'duel-row';

			const buildSideLossMarker = (side, show) => {
				const wasVisible = Boolean(prevLossMarkers[side][i]);
				nextLossMarkers[side][i] = Boolean(show);
				const animClass = show ? (wasVisible ? ' fade-cycle' : ' fade-in') : ' empty';
				const marker = document.createElement('span');
				marker.className = `die-loss-marker ${side}${animClass}`;
				marker.setAttribute('aria-hidden', 'true');
				if (show) {
					marker.innerHTML = SKULL_SVG;
					marker.style.animationDelay = `${i * 75}ms`;
				}
				return marker;
			};

			const leftSlot = document.createElement('div');
			leftSlot.className = 'die-slot';
			leftSlot.appendChild(buildSideLossMarker('atk', redOutcome === 'loss'));
			leftSlot.appendChild(buildDie('red', i, r, redOutcome));

			const badge = document.createElement('div');
			badge.className = badgeClass;
			badge.textContent = badgeText;

			const rightSlot = document.createElement('div');
			rightSlot.className = 'die-slot';
			rightSlot.appendChild(buildDie('yellow', i, y, yellowOutcome));
			rightSlot.appendChild(buildSideLossMarker('def', yellowOutcome === 'loss'));

			row.appendChild(leftSlot);
			row.appendChild(badge);
			row.appendChild(rightSlot);
			rowsContainer.appendChild(row);
		}

		const activeFx = isPeeking ? peekedBattle.fx : state.battleFxKind;
		const specialPill = document.getElementById('result-special-pill');
		banner.classList.remove('fx-massacre', 'fx-blindado', 'fx-blitzkrieg', 'fx-muralha', 'fx-fiasco', 'fx-esmagadora', 'fx-davi', 'fx-milagre', 'fx-humilhacao', 'fx-conquista', 'fx-stalingrado');
		if (showBattleResult) {
			banner.classList.add('show');
			if (activeFx && prefs.battleEffectsEnabled && BATTLE_FX_META[activeFx]) {
				banner.classList.add(BATTLE_FX_META[activeFx].bannerClass);
			}
			summary.innerHTML =
				buildLossCapsule('atk', 'ATK', lockedResult.atkLoss) +
				`<div class="capsules-sep" aria-hidden="true">×</div>` +
				buildLossCapsule('def', 'DEF', lockedResult.defLoss);

			const specialKind = getSpecialOutcome(lockedResult);
			if (specialPill) {
				const meta = specialKind ? BATTLE_FX_META[specialKind] : null;
				if (meta) {
					specialPill.textContent = meta.label;
					specialPill.className = `result-special-pill show ${meta.pillClass}`;
				} else {
					specialPill.textContent = '';
					specialPill.className = 'result-special-pill';
				}
			}
		} else {
			banner.classList.remove('show', 'fx-massacre', 'fx-blindado', 'fx-blitzkrieg', 'fx-muralha', 'fx-fiasco', 'fx-esmagadora', 'fx-davi', 'fx-milagre', 'fx-humilhacao', 'fx-conquista', 'fx-stalingrado');
			summary.innerHTML = '';
			if (specialPill) {
				specialPill.textContent = '';
				specialPill.className = 'result-special-pill';
			}
		}

		const btnSort = document.getElementById('btn-sort');
		if (btnSort) {
			const anyActive = [...displayRed, ...displayYellow].some(v => v !== null);
			if (!isPeeking && state.sorted && state.preSort) {
				btnSort.disabled = false;
				btnSort.classList.remove('btn-primary');
				btnSort.classList.add('btn-secondary');
				btnSort.innerHTML = `
					<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
						<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
						<circle cx="12" cy="12" r="3"/>
					</svg>
					${isUnsortedView ? 'Vendo ordem original...' : 'Segure p/ ver a ordem original'}
				`;
				btnSort.setAttribute('aria-label', 'Segure para visualizar a ordem original dos dados');
			} else if (!isPeeking && state.sorted && !state.preSort && !state.unsortedView) {
				btnSort.disabled = true;
				btnSort.classList.remove('btn-secondary');
				btnSort.classList.add('btn-primary');
				btnSort.innerHTML = `
					<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
						<path d="M20 6 9 17l-5-5"/>
					</svg>
					Batalha travada
				`;
				btnSort.setAttribute('aria-label', 'Dados já ordenados pelo Rolar Tudo');
			} else {
				btnSort.disabled = isPeeking || !anyActive;
				btnSort.classList.remove('btn-secondary');
				btnSort.classList.add('btn-primary');
				btnSort.innerHTML = `
					<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
						<path d="M3 6h13M3 12h9M3 18h6M19 6v12m0 0l-3-3m3 3l3-3"/>
					</svg>
					Batalhar
				`;
				btnSort.setAttribute('aria-label', 'Batalhar');
			}
		}

		prevLossMarkers.atk = [...nextLossMarkers.atk];
		prevLossMarkers.def = [...nextLossMarkers.def];
		updateResetButtonState();
		if (isResetConfirming) syncResetConfirmVisual();
		if (!isPeeking && showBattleResult && state.battleFxKind && prefs.battleEffectsEnabled) {
			applyCrackedDice(state.battleFxKind);
		} else {
			applyCrackedDice(null);
		}

		const atkTagEl = document.getElementById('atk-player-tag');
		const defTagEl = document.getElementById('def-player-tag');
		const renderColTag = (actor) => {
			if (!actor || (!actor.color && !actor.nick)) return '';
			const dot = renderArmyDotHtml(actor.color);
			const label = escapeHtml(actor.nick || ARMY_COLORS[actor.color] || '');
			return `<span class="col-player-tag">${dot}${label}</span>`;
		};
		if (atkTagEl) atkTagEl.innerHTML = renderColTag(state.atkActor);
		if (defTagEl) defTagEl.innerHTML = renderColTag(state.defActor);
		updateRollButtonsUI();
	}
	
	function isRoomNetworkReady() {
		if (!currentRoomCode) return true;
		if (isRoomHost) {
			return Boolean(peerInstance && !peerInstance.destroyed && peerInstance.open);
		}
		const pongOk = lastHostPongAt === 0 || (Date.now() - lastHostPongAt) < 11000;
		return Boolean(
			peerInstance &&
			!peerInstance.destroyed &&
			guestConnection &&
			guestConnection.open &&
			pongOk
		);
	}

	function reconnectRoomNow() {
		if (!currentRoomCode) return;
		if (isRoomHost) {
			createHostRoom(currentRoomCode);
		} else {
			guestReconnectAttempts = 0;
			connectToHost(currentRoomCode);
		}
		updateRoomUI();
	}

	function ensureNetworkReadyForRoll(tryReconnect = true) {
		if (isRoomNetworkReady()) return true;
		playSound('lock');
		showToast('Sem conexão com a sala — reconectando...');
		if (tryReconnect) reconnectRoomNow();
		return false;
	}
	
	function ensureMatchActiveForRoll() {
		const st = state.match.status;
		if (st === 'paused' || st === 'ended') {
			playSound('lock');
			showToast(st === 'paused'
				? 'Partida pausada — retome para rolar dados'
				: 'Partida encerrada — clique em Nova Partida');
			return false;
		}
		if (st === 'idle') {
			const now = Date.now();
			state.match.status = 'running';
			state.match.startedAt = now;
			state.match.elapsedMs = 0;
			state.match.lastResumedAt = now;
			state.match.turns = 0;
			renderMatch();
			showToast('Partida iniciada automaticamente!');
			notifyRoomEvent('iniciou a partida');
		}
		return true;
	}

	function rollDie(color, index) {
		if (!ensureNetworkReadyForRoll(true)) return;
		if (!ensureMatchActiveForRoll()) return;
		hideBattleFxOverlay();
		playSound('die');
		state[color][index] = rollDieFair();
  		if (color === 'red') state.manualAtkRolled = true;
  		else state.manualDefRolled = true;
		const rolledVal = state[color][index];
		state.sorted = false;
		state.unsortedView = false;
		state.preSort = null;
		state.battleFxKind = null;
		state.battleResult = null;
		logAction('rollDie', `${color}[${index}]=${rolledVal}`);
		const me = getMyIdentity();
		if (me) {
			if (color === 'red') state.atkActor = me;
			else if (color === 'yellow') state.defActor = me;
		}
		lastSyncAction = 'roll_one';
		saveState();
		renderDice();
		animateDie(color, index);
	}

	function clearDie(color, index) {
		hideBattleFxOverlay();
		if (state[color][index] === null) return;
		if (shakeTimers[color][index]) {
			clearTimeout(shakeTimers[color][index]);
			shakeTimers[color][index] = null;
		}
		state[color][index] = null;
		state.sorted = false;
		state.unsortedView = false;
		state.preSort = null;
		state.battleFxKind = null;
		state.battleResult = null;
		logAction('clearDie', `${color}[${index}]`);
		playSound('undo');
		saveState();
		renderDice();
		showToast('Dado limpo');
	}

	function sortDescNullsLast(arr) {
		return [...arr].sort((a, b) => {
			if (a === null && b === null) return 0;
			if (a === null) return 1;
			if (b === null) return -1;
			return b - a;
		});
	}

	let isPeekingUnsorted = false;

	function startPeekUnsorted() {
		if (!state.sorted || !state.preSort || isPeekingUnsorted) return;
		isPeekingUnsorted = true;
		state.unsortedView = true;
		logAction('peekUnsortedStart');
		playSound('undo');
		renderDice();
	}

	function endPeekUnsorted() {
		if (!isPeekingUnsorted) return;
		isPeekingUnsorted = false;
		state.unsortedView = false;
		logAction('peekUnsortedEnd');
		renderDice();
	}

	function handleSort() {
		clearAllConfirms();
		const anyActive = [...state.red, ...state.yellow].some(v => v !== null);
		if (!anyActive || state.sorted) return;

		state.preSort = {
			red: [...state.red],
			yellow: [...state.yellow]
		};
		const sortedRed = sortDescNullsLast(state.red);
		const sortedYellow = sortDescNullsLast(state.yellow);
		state.red = sortedRed;
		state.yellow = sortedYellow;
		state.sorted = true;
		state.unsortedView = false;
		state.battleResult = computeBattleResult(sortedRed, sortedYellow);
		playSound('sort');
		logAction('sort');
		state.atkRolled = true;
  		state.defRolled = true;
		saveState();
		renderDice();
		triggerSpecialBattleEffect(getSpecialOutcome(state.battleResult), 0);
	}

	function handleRollAll() {
		clearResetConfirm();
		clearMatchEndConfirm();
		if (!ensureNetworkReadyForRoll(true)) {
			clearRollAllConfirm();
			return;
		}
		const st = state.match.status;
		if (st === 'paused' || st === 'ended') {
			playSound('lock');
			showToast(st === 'paused'
				? 'Partida pausada — retome para rolar dados'
				: 'Partida encerrada — clique em Nova Partida');
			return;
		}

		clearAllConfirms();
		if (!ensureMatchActiveForRoll()) return;
		if (state.sorted || (state.battleResult && state.battleResult.duelsCount > 0)) {
			playSound('lock');
			showToast('Batalha já concluída — clique em Reset');
			return;
		}
		if (state.manualAtkRolled || state.manualDefRolled) {
			playSound('lock');
			showToast('Dados sorteados manualmente — conclua ou clique em Reset');
			return;
		}
	
		hideBattleFxOverlay();
		recordBattleSnapshot('roll_all');
		state.atkActor = getMyIdentity();
		state.defActor = null;

		const newRed = [rollDieFair(), rollDieFair(), rollDieFair()];
		const newYellow = [rollDieFair(), rollDieFair(), rollDieFair()];

		playSound('rollAll');
		state.red = sortDescNullsLast(newRed);
		state.yellow = sortDescNullsLast(newYellow);
		state.sorted = true;
		state.unsortedView = false;
		state.preSort = null;
		state.battleFxKind = null;
		state.battleResult = computeBattleResult(state.red, state.yellow);
		logAction('rollAll');
		lastSyncAction = 'roll_all';
		state.atkRolled = true;
		state.defRolled = true;
		isRevealPending = true;
		saveState();
		renderDice();

		const maxDelay = scheduleComboAnim(['red', 'yellow'], { cancelHold: true });
		scheduleResultReveal(620 + maxDelay);
		triggerSpecialBattleEffect(getSpecialOutcome(state.battleResult), 680 + maxDelay);
	}

	function rollSide(color) {
		clearAllConfirms();
		if (!ensureNetworkReadyForRoll(true)) return;
		if (!ensureMatchActiveForRoll()) return;

		const hasResult = Boolean(state.battleResult && state.battleResult.duelsCount > 0) || Boolean(state.sorted);
		if (hasResult) {
			playSound('lock');
			showToast('Resultado já definido — clique em Reset');
			return;
		}
		if (color === 'red' && (state.atkRolled || state.manualAtkRolled)) {
			playSound('lock');
			showToast('Ataque já sorteado — use Batalhar ou Reset');
			return;
		}
		if (color === 'yellow' && (state.defRolled || state.manualDefRolled)) {
			playSound('lock');
			showToast('Defesa já sorteada — use Batalhar ou Reset');
			return;
		}

		hideBattleFxOverlay();
		if (specialFxTimer) {
			clearTimeout(specialFxTimer);
			specialFxTimer = null;
		}

		const newVals = sortDescNullsLast([rollDieFair(), rollDieFair(), rollDieFair()]);
		const otherColor = color === 'red' ? 'yellow' : 'red';
		const otherHasAny = state[otherColor].some(v => v !== null);
		const me = getMyIdentity();

		playSound('rollAll');
		state[color] = newVals;
		if (otherHasAny) {
			state[otherColor] = sortDescNullsLast(state[otherColor]);
			state.sorted = true;
			state.battleResult = computeBattleResult(state.red, state.yellow);
		} else {
			state.sorted = false;
			state.battleResult = null;
		}
		state.unsortedView = false;
		state.preSort = null;
		state.battleFxKind = null;

		if (color === 'red') state.atkActor = me;
		else state.defActor = me;

		logAction('rollSide', `${color}=[${newVals.join(',')}]`);
		lastSyncAction = color === 'red' ? 'roll_atk' : 'roll_def';
		if (color === 'red') state.atkRolled = true;
		else state.defRolled = true;
		if (state.battleResult) {
			isRevealPending = true;
		}
		saveState();
		renderDice();

		const maxDelay = scheduleComboAnim([color], { cancelHold: true });

		if (state.battleResult) {
			scheduleResultReveal(620 + maxDelay);
			triggerSpecialBattleEffect(getSpecialOutcome(state.battleResult), 680 + maxDelay);
		}
	}

	function handleResetDice() {
		clearRollAllConfirm();
		clearMatchEndConfirm();
		clearRevealTimer();
		const anyActive = [...state.red, ...state.yellow].some(v => v !== null);
		if (!anyActive) return;
  
		// Exige confirmação em 2 cliques (vale tanto no modo padrão quanto no dividido)
		if (!isResetConfirming) {
			playSound('warn');
			isResetConfirming = true;
			syncResetConfirmVisual();
  
			resetConfirmTimer = setTimeout(() => {
				clearResetConfirm();
				updateResetButtonState();
			}, 3000);
			return;
		}

		clearResetConfirm();
		hideBattleFxOverlay();
		if (specialFxTimer) {
			clearTimeout(specialFxTimer);
			specialFxTimer = null;
		}
		recordBattleSnapshot('reset');

		['red', 'yellow'].forEach(color => {
			for (let i = 0; i < 3; i++) {
				if (shakeTimers[color][i]) {
					clearTimeout(shakeTimers[color][i]);
					shakeTimers[color][i] = null;
				}
				cancelDieHold(color, i, false);
			}
		});

		notifyRoomEvent('resetou os dados')
		playSound('reset');
		state.atkActor = null;
		state.defActor = null;
		state.lastResetColor = state.playerColor && ARMY_COLORS[state.playerColor] ? state.playerColor : null;
		state.red = [null, null, null];
		state.yellow = [null, null, null];
		state.sorted = false;
		state.unsortedView = false;
		state.preSort = null;
		state.battleFxKind = null;
		state.battleResult = null;
		state.atkRolled = false;
		state.defRolled = false;
		state.manualAtkRolled = false;
		state.manualDefRolled = false;
		logAction('resetDice');
		saveState();
		renderDice();
	}

	function normalizeBattleHistory(raw) {
		if (!Array.isArray(raw)) return [];
		return raw
			.filter(item => item && typeof item === 'object')
			.slice(0, BATTLE_HISTORY_LIMIT)
			.map(item => ({
				fx: typeof item.fx === 'string' && BATTLE_FX_META[item.fx] ? item.fx : null,
				source: item.source === 'reset' ? 'reset' : 'roll_all',
				time: typeof item.time === 'string' ? item.time : '',
				red: Array.isArray(item.red) ? item.red.filter(isValidDieValue).slice(0, 3) : [],
				yellow: Array.isArray(item.yellow) ? item.yellow.filter(isValidDieValue).slice(0, 3) : [],
				atkLoss: Number.isInteger(item.atkLoss) && item.atkLoss >= 0 ? item.atkLoss : 0,
				defLoss: Number.isInteger(item.defLoss) && item.defLoss >= 0 ? item.defLoss : 0,
				duels: Number.isInteger(item.duels) && item.duels >= 0 ? item.duels : 0,
				sorted: Boolean(item.sorted),
				atkColor: item.atkColor && ARMY_COLORS[item.atkColor] ? item.atkColor : null,
				defColor: item.defColor && ARMY_COLORS[item.defColor] ? item.defColor : null,
			}));
	}

	function computeBattleResult(redArr, yellowArr) {
		const rSorted = sortDescNullsLast(redArr);
		const ySorted = sortDescNullsLast(yellowArr);
		let atkLoss = 0;
		let defLoss = 0;
		let duelsCount = 0;
		const duels = [null, null, null];

		for (let i = 0; i < 3; i++) {
			const r = rSorted[i];
			const y = ySorted[i];
			if (r !== null && y !== null) {
				duelsCount++;
				if (r > y) {
					defLoss++;
					duels[i] = { r, y, atkWon: true, isTie: false };
				} else {
					atkLoss++;
					duels[i] = { r, y, atkWon: false, isTie: r === y };
				}
			}
		}
		return { duels, atkLoss, defLoss, duelsCount };
	}

	function recordBattleSnapshot(source) {
		const hasAny = [...state.red, ...state.yellow].some(v => v !== null);
		if (!hasAny) return;

		const snapRes = computeBattleResult(state.red, state.yellow);
		const snapFx = getSpecialOutcome(snapRes);
		const entry = {
			source,
			fx: snapFx,
			time: formatTimeHHMM(Date.now()),
			red: [...state.red],
			yellow: [...state.yellow],
			atkLoss: snapRes.atkLoss,
			defLoss: snapRes.defLoss,
			duels: snapRes.duelsCount,
			sorted: Boolean(state.sorted),
			atkColor: state.atkActor ? state.atkActor.color : null,
			defColor: state.defActor ? state.defActor.color : null
		};

		if (!Array.isArray(state.battleHistory)) state.battleHistory = [];
		state.battleHistory.unshift(entry);
		if (state.battleHistory.length > BATTLE_HISTORY_LIMIT) {
			state.battleHistory.length = BATTLE_HISTORY_LIMIT;
		}
		saveState();
		renderBattleHistory();
	}

	function formatDiceGroup(arr) {
		const vals = arr.filter(v => v !== null);
		return vals.length ? vals.join('·') : '—';
	}

	function renderBattleHistory() {
		const listEl = document.getElementById('battle-history-list');
		const countEl = document.getElementById('battle-hist-count');
		const clearBtn = document.getElementById('btn-battle-hist-clear');
		if (!listEl || !countEl || !clearBtn) return;

		if (!listEl.dataset.peekBound) {
			listEl.dataset.peekBound = '1';

			const endPeek = () => {
				if (!peekedBattle) return;
				peekedBattle = null;
				renderDice();
			};

			listEl.addEventListener('pointerdown', (e) => {
				if (e.pointerType === 'mouse' && e.button !== 0) return;
				if (document.querySelector('.die.rolling')) return;
				const card = e.target.closest('.battle-hist-item[data-idx]');
				if (!card) return;
				const item = state.battleHistory?.[Number(card.dataset.idx)];
				if (!item || (!Array.isArray(item.red) && !Array.isArray(item.yellow))) return;

				try { card.setPointerCapture(e.pointerId); } catch (_) {}

				const red = [0, 1, 2].map(i => item.red?.[i] ?? null);
				const yellow = [0, 1, 2].map(i => item.yellow?.[i] ?? null);
				const computed = (item.duels > 0 && typeof computeBattleResult === 'function')
					? computeBattleResult(red, yellow)
					: null;

				peekedBattle = {
					red,
					yellow,
					fx: item.fx || null,
					battleResult: computed || (item.duels > 0
						? { duelsCount: item.duels, atkLoss: item.atkLoss || 0, defLoss: item.defLoss || 0, duels: null }
						: null)
				};
				playSound('undo');
				renderDice();
			});

			listEl.addEventListener('pointerup', endPeek);
			listEl.addEventListener('pointercancel', endPeek);
			listEl.addEventListener('lostpointercapture', endPeek);
		}

		const items = Array.isArray(state.battleHistory) ? state.battleHistory : [];
		countEl.textContent = `(${items.length})`;
		clearBtn.disabled = items.length === 0;
		if (items.length === 0 && isBattleHistClearConfirming) clearBattleHistClearConfirm();

		if (items.length === 0) {
			listEl.innerHTML = '<div class="hist-empty">Nenhuma batalha salva ainda (gravado ao confirmar Rolar Tudo ou Resetar).</div>';
			return;
		}

		listEl.innerHTML = items.map((item, idx) => {
			const isReset = item.source === 'reset';
			const badgeClass = isReset ? 'reset' : 'roll';
			const badgeLabel = isReset ? 'Reset' : 'Rolar Tudo';
			const timeStr = item.time ? ` • ${item.time}` : '';
			const lossText = item.duels > 0
				? `ATK -${item.atkLoss} / DEF -${item.defLoss}`
				: 'Sem duelo completo';

			return `
				<div class="battle-hist-item" data-idx="${idx}" style="cursor:pointer;touch-action:none;">
					<div class="battle-hist-top">
						<span>#${items.length - idx}${timeStr}</span>
						<span style="display:inline-flex;align-items:center;gap:4px;">
							${item.fx && BATTLE_FX_META[item.fx] ? `<span class="battle-hist-fx">${BATTLE_FX_META[item.fx].label.split(' • ')[0]}</span>` : ''}
							<span class="battle-hist-src ${badgeClass}">${badgeLabel}</span>
						</span>
					</div>
					<div class="battle-hist-main">
						<span><span class="battle-hist-atk">ATK [${formatDiceGroup(item.red)}]${renderArmyDotHtml(item.atkColor)}</span> vs <span class="battle-hist-def">${renderArmyDotHtml(item.defColor)}DEF [${formatDiceGroup(item.yellow)}]</span></span>
						<span>${lossText}</span>
					</div>
				</div>
			`;
		}).join('');
	}

	function renderTrades() {
		const count = state.trades.length;
		const nextVal = getTradeValue(count + 1);
		const last = count > 0 ? state.trades[count - 1] : null;

		document.getElementById('trade-count').textContent = `#${count}`;
		document.getElementById('next-trade-val').textContent = `${nextVal} exércitos`;
		document.getElementById('btn-trade-undo').disabled = count === 0;

		const lastMetaEl = document.getElementById('trade-last-meta');
		if (last) {
			const timePart = last.time ? ` às ${last.time}` : '';
			lastMetaEl.innerHTML = `${renderArmyDotHtml(last.color)} ${last.value} exércitos${timePart}`;
		} else {
			lastMetaEl.textContent = 'Nenhuma troca ainda';
		}

		document.getElementById('last-trade-text').textContent = last
			? `Última (#${count}): ${last.value} exércitos${last.time ? ' às ' + last.time : ''}`
			: 'Nenhuma troca registrada';

		const chips = document.getElementById('hist-chips');
		chips.innerHTML = '';

		if (count === 0) {
			const empty = document.createElement('span');
			empty.className = 'hist-empty';
			empty.textContent = 'Nenhuma troca registrada ainda.';
			chips.appendChild(empty);
			return;
		}

		for (let i = count - 1; i >= 0; i--) {
			const t = state.trades[i];
			const chip = document.createElement('div');
			chip.className = 'hist-chip';
			const timeHtml = t.time ? `<span class="chip-time">às ${t.time}</span>` : '';
			chip.innerHTML = `<span>#${i + 1}</span>${t.value} exércitos ${timeHtml}${renderArmyDotHtml(t.color)}`;
			chips.appendChild(chip);
		}
	}

	function getMatchElapsedMs() {
		const m = state.match;
		if (m.status === 'running' && m.lastResumedAt !== null) {
			return m.elapsedMs + Math.max(0, Date.now() - m.lastResumedAt);
		}
		return m.elapsedMs;
	}

	function syncMatchTicker() {
		if (matchTickInterval) {
			clearInterval(matchTickInterval);
			matchTickInterval = null;
		}
		if (state.match.status === 'running') {
			matchTickInterval = setInterval(() => {
				const durEl = document.getElementById('match-duration-val');
				if (durEl) durEl.textContent = formatDuration(getMatchElapsedMs());
			}, 1000);
		}
	}

	function renderMatch() {
		const m = state.match;
		const badge = document.getElementById('match-status-badge');
		const startEl = document.getElementById('match-start-val');
		const durEl = document.getElementById('match-duration-val');
		const turnsEl = document.getElementById('match-turns-val');
		const btnStart = document.getElementById('btn-match-start');
		const btnPause = document.getElementById('btn-match-pause');
		const btnEnd = document.getElementById('btn-match-end');
		const btnNewTurn = document.getElementById('btn-turn-new');
		const btnUndoTurn = document.getElementById('btn-turn-undo');

		badge.className = 'match-status-badge';
		if (m.status === 'running') {
			badge.classList.add('running');
			badge.textContent = 'Em andamento';
		} else if (m.status === 'paused') {
			badge.classList.add('paused');
			badge.textContent = 'Pausada';
		} else if (m.status === 'ended') {
			badge.classList.add('ended');
			badge.textContent = 'Encerrada';
		} else {
			badge.textContent = 'Não iniciada';
		}

		startEl.textContent = formatDateTime(m.startedAt);
		durEl.textContent = formatDuration(getMatchElapsedMs());
		turnsEl.textContent = String(m.turns);

		if (m.status === 'running') {
			btnStart.textContent = 'Iniciar';
			btnStart.disabled = true;
			btnPause.disabled = false;
			btnEnd.disabled = false;
		} else if (m.status === 'paused') {
			btnStart.textContent = 'Retomar';
			btnStart.disabled = false;
			btnPause.disabled = true;
			btnEnd.disabled = false;
		} else {
			btnStart.textContent = m.status === 'ended' ? 'Nova Partida' : 'Iniciar';
			btnStart.disabled = false;
			btnPause.disabled = true;
			btnEnd.disabled = true;
		}
		
		if (btnNewTurn) btnNewTurn.disabled = m.status !== 'running';
		if (btnUndoTurn) btnUndoTurn.disabled = (m.status !== 'running' || m.turns <= 0);
		syncMatchTicker();
	}

	function handleMatchStart() {
		clearAllConfirms();
		const now = Date.now();
		const m = state.match;

		if (m.status === 'paused') {
			m.status = 'running';
			m.lastResumedAt = now;
			showToast('Partida retomada');
			notifyRoomEvent('retomou a partida');
		} else {
			m.status = 'running';
			m.startedAt = now;
			m.elapsedMs = 0;
			m.lastResumedAt = now;
			m.turns = 0;
			showToast('Partida iniciada!');
			notifyRoomEvent('iniciou a partida');
		}
		playSound('matchStart');
		saveState();
		renderMatch();
	}


	function handleMatchPause() {
		clearAllConfirms();
		const m = state.match;
		if (m.status !== 'running') return;

		m.elapsedMs = getMatchElapsedMs();
		m.lastResumedAt = null;
		m.status = 'paused';
		playSound('matchPause');
		saveState();
		renderMatch();
		showToast('Partida pausada');
		notifyRoomEvent('pausou a partida');
	}


	function handleMatchEnd() {
		clearResetConfirm();
		clearRollAllConfirm();
		const m = state.match;
		if (m.status !== 'running' && m.status !== 'paused') return;

		if (!isMatchEndConfirming) {
			playSound('warn');
			isMatchEndConfirming = true;
			const btn = document.getElementById('btn-match-end');
			btn.classList.add('btn-confirm-reset');
			btn.textContent = 'Confirmar?';

			matchEndConfirmTimer = setTimeout(() => {
				clearMatchEndConfirm();
			}, 3000);
			return;
		}

		clearMatchEndConfirm();
		m.elapsedMs = getMatchElapsedMs();
		m.lastResumedAt = null;
		m.status = 'ended';
		playSound('matchEnd');
		saveState();
		renderMatch();
		showToast('Partida encerrada');
		notifyRoomEvent('encerrou a partida');
	}

	function handleNewTurn() {
		if (state.match.status !== 'running') return;
		clearAllConfirms();
		playSound('turn');
		state.match.turns += 1;
		saveState();
		renderMatch();
		notifyRoomEvent(`avançou para o Turno ${state.match.turns}`);
	}

	function handleUndoTurn() {
		clearAllConfirms();
		if (state.match.turns <= 0) return;
		playSound('undo');
		state.match.turns -= 1;
		saveState();
		renderMatch();
	}

	let auditBattles = 1000;

	function formatIntPt(n) {
		return Number(n).toLocaleString('pt-BR');
	}

	function syncAuditScaleButtons() {
		document.querySelectorAll('.audit-scale-btn').forEach(btn => {
			const val = Number(btn.dataset.battles);
			btn.classList.toggle('active', val === auditBattles);
		});
	}

	function runAuditSimulation(battles = auditBattles) {
		const safeBattles = Math.min(10000, Math.max(100, Number(battles) || 1000));
		auditBattles = safeBattles;
		syncAuditScaleButtons();

		let atkLosses = 0;
		let defLosses = 0;
		const freq = [0, 0, 0, 0, 0, 0, 0];

		for (let b = 0; b < safeBattles; b++) {
			const atk = [rollDieFair(), rollDieFair(), rollDieFair()].sort((a, c) => c - a);
			const def = [rollDieFair(), rollDieFair(), rollDieFair()].sort((a, c) => c - a);

			for (let i = 0; i < 3; i++) {
				freq[atk[i]]++;
				freq[def[i]]++;
				if (atk[i] > def[i]) defLosses++;
				else atkLosses++;
			}
		}

		const totalLosses = atkLosses + defLosses;
		const atkPct = ((atkLosses / totalLosses) * 100).toFixed(1);
		const defPct = ((defLosses / totalLosses) * 100).toFixed(1);
		const totalDice = safeBattles * 6;

		document.getElementById('audit-title').textContent = `Auditoria 3×3 (${formatIntPt(safeBattles)} batalhas)`;
		document.getElementById('audit-freq-title').textContent = `Frequência das faces (${formatIntPt(totalDice)} dados)`;
		document.getElementById('audit-atk-count').textContent = formatIntPt(atkLosses);
		document.getElementById('audit-atk-pct').textContent = `${atkPct}% das baixas`;
		document.getElementById('audit-def-count').textContent = formatIntPt(defLosses);
		document.getElementById('audit-def-pct').textContent = `${defPct}% das baixas`;

		const freqContainer = document.getElementById('audit-freq');
		freqContainer.innerHTML = '';
		for (let face = 1; face <= 6; face++) {
			const pct = ((freq[face] / totalDice) * 100).toFixed(1);
			const item = document.createElement('div');
			item.className = 'freq-item';
			item.innerHTML = `<strong>Face ${face}</strong><span>${formatIntPt(freq[face])} (${pct}%)</span>`;
			freqContainer.appendChild(item);
		}
	}

	// Bloqueia rolagem/dados enquanto aguarda a 2ª confirmação do Reset
	document.addEventListener('pointerdown', (e) => {
		if (!isResetConfirming) return;
		const target = e.target instanceof Element ? e.target : null;
		if (!target) return;
		if (target.closest('#btn-reset')) return;
		if (target.closest('#btn-roll-all, #btn-roll-atk, #btn-roll-def, .die')) {
			e.preventDefault();
			e.stopPropagation();
			playSound('lock');
			showToast('Confirme ou aguarde para cancelar o Reset');
		}
	}, true);
  
	// Listeners dos botões de dados
	document.getElementById('btn-roll-all').addEventListener('click', handleRollAll);
	const btnRollAtk = document.getElementById('btn-roll-atk');
	const btnRollDef = document.getElementById('btn-roll-def');
	if (btnRollAtk) btnRollAtk.addEventListener('click', () => rollSide('red'));
	if (btnRollDef) btnRollDef.addEventListener('click', () => rollSide('yellow'));
	const btnSortEl = document.getElementById('btn-sort');
	btnSortEl.addEventListener('pointerdown', (e) => {
		if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
		if (state.sorted && state.preSort) {
			e.preventDefault();
			try { btnSortEl.setPointerCapture(e.pointerId); } catch (_) {}
			startPeekUnsorted();
		}
	});
	btnSortEl.addEventListener('pointerup', endPeekUnsorted);
	btnSortEl.addEventListener('pointercancel', endPeekUnsorted);
	btnSortEl.addEventListener('lostpointercapture', endPeekUnsorted);
	btnSortEl.addEventListener('contextmenu', (e) => e.preventDefault());
	btnSortEl.addEventListener('click', () => {
		if (!state.sorted) handleSort();
	});
	document.getElementById('btn-reset').addEventListener('click', handleResetDice);

	// Listeners das trocas
	document.getElementById('btn-trade-add').addEventListener('click', () => {
		clearAllConfirms();
		playSound('tradeAdd');
		state.trades.push({
			value: getTradeValue(state.trades.length + 1),
			time: formatTimeHHMM(Date.now()),
			color: state.playerColor || null
		});
		saveState();
		renderTrades();
	});

	document.getElementById('btn-trade-undo').addEventListener('click', () => {
		clearAllConfirms();
		if (state.trades.length === 0) return;
		playSound('undo');
		state.trades.pop();
		saveState();
		renderTrades();
	});

	document.getElementById('btn-trade-hist').addEventListener('click', () => {
		clearAllConfirms();
		document.getElementById('trade-history-panel').classList.toggle('open');
	});

	const btnBattleHist = document.getElementById('btn-battle-hist');
	if (btnBattleHist) {
		btnBattleHist.addEventListener('click', () => {
			clearAllConfirms();
			const panel = document.getElementById('battle-history-panel');
			const isOpen = panel.classList.toggle('open');
			btnBattleHist.setAttribute('aria-expanded', String(isOpen));
		});
	}

	const btnBattleHistClear = document.getElementById('btn-battle-hist-clear');
	if (btnBattleHistClear) {
		btnBattleHistClear.addEventListener('click', () => {
			clearResetConfirm();
			clearRollAllConfirm();
			clearMatchEndConfirm();
			if (!state.battleHistory || state.battleHistory.length === 0) return;

			if (!isBattleHistClearConfirming) {
				playSound('warn');
				isBattleHistClearConfirming = true;
				btnBattleHistClear.classList.add('btn-confirm-reset');
				btnBattleHistClear.textContent = 'Confirmar?';
				battleHistClearConfirmTimer = setTimeout(() => {
					clearBattleHistClearConfirm();
				}, 3000);
				return;
			}

			clearBattleHistClearConfirm();
			playSound('clear');
			state.battleHistory = [];
			saveState();
			renderBattleHistory();
			showToast('Histórico de batalhas limpo');
		});
	}

	// Listeners da partida atual e turnos
	document.getElementById('btn-match-start').addEventListener('click', handleMatchStart);
	document.getElementById('btn-match-pause').addEventListener('click', handleMatchPause);
	document.getElementById('btn-match-end').addEventListener('click', handleMatchEnd);
	document.getElementById('btn-turn-new').addEventListener('click', handleNewTurn);
	document.getElementById('btn-turn-undo').addEventListener('click', handleUndoTurn);

	// Modal de confirmação para zerar trocas
	const modal = document.getElementById('confirm-modal');
	document.getElementById('btn-trade-reset').addEventListener('click', () => {
		clearAllConfirms();
		if (state.trades.length === 0) return;
		modal.classList.add('open');
	});
	document.getElementById('modal-cancel').addEventListener('click', () => {
		modal.classList.remove('open');
	});
	document.getElementById('modal-confirm').addEventListener('click', () => {
		playSound('clear');
		state.trades = [];
		saveState();
		renderTrades();
		modal.classList.remove('open');
	});
	modal.addEventListener('click', (e) => {
		if (e.target === modal) modal.classList.remove('open');
	});

	// Modal de auditoria
	const auditModal = document.getElementById('audit-modal');
	document.querySelectorAll('.audit-scale-btn').forEach(btn => {
		btn.addEventListener('click', () => {
			const n = Number(btn.dataset.battles) || 1000;
			runAuditSimulation(n);
			playSound('audit');
		});
	});
	document.getElementById('btn-audit').addEventListener('click', () => {
		clearAllConfirms();
		const _sm = document.getElementById('settings-modal');
		if (_sm) _sm.classList.remove('open');
		runAuditSimulation(auditBattles);
		playSound('audit');
		auditModal.classList.add('open');
	});
	document.getElementById('audit-close').addEventListener('click', () => {
		auditModal.classList.remove('open');
	});
	document.getElementById('audit-rerun').addEventListener('click', () => {
		runAuditSimulation(auditBattles);
		playSound('audit');
	});
	auditModal.addEventListener('click', (e) => {
		if (e.target === auditModal) auditModal.classList.remove('open');
	});

	// Modal de changelog (somente notas de versão)
	const changelogModal = document.getElementById('changelog-modal');
	const btnChangelog = document.getElementById('btn-changelog');
	if (btnChangelog && changelogModal) {
		btnChangelog.addEventListener('click', () => {
			clearAllConfirms();
			playSound('turn');
			changelogModal.classList.add('open');
		});
		const changelogClose = document.getElementById('changelog-close');
		if (changelogClose) {
			changelogClose.addEventListener('click', () => {
				changelogModal.classList.remove('open');
			});
		}
		changelogModal.addEventListener('click', (e) => {
			if (e.target === changelogModal) changelogModal.classList.remove('open');
		});
	}

	// Modal de configurações (efeitos, demo, log e auditoria)
	const settingsModal = document.getElementById('settings-modal');
	const btnSettings = document.getElementById('btn-settings');
	if (btnSettings && settingsModal) {
		let demoTapHandler = null;
		let demoActive = false;

		function stopDemoSequence() {
			demoActive = false;
			if (demoTapHandler) {
				document.removeEventListener('pointerdown', demoTapHandler, true);
				demoTapHandler = null;
			}
		}

		const closeSettingsModal = () => {
			stopDemoSequence();
			settingsModal.classList.remove('open');
		};

		btnSettings.addEventListener('click', () => {
			clearAllConfirms();
			playSound('turn');
			updateBattleEffectsUI();
			updateRollButtonsUI();
			updateDebugUI();
			settingsModal.classList.add('open');
		});

		const settingsClose = document.getElementById('settings-close');
		if (settingsClose) {
			settingsClose.addEventListener('click', closeSettingsModal);
		}
		settingsModal.addEventListener('click', (e) => {
			if (e.target === settingsModal) closeSettingsModal();
		});

		const chkBattleFx = document.getElementById('chk-battle-effects');
		if (chkBattleFx) {
			chkBattleFx.addEventListener('change', () => {
				prefs.battleEffectsEnabled = chkBattleFx.checked;
				if (!prefs.battleEffectsEnabled) {
					if (specialFxTimer) {
						clearTimeout(specialFxTimer);
						specialFxTimer = null;
					}
					hideBattleFxOverlay();
					applyCrackedDice(null);
				}
				savePrefs(prefs);
				updateBattleEffectsUI();
				renderDice();
				showToast(prefs.battleEffectsEnabled ? 'Efeito de batalha ativado' : 'Efeito de batalha desativado');
			});
		}
		updateBattleEffectsUI();
		const selRollMode = document.getElementById('sel-roll-button-mode');
		if (selRollMode) {
			selRollMode.addEventListener('change', () => {
				const mode = selRollMode.value;
				clearAllConfirms();
				state.rollButtonMode = mode;
				state.splitRollButtons = mode === 'split';
				playSound('turn');
				saveState();
				updateRollButtonsUI();
				const labels = {
					all: 'Modo: Rolar tudo',
					split: 'Modo: Rolar Ataque/Defesa',
					hidden: 'Botão de rolagem ocultado'
				};
				if (labels[mode]) showToast(labels[mode]);
			});
		}
		updateRollButtonsUI();

		//Parte 3/3 (linhas 2399–3586)
		const DEMO_SCENARIOS = {
			blitzkrieg:  { red: [6, 6, 6], yellow: [1, 1, 1] },
			muralha:     { red: [1, 1, 1], yellow: [6, 6, 6] },
			massacre:    { red: [6, 5, 4], yellow: [3, 2, 1] },
			blindado:    { red: [2, 2, 1], yellow: [5, 4, 3] },
			esmagadora:  { red: [6, 6, 6], yellow: [1, null, null] },
			milagre:     { red: [6, 6, 6], yellow: [6, null, null] },
			davi:        { red: [6, null, null], yellow: [5, 4, 3] },
			humilhacao:  { red: [5, 4, 3], yellow: [6, null, null] },
			stalingrado: { red: [6, 6, 6], yellow: [6, 6, 6] },
			fiasco:      { red: [1, 1, 1], yellow: [1, 1, 1] },
			conquista:   { red: [5, 4, null], yellow: [3, 2, null] },
		};

		function runDemoScenario(kind, closeModal = true) {
			const sc = DEMO_SCENARIOS[kind];
			if (!sc) return;
			if (!prefs.battleEffectsEnabled) {
				prefs.battleEffectsEnabled = true;
				savePrefs(prefs);
				updateBattleEffectsUI();
			}
			if (closeModal) settingsModal.classList.remove('open');
			state.red = [...sc.red];
			state.yellow = [...sc.yellow];
			state.sorted = true;
			state.unsortedView = false;
			state.preSort = null;
			state.battleFxKind = null;
			state.battleResult = computeBattleResult(state.red, state.yellow);
			renderDice();
			triggerSpecialBattleEffect(kind, 60, false);
		}

		document.querySelectorAll('.btn-demo[data-demo]').forEach(btn => {
			btn.addEventListener('click', () => {
				stopDemoSequence();
				runDemoScenario(btn.dataset.demo, true);
			});
		});

		const btnDemoAll = document.getElementById('btn-demo-all');
		if (btnDemoAll) {
			btnDemoAll.addEventListener('click', (e) => {
				e.stopPropagation();
				stopDemoSequence();
				settingsModal.classList.remove('open');
				const keys = Object.keys(DEMO_SCENARIOS);
				let i = 0;
				demoActive = true;

				const showCurrent = () => {
					runDemoScenario(keys[i], false);
					i++;
					if (i >= keys.length) {
						stopDemoSequence();
						showToast('Último efeito da demo!');
					} else {
						showToast(`Toque na tela para o próximo (${i}/${keys.length})`);
					}
				};

				showCurrent();

				demoTapHandler = (ev) => {
					if (!demoActive) return;
					ev.preventDefault();
					ev.stopPropagation();
					showCurrent();
				};

				// Aguarda um instante para não capturar o próprio clique no botão
				setTimeout(() => {
					if (demoActive && demoTapHandler) {
						document.addEventListener('pointerdown', demoTapHandler, true);
					}
				}, 120);
			});
		}

		const chkDebug = document.getElementById('chk-debug-log');
		if (chkDebug) {
			chkDebug.addEventListener('change', () => {
				prefs.debugLogEnabled = chkDebug.checked;
				if (prefs.debugLogEnabled) {
					logAction('debugEnabled');
					showToast('Log de ações ativado');
				} else {
					savePrefs(prefs);
					showToast('Log de ações desativado');
				}
				updateDebugUI();
			});
		}
		const btnDebugCopy = document.getElementById('btn-debug-copy');
		if (btnDebugCopy) btnDebugCopy.addEventListener('click', copyDebugLog);
		const btnDebugClear = document.getElementById('btn-debug-clear');
		if (btnDebugClear) {
			btnDebugClear.addEventListener('click', () => {
				prefs.debugLog = [];
				savePrefs(prefs);
				updateDebugUI();
				showToast('Log de ações limpo');
			});
		}
		updateDebugUI();
	}

	

	// Tela Cheia com fallback webkit
	const btnFullscreen = document.getElementById('btn-fullscreen');

	function getFullscreenElement() {
		return document.fullscreenElement || document.webkitFullscreenElement || null;
	}

	function updateFullscreenButton() {
		if (!btnFullscreen) return;
		const isFs = Boolean(getFullscreenElement());
		btnFullscreen.innerHTML = isFs ? FS_COMPRESS_SVG : FS_EXPAND_SVG;
		const label = isFs ? 'Sair da tela cheia' : 'Tela cheia';
		btnFullscreen.title = label;
		btnFullscreen.setAttribute('aria-label', label);
	}

	function toggleFullscreen() {
		clearAllConfirms();
		try {
			const isFs = Boolean(getFullscreenElement());
			if (!isFs) {
				const el = document.documentElement;
				const request = el.requestFullscreen || el.webkitRequestFullscreen;
				if (typeof request !== 'function') {
					showToast('Tela cheia não suportada neste navegador');
					return;
				}
				const p = request.call(el);
				if (p && typeof p.catch === 'function') {
					p.catch(() => showToast('Não foi possível ativar a tela cheia'));
				}
			} else {
				const exit = document.exitFullscreen || document.webkitExitFullscreen;
				if (typeof exit !== 'function') return;
				const p = exit.call(document);
				if (p && typeof p.catch === 'function') p.catch(() => {});
			}
		} catch (err) {
			showToast('Tela cheia indisponível neste navegador');
		}
	}

	const btnSound = document.getElementById('btn-sound');
	if (btnSound) btnSound.addEventListener('click', cycleAudioVibrateMode);
	updateAudioVibrateButton();

	if (btnFullscreen) btnFullscreen.addEventListener('click', toggleFullscreen);
	document.addEventListener('fullscreenchange', updateFullscreenButton);
	document.addEventListener('webkitfullscreenchange', updateFullscreenButton);
	updateFullscreenButton();

	// =========================================================
	// CALCULADORA DE REFORÇOS
	// =========================================================
	const calcModal = document.getElementById('calc-modal');
	const btnOpenCalc = document.getElementById('btn-open-calc');
	const calcState = {
		territories: 6,
		continents: new Set(),
		includeTrade: false
	};

	function getCalcTerritoriesBonus(terr) {
		return Math.max(3, Math.floor(terr / 2));
	}

	function getCalcContinentsBonus() {
		let sum = 0;
		document.querySelectorAll('.calc-cont-btn').forEach(btn => {
			if (calcState.continents.has(btn.dataset.cont)) {
				sum += Number(btn.dataset.bonus) || 0;
			}
		});
		return sum;
	}

	function renderCalcModal() {
		const nextTradeNumber = state.trades.length + 1;
		const nextTradeBonus = getTradeValue(nextTradeNumber);
		const terrBonus = getCalcTerritoriesBonus(calcState.territories);
		const contBonus = getCalcContinentsBonus();
		const tradeBonus = calcState.includeTrade ? nextTradeBonus : 0;
		const total = terrBonus + contBonus + tradeBonus;

		document.getElementById('calc-terr-count').textContent = String(calcState.territories);
		document.getElementById('calc-terr-bonus').textContent = `+${terrBonus} exército${terrBonus === 1 ? '' : 's'}`;
		document.getElementById('calc-cont-bonus').textContent = `+${contBonus}`;
		document.getElementById('calc-trade-num').textContent = `#${nextTradeNumber}`;
		document.getElementById('calc-trade-val').textContent = `+${nextTradeBonus}`;
		document.getElementById('calc-total-val').textContent = String(total);

		const parts = [`${terrBonus} territórios`];
		if (contBonus > 0) parts.push(`+${contBonus} continentes`);
		if (tradeBonus > 0) parts.push(`+${tradeBonus} troca #${nextTradeNumber}`);
		document.getElementById('calc-breakdown').textContent = parts.join(' • ');

		const tradeBox = document.getElementById('calc-trade-box');
		const chkTrade = document.getElementById('chk-calc-trade');
		if (chkTrade) chkTrade.checked = calcState.includeTrade;
		if (tradeBox) tradeBox.classList.toggle('checked', calcState.includeTrade);

		document.querySelectorAll('.calc-cont-btn').forEach(btn => {
			btn.classList.toggle('active', calcState.continents.has(btn.dataset.cont));
		});

		const btnApply = document.getElementById('calc-apply');
		if (btnApply) {
			btnApply.textContent = calcState.includeTrade ? 'Registrar Troca' : 'Zerar e Fechar';
		}
	}

	function resetCalcState() {
		calcState.territories = 6;
		calcState.continents.clear();
		calcState.includeTrade = false;
	}

	if (btnOpenCalc && calcModal) {
		btnOpenCalc.addEventListener('click', () => {
			clearAllConfirms();
			playSound('turn');
			renderCalcModal();
			calcModal.classList.add('open');
		});

		document.getElementById('btn-calc-terr-dec').addEventListener('click', () => {
			if (calcState.territories > 1) {
				calcState.territories -= 1;
				playSound('turn');
				renderCalcModal();
			}
		});

		document.getElementById('btn-calc-terr-inc').addEventListener('click', () => {
			if (calcState.territories < 42) {
				calcState.territories += 1;
				playSound('turn');
				renderCalcModal();
			}
		});

		document.querySelectorAll('.calc-cont-btn').forEach(btn => {
			btn.addEventListener('click', () => {
				const key = btn.dataset.cont;
				if (calcState.continents.has(key)) calcState.continents.delete(key);
				else calcState.continents.add(key);
				playSound('turn');
				renderCalcModal();
			});
		});

		document.getElementById('chk-calc-trade').addEventListener('change', (e) => {
			calcState.includeTrade = e.target.checked;
			playSound('turn');
			renderCalcModal();
		});

		document.getElementById('calc-close').addEventListener('click', () => {
			calcModal.classList.remove('open');
		});

		document.getElementById('calc-apply').addEventListener('click', () => {
			if (calcState.includeTrade) {
				playSound('tradeAdd');
				state.trades.push({
					value: getTradeValue(state.trades.length + 1),
					time: formatTimeHHMM(Date.now()),
					color: state.playerColor || null
				});
				saveState();
				renderTrades();
				showToast('Troca registrada e calculadora zerada!');
			} else {
				playSound('turn');
			}
			resetCalcState();
			calcModal.classList.remove('open');
		});

		calcModal.addEventListener('click', (e) => {
			if (e.target === calcModal) calcModal.classList.remove('open');
		});
	}
	
	// =========================================================
	// SINCRONIZAÇÃO EM TEMPO REAL (PEERJS WEBRTC)
	// =========================================================
	const ROOM_PREFIX = 'war-companion-br-';
	const hostReclaimTimers = new WeakMap();
	let peerInstance = null;
	let hostConnections = [];
	let guestConnection = null;
	let currentRoomCode = null;
	let isRoomHost = false;
	const roomMembers = new Map();
	
	let guestReconnectTimer = null;
	let guestReconnectAttempts = 0;
	let guestJoinTimeoutTimer = null;
	let guestHasConnectedOnce = false;
	let guestIsJoiningInitial = false;
	const MAX_GUEST_RECONNECTS = 4; // quedas após já ter conectado
	const GUEST_JOIN_TIMEOUT_MS = 10000; // margem para o anfitrião reassumir o ID

	function clearGuestJoinTimeout() {
		if (guestJoinTimeoutTimer) {
			clearTimeout(guestJoinTimeoutTimer);
			guestJoinTimeoutTimer = null;
		}
		guestIsJoiningInitial = false;
	}

	function clearGuestReconnect() {
		clearGuestJoinTimeout();
		if (guestReconnectTimer) {
			clearTimeout(guestReconnectTimer);
			guestReconnectTimer = null;
		}
		guestReconnectAttempts = 0;
	}
	
	function onGuestReconnectExhausted() {
	  clearGuestReconnect();
	  updateRoomStatusText('Sala indisponível após 12 tentativas. O anfitrião pode ter encerrado.');
	  

	  if (typeof openRoomModal === 'function') {
		openRoomModal({ reason: 'host_lost' });
	  }
	}

	function scheduleGuestReconnect(code) {
		if (!code || isRoomHost || currentRoomCode !== code) return;
		if (guestReconnectAttempts >= MAX_GUEST_RECONNECTS) {
			showToast('Não foi possível reconectar à sala.');
			onGuestReconnectExhausted();
			return;
		}

		guestReconnectAttempts += 1;
		updateRoomUI();

		if (guestReconnectTimer) clearTimeout(guestReconnectTimer);
		guestReconnectTimer = setTimeout(() => {
			if (!currentRoomCode || isRoomHost) return;
			connectToHost(code);
		}, 2500);
	}

	function getSharedPayload() {
		return {
			atkActor: state.atkActor,
			defActor: state.defActor,
			lastResetColor: state.lastResetColor,
			red: state.red,
			yellow: state.yellow,
			trades: state.trades,
			battleHistory: state.battleHistory,
			sorted: state.sorted,
			unsortedView: state.unsortedView,
			preSort: state.preSort,
			battleResult: state.battleResult,
			revealPending: Boolean(isRevealPending),
			battleFxKind: state.battleFxKind,
			splitRollButtons: Boolean(state.splitRollButtons),
			rollButtonMode: state.rollButtonMode || (state.splitRollButtons ? 'split' : 'all'),
			atkRolled: Boolean(state.atkRolled),
			defRolled: Boolean(state.defRolled),
			manualAtkRolled: Boolean(state.manualAtkRolled),
			manualDefRolled: Boolean(state.manualDefRolled),
			match: state.match
		};
	}

	function applyRemotePayload(data, action = 'other') {
		if (!data || typeof data !== 'object') return;
		const prevFx = state.battleFxKind;
		const prevRedArr = [...state.red];
		const prevYellowArr = [...state.yellow];
	
		isApplyingRemoteState = true;
		try {
			if (Array.isArray(data.red) && data.red.length === 3) state.red = data.red;
			if (Array.isArray(data.yellow) && data.yellow.length === 3) state.yellow = data.yellow;
			if (Array.isArray(data.trades)) state.trades = normalizeTrades(data.trades);
			if (Array.isArray(data.battleHistory)) state.battleHistory = normalizeBattleHistory(data.battleHistory);
			state.sorted = Boolean(data.sorted);
			state.unsortedView = Boolean(data.unsortedView);
			state.preSort = data.preSort || null;
			state.battleResult = data.battleResult || null;
			state.battleFxKind = data.battleFxKind || null;
			if ('rollButtonMode' in data) {
				const mode = ['all', 'split', 'hidden'].includes(data.rollButtonMode) ? data.rollButtonMode : 'all';
				state.rollButtonMode = mode;
				state.splitRollButtons = mode === 'split';
			} else if ('splitRollButtons' in data) {
				state.splitRollButtons = Boolean(data.splitRollButtons);
				state.rollButtonMode = state.splitRollButtons ? 'split' : 'all';
			}
			if ('atkRolled' in data) state.atkRolled = Boolean(data.atkRolled);
			if ('defRolled' in data) state.defRolled = Boolean(data.defRolled);
			if ('manualAtkRolled' in data) state.manualAtkRolled = Boolean(data.manualAtkRolled);
			if ('manualDefRolled' in data) state.manualDefRolled = Boolean(data.manualDefRolled);
			syncManualRollFlags();
			const normalizeActor = (a) => {
				if (!a || typeof a !== 'object') return null;
				const color = a.color && ARMY_COLORS[a.color] ? a.color : null;
				const nick = typeof a.nick === 'string' ? a.nick.trim().slice(0, 14) : '';
				return (color || nick) ? { color, nick } : null;
			};
			if ('atkActor' in data) state.atkActor = normalizeActor(data.atkActor);
			if ('defActor' in data) state.defActor = normalizeActor(data.defActor);
			if ('lastResetColor' in data) {
				state.lastResetColor = data.lastResetColor && ARMY_COLORS[data.lastResetColor] ? data.lastResetColor : null;
			}
			if (data.match && typeof data.match === 'object') {
				state.match = { ...state.match, ...data.match };
			}

			saveState();

			const hasRemoteDice =
				(Array.isArray(state.red) && state.red.some(v => v !== null)) ||
				(Array.isArray(state.yellow) && state.yellow.some(v => v !== null));
			const isRollAction = action === 'roll_all' || action === 'roll_atk' || action === 'roll_def';

			renderDice();
			renderBattleHistory();
			renderTrades();
			renderMatch();
			updateRollButtonsUI();

			let maxDelay = 0;
			if (action === 'roll_all') {
				playSound('rollAll');
				maxDelay = scheduleComboAnim(['red', 'yellow'], { cancelHold: false });
			} else if (action === 'roll_atk' || action === 'roll_def') {
				const targetColor = action === 'roll_atk' ? 'red' : 'yellow';
				playSound('rollAll');
				maxDelay = scheduleComboAnim([targetColor], { cancelHold: false });
			} else if (action === 'roll_one') {
				const changedSlots = [];
				for (let i = 0; i < 3; i++) {
					if (state.red[i] !== null && state.red[i] !== prevRedArr[i]) changedSlots.push(['red', i]);
					if (state.yellow[i] !== null && state.yellow[i] !== prevYellowArr[i]) changedSlots.push(['yellow', i]);
				}
				if (changedSlots.length > 0) {
					playSound('die');
					changedSlots.forEach(([c, i]) => animateDie(c, i));
				}
			}
	
			if (!hasRemoteDice || !state.battleResult) {
				clearRevealTimer();
			} else if (data.revealPending && isRollAction) {
				scheduleResultReveal(680 + maxDelay);
			} else if (data.revealPending === false) {
				clearRevealTimer();
			}
	
			const didAnimate = action === 'roll_all' || action === 'roll_atk' || action === 'roll_def' || action === 'roll_one';
			if (prefs.battleEffectsEnabled && state.battleFxKind && state.battleFxKind !== prevFx) {
				triggerSpecialBattleEffect(state.battleFxKind, (didAnimate ? 680 : 0) + maxDelay, false);
			}
		} finally {
			isApplyingRemoteState = false;
		}
	}


	let lastSyncAction = 'other';
	
	function broadcastRoomState() {
		const msg = {
			type: 'SYNC_STATE',
			action: lastSyncAction,
			payload: getSharedPayload()
		};
		lastSyncAction = 'other';

		if (isRoomHost) {
			hostConnections = hostConnections.filter(conn => conn && conn.open);
			hostConnections.forEach(conn => {
				try { conn.send(msg); } catch (_) {}
			});
		} else if (guestConnection && guestConnection.open) {
			try { guestConnection.send(msg); } catch (_) {}
		}
	}

	function notifyRoomEvent(actionText) {
		if (!currentRoomCode) return;
		const me = getMyIdentity();
		if (!me) return;
		const who = formatActorLabel(me);
		if (!who) return;

		const msg = { type: 'ROOM_EVENT', text: `${who} ${actionText}` };
		if (isRoomHost) {
			hostConnections.forEach(conn => {
				if (conn && conn.open) {
					try { conn.send(msg); } catch (_) {}
				}
			});
		} else if (guestConnection && guestConnection.open) {
			try { guestConnection.send(msg); } catch (_) {}
		}
	}

	
	function getRoomShareUrl(code) {
		const url = new URL(window.location.href);
		url.search = '';
		url.hash = `sala=${encodeURIComponent(code)}`;
		return url.toString();
	}

	function renderRoomQRCode() {
		const qrWrap = document.getElementById('room-qr-wrap');
		const qrBox = document.getElementById('room-qr-code');
		if (!qrWrap || !qrBox) return;

		if (!currentRoomCode || !isRoomHost || typeof QRCode !== 'function') {
			qrWrap.classList.remove('show');
			qrBox.innerHTML = '';
			return;
		}

		qrBox.innerHTML = '';
		new QRCode(qrBox, {
			text: getRoomShareUrl(currentRoomCode),
			width: 148,
			height: 148,
			colorDark: '#0f172a',
			colorLight: '#ffffff',
			correctLevel: QRCode.CorrectLevel.M
		});
		qrWrap.classList.add('show');
	}

	function updateRoomUI() {
		const btnLive = document.getElementById('btn-live-room');
		const activePanel = document.getElementById('room-active-panel');
		const setupPanel = document.getElementById('room-setup-panel');
		const codeDisp = document.getElementById('room-code-display');
		const statusDisp = document.getElementById('room-status-display');
		const btnLeave = document.getElementById('btn-room-leave');
		if (!btnLive) return;

		const active = Boolean(currentRoomCode);
		const isHostReady = isRoomHost && Boolean(peerInstance && peerInstance.open);
		const isGuestReady = !isRoomHost && Boolean(guestConnection && guestConnection.open);
		const isOnline = active && (isHostReady || isGuestReady);
		const isReconnecting = active && !isOnline;
		
		if (btnLeave) {
			btnLeave.textContent = isRoomHost ? 'Encerrar Sala' : 'Sair da Sala';
		}
		
		const btnReopen = document.getElementById('btn-room-reopen');
		const lastHost = getLastHostCode();
		if (btnReopen) {
			if (!active && lastHost) {
				btnReopen.style.display = 'inline-flex';
				btnReopen.textContent = `Reabrir Sala ${lastHost} (Anfitrião)`;
			} else {
				btnReopen.style.display = 'none';
			}
		}

		btnLive.classList.toggle('connected', isOnline);
		btnLive.classList.toggle('reconnecting', isReconnecting);
		if (activePanel) activePanel.style.display = active ? 'block' : 'none';
		if (setupPanel) setupPanel.style.display = active ? 'none' : 'block';
		if (codeDisp) codeDisp.textContent = currentRoomCode || '----';

		if (statusDisp && active) {
			if (isRoomHost) {
				const count = hostConnections.filter(c => c && c.open).length;
				statusDisp.textContent = count > 0
					? `Anfitrião • ${count} jogador${count > 1 ? 'es' : ''} conectado${count > 1 ? 's' : ''}`
					: 'Anfitrião • Aguardando jogadores...';
			} else {
				if (guestConnection && guestConnection.open) {
					statusDisp.textContent = 'Conectado à mesa ao vivo ✓';
				} else if (guestHasConnectedOnce && guestReconnectAttempts > 0) {
					statusDisp.textContent = `Reconectando à sala (${guestReconnectAttempts}/${MAX_GUEST_RECONNECTS})...`;
				} else {
					statusDisp.textContent = 'Verificando sala...';
				}
			}
		}
		
		renderRoomMembers();
		renderRoomQRCode();
		syncScreenWakeLock();
	}
	
	// =========================================================
	// MANTER TELA ACESA (WAKE LOCK) + RECONEXÃO AO VOLTAR
	// =========================================================
	let screenWakeLock = null;
	
	let hostHeartbeatTimer = null;

	async function syncScreenWakeLock() {
		if (!('wakeLock' in navigator)) return;
		try {
			if (currentRoomCode && document.visibilityState === 'visible') {
				if (!screenWakeLock) {
					screenWakeLock = await navigator.wakeLock.request('screen');
					screenWakeLock.addEventListener('release', () => {
						screenWakeLock = null;
					});
				}
			} else if (screenWakeLock) {
				await screenWakeLock.release();
				screenWakeLock = null;
			}
		} catch (_) {}
	}

	function reopenHostRoomIfNeeded() {
		const code = currentRoomCode || (isRoomHost ? getLastHostCode() : '');
		if (!code) return;
		if (isRoomHost || (!currentRoomCode && getLastHostCode())) {
			if (peerInstance && !peerInstance.destroyed && peerInstance.disconnected && typeof peerInstance.reconnect === 'function') {
				currentRoomCode = code;
				isRoomHost = true;
				saveSessionRoom();
				updateRoomUI();
				try {
					peerInstance.reconnect();
					return;
				} catch (_) {}
			}
			if (!peerInstance || peerInstance.destroyed) {
				createHostRoom._retryCount = 0;
				createHostRoom(code);
			}
		}
	}

	document.addEventListener('visibilitychange', () => {
		if (document.visibilityState === 'visible') {
			syncScreenWakeLock();
			if (!currentRoomCode) {
				reopenHostRoomIfNeeded();
				return;
			}
			if (isRoomHost) {
				reopenHostRoomIfNeeded();
			} else if (!guestConnection || !guestConnection.open) {
				connectToHost(currentRoomCode);
			}
		}
	});

	window.addEventListener('online', () => {
		reopenHostRoomIfNeeded();
	});
	
	let lastHostPongAt = 0;

	function startGuestHeartbeat() {
		stopGuestHeartbeat();
		lastHostPongAt = Date.now();
		hostHeartbeatTimer = setInterval(() => {
			if (isRoomHost || !currentRoomCode) return;
			if (!guestConnection || !guestConnection.open) {
				scheduleGuestReconnect(currentRoomCode);
				return;
			}
			try { guestConnection.send({ type: 'PING', ts: Date.now() }); } catch (_) {}
			if (Date.now() - lastHostPongAt > 11000) {
				try { guestConnection.close(); } catch (_) {}
				scheduleGuestReconnect(currentRoomCode);
			}
		}, 4000);
	}

	function stopGuestHeartbeat() {
		if (hostHeartbeatTimer) {
			clearInterval(hostHeartbeatTimer);
			hostHeartbeatTimer = null;
		}
	}

	
	const SESSION_ROOM_KEY = 'war_companion_live_room';

	function saveSessionRoom() {
		try {
			if (currentRoomCode) {
				sessionStorage.setItem(SESSION_ROOM_KEY, JSON.stringify({
					code: currentRoomCode,
					isHost: isRoomHost
				}));
			} else {
				sessionStorage.removeItem(SESSION_ROOM_KEY);
			}
		} catch (_) {}
	}

	function leaveRoom(silent = false) {
		stopGuestHeartbeat();
		if (!silent && isRoomHost) {
			setLastHostCode(null);
			notifyHostEnded();
		}

		clearGuestReconnect();
		guestHasConnectedOnce = false;
		guestIsJoiningInitial = false;
		roomMembers.clear();

		if (guestConnection) {
			try { guestConnection.close(); } catch (_) {}
			guestConnection = null;
		}
		hostConnections.forEach(c => { try { c.close(); } catch (_) {} });
		hostConnections = [];
		if (peerInstance) {
			const reclaimTimer = hostReclaimTimers.get(peerInstance);
			if (reclaimTimer) {
				clearTimeout(reclaimTimer);
				hostReclaimTimers.delete(peerInstance);
			}
			try { peerInstance.destroy(); } catch (_) {}
			peerInstance = null;
		}
		currentRoomCode = null;
		isRoomHost = false;
		saveSessionRoom();
		updateRoomUI();
		if (!silent) {
			try { history.replaceState(null, '', window.location.pathname); } catch (_) {}
			showToast('Sala encerrada');
		}
	}
	
	const LAST_HOST_CODE_KEY = 'war_companion_last_host_code';

	function getLastHostCode() {
		try { return localStorage.getItem(LAST_HOST_CODE_KEY) || ''; } catch (_) { return ''; }
	}

	function setLastHostCode(code) {
		try {
			if (code) localStorage.setItem(LAST_HOST_CODE_KEY, code);
			else localStorage.removeItem(LAST_HOST_CODE_KEY);
		} catch (_) {}
	}
	
	function broadcastRoomMembers() {
		if (!isRoomHost || !peerInstance) return;
		const members = [
			{ peerId: peerInstance.id, profile: getMyIdentity() }
		];
		hostConnections.forEach(c => {
			if (c && c.open && c.peer) {
				members.push({ peerId: c.peer, profile: roomMembers.get(c.peer) || null });
			}
		});
		const msg = { type: 'ROOM_MEMBERS', members };
		hostConnections.forEach(c => {
			if (c && c.open) {
				try { c.send(msg); } catch (_) {}
			}
		});
	}

	function createHostRoom(customCode = null) {
		if (typeof Peer !== 'function') {
			showToast('Biblioteca PeerJS indisponível offline');
			return;
		}
		leaveRoom(true);
		const requestedCode = customCode ? String(customCode).trim().toUpperCase() : null;
		const retryCount = Number(createHostRoom._retryCount || 0);
		const code = requestedCode || String(Math.floor(1000 + Math.random() * 9000));
		currentRoomCode = code;
		isRoomHost = true;
		saveSessionRoom();
		setLastHostCode(code);
		updateRoomUI();

		const peer = new Peer(ROOM_PREFIX + code);
		peerInstance = peer;
		peerInstance.on('open', () => {
			createHostRoom._retryCount = 0;
			sendHelloToRoom();
			renderRoomMembers();
			updateRoomUI();
			showToast(`Sala ${code} criada!`);
		});
		peerInstance.on('connection', (conn) => {
			hostConnections.push(conn);
			conn.on('open', () => {
				updateRoomUI();
				showToast('Novo jogador entrou na sala!');
				conn.send({ type: 'SYNC_STATE', payload: getSharedPayload() });
				broadcastRoomMembers();
			});
			conn.on('data', (msg) => {
				if (!msg || typeof msg !== 'object') return;
				if (msg.type === 'PING') {
					try { conn.send({ type: 'PONG', ts: msg.ts }); } catch (_) {} return;
				} else if (msg.type === 'SYNC_STATE') {
					applyRemotePayload(msg.payload, msg.action);
					hostConnections.forEach(other => {
						if (other !== conn && other.open) {
							try { other.send(msg); } catch (_) {}
						}
					});
				} else if (msg.type === 'HELLO') {
					roomMembers.set(conn.peer, msg.profile || null);
					renderRoomMembers();
					broadcastRoomMembers();
				} else if (msg.type === 'ROOM_EVENT' && msg.text) {
					showToast(msg.text);
					hostConnections.forEach(other => {
						if (other !== conn && other.open) {
							try { other.send(msg); } catch (_) {}
						}
					});
				}
			});
			conn.on('close', () => {
				hostConnections = hostConnections.filter(c => c !== conn);
				roomMembers.delete(conn.peer);
				renderRoomMembers();
				updateRoomUI();
				broadcastRoomMembers();
				showToast('Um jogador saiu da sala');
			});
		});
		peerInstance.on('error', (err) => {
			if (peerInstance !== peer) return;
			if (err && err.type === 'unavailable-id') {
				if (requestedCode && retryCount < 4) {
					const nextRetry = retryCount + 1;
					const delayMs = 900 * nextRetry;
					showToast(`Aguardando liberar a sala ${requestedCode} (${nextRetry}/4)...`);
					const reclaimTimer = setTimeout(() => {
						if (!isRoomHost || currentRoomCode !== requestedCode) return;
						createHostRoom._retryCount = nextRetry;
						createHostRoom(requestedCode);
					}, delayMs);
					hostReclaimTimers.set(peer, reclaimTimer);
					return;
				}
				if (requestedCode) {
					createHostRoom._retryCount = 0;
					showToast(`Sala ${requestedCode} ainda em uso no servidor`);
					currentRoomCode = null;
					isRoomHost = false;
					saveSessionRoom();
					updateRoomUI();
					return;
				}
				createHostRoom._retryCount = 0;
				createHostRoom(); // Tenta outro código se colidir na criação inicial
			} else {
				createHostRoom._retryCount = 0;
				showToast('Erro na conexão da sala');
				leaveRoom(true);
			}
		});
	}

	function connectToHost(code) {
		if (!peerInstance || peerInstance.destroyed) {
			joinGuestRoom(code);
			return;
		}
		if (guestConnection) {
			try { guestConnection.close(); } catch (_) {}
		}

		guestConnection = peerInstance.connect(ROOM_PREFIX + code, { reliable: true });

		guestConnection.on('open', () => {
			const wasReconnecting = guestReconnectAttempts > 0;
			guestHasConnectedOnce = true;
			clearGuestReconnect();
			sendHelloToRoom();
			setTimeout(sendHelloToRoom, 350);
			renderRoomMembers();
			updateRoomUI();
			showToast(wasReconnecting ? `Reconectado à sala ${code}!` : `Conectado à sala ${code}!`);
			startGuestHeartbeat();
		});

		guestConnection.on('data', (msg) => {
			if (!msg || typeof msg !== 'object') return;
			if (msg.type === 'PONG') { lastHostPongAt = Date.now(); return; 
			} else if (msg.type === 'ROOM_MEMBERS' && Array.isArray(msg.members)) {
				roomMembers.clear();
				const myId = peerInstance ? peerInstance.id : null;
				msg.members.forEach(m => {
					if (!m || !m.peerId || m.peerId === myId) return;
					roomMembers.set(m.peerId, m.profile || null);
				});
				renderRoomMembers();
				return;
			}else if (msg.type === 'SYNC_STATE') {
				applyRemotePayload(msg.payload, msg.action);
			} else if (msg.type === 'HELLO') {
				roomMembers.set(guestConnection.peer, msg.profile || null);
				renderRoomMembers();
				broadcastRoomMembers();
			} else if (msg.type === 'ROOM_EVENT' && msg.text) {
				showToast(msg.text);
			} else if (msg.type === 'ROOM_CLOSED') {
				stopGuestHeartbeat();
				if (guestConnection) {
					try { guestConnection.close(); } catch (_) {}
					guestConnection = null;
				}
				if (currentRoomCode && guestHasConnectedOnce) {
					showToast('Anfitrião suspendeu a sala — tentando reconectar...');
					scheduleGuestReconnect(currentRoomCode);
				} else {
					showToast('O anfitrião encerrou a sala');
					leaveRoom(true);
				}
			} else if (msg.type === 'ROOM_ENDED') {
				showToast('O anfitrião encerrou a sala');
				leaveRoom(true);
			}
		});

		guestConnection.on('close', () => {
			if (currentRoomCode === code && !isRoomHost) {
				if (!guestHasConnectedOnce) {
					showToast('Sala indisponível');
					leaveRoom(true);
					return;
				}
				if (guestReconnectAttempts === 0) {
					showToast('Conexão perdida — tentando reconectar...');
				}
				scheduleGuestReconnect(code);
			}
		});

		guestConnection.on('error', () => {
			if (currentRoomCode === code && !isRoomHost) {
				if (!guestHasConnectedOnce) {
					showToast('Falha ao conectar na sala');
					leaveRoom(true);
					return;
				}
				scheduleGuestReconnect(code);
			}
		});
	}

	function joinGuestRoom(rawCode) {
		const code = String(rawCode || '').trim().toUpperCase();
		if (!code) {
			showToast('Digite o código da sala');
			return;
		}
		if (typeof Peer !== 'function') {
			showToast('Biblioteca PeerJS indisponível offline');
			return;
		}
		leaveRoom(true);
		currentRoomCode = code;
		isRoomHost = false;
		guestHasConnectedOnce = false;
		guestIsJoiningInitial = true;
		saveSessionRoom();
		updateRoomUI();
		
		guestJoinTimeoutTimer = setTimeout(() => {
			if (!guestIsJoiningInitial || guestHasConnectedOnce || currentRoomCode !== code) return;
			showToast('Sala não encontrada ou sem resposta');
			leaveRoom(true);
		}, GUEST_JOIN_TIMEOUT_MS);

		peerInstance = new Peer();
		peerInstance.on('open', () => {
			if (currentRoomCode !== code || isRoomHost) return;
			connectToHost(code);
		});
		peerInstance.on('error', (err) => {
			if (currentRoomCode !== code || isRoomHost) return;
			if (guestIsJoiningInitial && !guestHasConnectedOnce) {
				showToast(err && err.type === 'peer-unavailable'
					? 'Sala não encontrada'
					: 'Não foi possível entrar na sala');
				leaveRoom(true);
				return;
			}
			if (err && err.type === 'peer-unavailable') {
				scheduleGuestReconnect(code);
			} else {
				showToast('Sala não encontrada');
				leaveRoom(true);
			}
		});
	}
		
	function updateProfileUI() {
		const c = state.playerColor;
		const lbl = document.getElementById('profile-army-label');
		const btnLive = document.getElementById('btn-live-room');
		if (lbl) lbl.textContent = c && ARMY_COLORS[c] ? ARMY_COLORS[c] : 'Sem cor';
		if (btnLive) {
			btnLive.classList.remove('army-black', 'army-white', 'army-red', 'army-blue', 'army-green', 'army-yellow');
			if (c && ARMY_COLORS[c]) {
				btnLive.classList.add(`army-${c}`);
			}
		}
		document.querySelectorAll('.army-swatch').forEach(btn => {
			btn.classList.toggle('active', (btn.dataset.color || null) === (c || null));
		});
		const nickInput = document.getElementById('input-player-nick');
		if (nickInput && document.activeElement !== nickInput) {
			nickInput.value = state.playerNick || '';
		}
	}

	function renderRoomMembers() {
		const listEl = document.getElementById('room-players-list');
		if (!listEl) return;
		if (!currentRoomCode) {
			listEl.innerHTML = '';
			return;
		}
		const chips = [];
		const me = getMyIdentity();
		const myLabel = (me && me.nick) || (me && me.color && ARMY_COLORS[me.color]) || 'Você';
		chips.push(`<span class="room-player-chip">${renderArmyDotHtml(me && me.color)}${escapeHtml(myLabel)}</span>`);
		roomMembers.forEach((info) => {
			const name = (info && info.nick) || (info && info.color && ARMY_COLORS[info.color]) || 'Jogador';
			chips.push(`<span class="room-player-chip">${renderArmyDotHtml(info && info.color)}${escapeHtml(name)}</span>`);
		});
		listEl.innerHTML = chips.join('');
	}

	function sendHelloToRoom() {
		const msg = { type: 'HELLO', profile: getMyIdentity() };
		if (isRoomHost) {
			hostConnections.forEach(c => { if (c && c.open) try { c.send(msg); } catch (_) {} });
		} else if (guestConnection && guestConnection.open) {
			try { guestConnection.send(msg); } catch (_) {}
		}
	}

	document.querySelectorAll('.army-swatch').forEach(btn => {
		btn.addEventListener('click', () => {
			state.playerColor = btn.dataset.color || null;
			playSound('turn');
			saveState();
			updateProfileUI();
			renderRoomMembers();
			sendHelloToRoom();
		});
	});

	const inputPlayerNick = document.getElementById('input-player-nick');
	if (inputPlayerNick) {
		inputPlayerNick.addEventListener('input', () => {
			state.playerNick = inputPlayerNick.value.slice(0, 14);
			saveState();
			renderRoomMembers();
			sendHelloToRoom();
		});
	}
	updateProfileUI();

	const roomModal = document.getElementById('room-modal');
	const btnLiveRoom = document.getElementById('btn-live-room');
	
	const btnReopenEl = document.getElementById('btn-room-reopen');
		if (btnReopenEl) {
			btnReopenEl.addEventListener('click', () => {
				const last = getLastHostCode();
				if (last) createHostRoom(last);
			});
		}
	
	if (btnLiveRoom && roomModal) {
		btnLiveRoom.addEventListener('click', () => {
			clearAllConfirms();
			playSound('turn');
			updateRoomUI();
			roomModal.classList.add('open');
		});

		document.getElementById('room-close').addEventListener('click', () => roomModal.classList.remove('open'));
		roomModal.addEventListener('click', (e) => { if (e.target === roomModal) roomModal.classList.remove('open'); });
		document.getElementById('btn-room-create').addEventListener('click', () => createHostRoom());
		document.getElementById('btn-room-join').addEventListener('click', () => {
			joinGuestRoom(document.getElementById('input-room-code').value);
		});

		document.getElementById('btn-room-leave').addEventListener('click', () => leaveRoom(false));
		document.getElementById('btn-room-copy-link').addEventListener('click', () => {
			if (!currentRoomCode) return;
			const url = new URL(window.location.href);
			url.search = '';
			url.hash = `sala=${encodeURIComponent(currentRoomCode)}`;
			const shareUrl = url.toString();
			if (navigator.clipboard && navigator.clipboard.writeText) {
				navigator.clipboard.writeText(shareUrl)
					.then(() => showToast('Link da sala copiado!'))
					.catch(() => prompt('Copie o link da sala:', shareUrl));
			} else {
				prompt('Copie o link da sala:', shareUrl);
			}
		});

		// 1. Verifica se abriu via link (#sala=XXXX ou ?sala=XXXX)
		const hashMatch = window.location.hash.match(/sala=([A-Za-z0-9]+)/i);
		const urlSala = (hashMatch && hashMatch[1]) || new URLSearchParams(window.location.search).get('sala');

		if (urlSala) {
			const inputCode = document.getElementById('input-room-code');
			if (inputCode) inputCode.value = urlSala.toUpperCase();
			setTimeout(() => joinGuestRoom(urlSala), 500);
		} else {
			// 2. Se deu F5, restaura automaticamente como anfitrião ou convidado
			let restored = false;
			try {
				const savedRoom = JSON.parse(sessionStorage.getItem(SESSION_ROOM_KEY) || 'null');
				if (savedRoom && savedRoom.code) {
					restored = true;
					setTimeout(() => {
						if (savedRoom.isHost) createHostRoom(savedRoom.code);
						else joinGuestRoom(savedRoom.code);
					}, 500);
				}
			} catch (_) {}

			// 3. Se fechou a aba do anfitrião e voltou depois, reabre a sala dele automaticamente
			if (!restored) {
				const lastHostCode = getLastHostCode();
				if (lastHostCode) {
					setTimeout(() => {
						if (!currentRoomCode) createHostRoom(lastHostCode);
					}, 600);
				}
			}
		}
	}
	
	function notifyHostClosing() {
		if (!isRoomHost || !currentRoomCode) return;
		hostConnections.forEach(c => {
			if (c && c.open) {
				try { c.send({ type: 'ROOM_CLOSED' }); } catch (_) {}
			}
		});
	}

	function notifyHostEnded() {
		if (!isRoomHost || !currentRoomCode) return;
		hostConnections.forEach(c => {
			if (c && c.open) {
				try { c.send({ type: 'ROOM_ENDED' }); } catch (_) {}
			}
		});
	}

	function updateRoomStatusText(text) {
	    const el = document.getElementById('room-status-display');
	    if (el) el.textContent = text;
	}

	function renderChangelog() {
		  const list = document.querySelector('#changelog-modal .changelog-list');
		  const items = Array.isArray(window.WAR_CHANGELOG) ? window.WAR_CHANGELOG : [];
		  if (!list || !items.length) return;
		
		  const frag = document.createDocumentFragment();
		  for (let i = 0; i < items.length; i++) {
			const entry = items[i];
			try {
			  const div = document.createElement('div');
			  div.className = 'changelog-item';
		
			  const strong = document.createElement('strong');
			  strong.textContent = entry.version;
		
			  const body = document.createElement('span');
			  body.innerHTML = entry.html;
		
			  div.append(strong, body);
			  frag.appendChild(div);
			} catch (err) {}
		  }
		  list.replaceChildren(frag);
	}

	function comboRollDelay(index, maxJitterMs = 140) {
		return index * 45 + Math.floor(Math.random() * maxJitterMs);
	}
	
	function scheduleComboAnim(colors, { cancelHold = true } = {}) {
		let maxDelay = 0;
		colors.forEach(color => {
			for (let i = 0; i < 3; i++) {
				if (state[color][i] === null) continue;
				if (cancelHold && typeof cancelDieHold === 'function') {
					cancelDieHold(color, i, false);
				}
				const delay = comboRollDelay(i);
				if (delay > maxDelay) maxDelay = delay;
				setTimeout(() => animateDie(color, i), delay);
			}
		});
		return maxDelay;
	}

	window.addEventListener('pagehide', () => {
		if (isRoomHost) {
			notifyHostClosing();
		}
	});
	
	// Inicialização
	renderDice();
	renderBattleHistory();
	renderTrades();
	renderMatch();
	renderChangelog();
})();
