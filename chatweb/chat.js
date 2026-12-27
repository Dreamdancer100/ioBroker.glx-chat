/*
 * GLX Chat – Oberfläche des Cloud-Moduls (/m/chat/).
 * Chatliste mit Ordnern | Chat mit Blasen, Antworten, Reaktionen, Anhängen, Sprachnachrichten, Umfragen, Bot-Tasten und Bot-Menü | Info-Spalte.
 * Vertrag: GLX-Cloud-Modul-Anbindung.md 3.4a (keine eigene Kopfzeile im Rahmen), 3.9 (12 Designs, eigene Steuerelemente, kein alert/confirm/prompt).
 * © 2026 GLX Tools – glx-tools.de
 */
'use strict';
const $ = (s, w = document) => w.querySelector(s);
const $$ = (s, w = document) => [...w.querySelectorAll(s)];
const START = JSON.parse($('#start').dataset.start);
const SPRACHEN = ['de', 'en', 'fr', 'it', 'es', 'nl'];
const SPRACHNAMEN = { de: 'Deutsch', en: 'English', fr: 'Français', it: 'Italiano', es: 'Español', nl: 'Nederlands' };
let SPR = SPRACHEN.includes(START.sprache) ? START.sprache : 'de';
/** Übersetzung: Schlüssel ist der deutsche Text, sprachen.js liefert [en, fr, it, es, nl] */
function T(de, ...werte) {
	let s = de;
	if (SPR !== 'de') { const z = (window.GLXC_TEXTE || {})[de]; if (z) s = z[SPRACHEN.indexOf(SPR) - 1] || z[0] || de; }
	return werte.length ? s.replace(/\{(\d)\}/g, (_, i) => werte[+i] ?? '') : s;
}
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const RAHMEN = !!START.rahmen || window.parent !== window;
const HERKUNFT = location.origin;
const GROB = matchMedia('(pointer: coarse)').matches;
const schmal = () => innerWidth < (RAHMEN ? 901 : 760);

const Z = {
	ich: null, chats: [], bots: [], benutzer: [], einst: {}, takt: 0, version: '', gesperrt: false, grenze: 8 << 20, gespeichert: 0, ntfy: '',
	ordner: 'alle', suche: '', offen: 0, verlauf: null, ansicht: 'liste', seite: '', seiteTeil: '', info: false,
	antwort: null, bearbeiten: null, anhaenge: [], tastaturZu: false, tippen: new Map(), auswahl: new Set(),
	geladen: false, aufnahme: null, laedt: false,
};

/* ================================================================== Symbole */
const EIGEN = {
	plus: '<path d="M12 5v14M5 12h14"/>',
	suche: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
	senden: '<path d="M4 12l16-8-6 16-3-7z"/><path d="M11 13l9-9"/>',
	mikro: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
	anhang: '<path d="M20 11.5l-8.2 8.2a5 5 0 0 1-7-7l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4L15 7.1"/>',
	smiley: '<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5a4.5 4.5 0 0 0 7 0"/><path d="M9 9.5h.01M15 9.5h.01" stroke-width="2.6"/>',
	antworten: '<path d="M10 8L4 13l6 5"/><path d="M4 13h10a6 6 0 0 1 6 6"/>',
	weiterleiten: '<path d="M14 8l6 5-6 5"/><path d="M20 13H10a6 6 0 0 0-6 6"/>',
	anheften: '<path d="M9 4h6l-1 6 3 3H7l3-3z"/><path d="M12 16v5"/>',
	kopieren: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/>',
	bearbeiten: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M14 6l4 4"/>',
	loeschen: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>',
	haken: '<path d="M5 12l5 5 9-10"/>',
	haken2: '<path d="M2 12.5l4.5 4.5 9-10M9.5 16l1 1 9-10"/>',
	uhr: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
	x: '<path d="M6 6l12 12M18 6L6 18"/>',
	zurueck: '<path d="M15 5l-7 7 7 7"/>',
	runter: '<path d="M6 9l6 6 6-6"/>',
	hoch: '<path d="M6 15l6-6 6 6"/>',
	mehr: '<circle cx="12" cy="5" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="19" r="1.4" fill="currentColor"/>',
	info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/>',
	bot: '<rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 8V4M9 13h.01M15 13h.01M9 17h6" stroke-width="2"/><circle cx="12" cy="3.5" r="1"/>',
	gruppe: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20a6 6 0 0 1 12 0"/><circle cx="17" cy="9" r="2.6"/><path d="M15.5 14.3A5 5 0 0 1 21 19"/>',
	kanal: '<path d="M4 10v4h3l6 4V6L7 10z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"/>',
	person: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
	lesezeichen: '<path d="M6 3h12v18l-6-4-6 4z"/>',
	glocke: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>',
	stumm: '<path d="M6 16V11a6 6 0 0 1 9.5-4.9M18 11v5l2 2H8"/><path d="M10 21h4M3 3l18 18"/>',
	archiv: '<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9M10 13h4"/>',
	oben: '<path d="M9 4h6l-1 6 3 3H7l3-3z"/><path d="M12 16v5"/>',
	bild: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>',
	datei: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5"/>',
	ort: '<path d="M12 21s-7-6.5-7-12a7 7 0 0 1 14 0c0 5.5-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>',
	umfrage: '<path d="M5 20V10M12 20V4M19 20v-7"/>',
	kontakt: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="11" r="2.5"/><path d="M5 17a4 4 0 0 1 8 0M15 9h3M15 13h3"/>',
	play: '<path d="M7 4l13 8-13 8z" fill="currentColor"/>',
	pause: '<path d="M7 4h4v16H7zM13 4h4v16h-4z" fill="currentColor"/>',
	herunterladen: '<path d="M12 4v12M7 11l5 5 5-5M4 20h16"/>',
	tastatur: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10" stroke-width="2"/>',
	menue: '<path d="M4 6h16M4 12h16M4 18h16"/>',
	einstellungen: '<circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.1-1.2l2-1.5-2-3.4-2.3.9a7 7 0 0 0-2-1.2L14.2 3h-4l-.4 2.6a7 7 0 0 0-2 1.2l-2.3-.9-2 3.4 2 1.5A7 7 0 0 0 5 12c0 .4 0 .8.1 1.2l-2 1.5 2 3.4 2.3-.9a7 7 0 0 0 2 1.2l.4 2.6h4l.4-2.6a7 7 0 0 0 2-1.2l2.3.9 2-3.4-2-1.5c.1-.4.1-.8.1-1.2z"/>',
	hilfe: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01"/>',
	schluessel: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3"/>',
	auge: '<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.9" fill="currentColor" stroke="none"/>',
	ausloggen: '<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/>',
	export: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',
	besen: '<path d="M14 3l-4 9M6 13h10l2 8H4z"/>',
	push: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/><circle cx="18" cy="5" r="3" fill="currentColor" stroke="none"/>',
	liste: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
	stern: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
	ungelesen: '<circle cx="12" cy="12" r="5" fill="currentColor" stroke="none"/>',
	gelesen: '<path d="M5 12l5 5 9-10"/>',
	start: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',
	zeit: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
	leise: '<path d="M4 10v4h3l5 4V6L7 10z"/><path d="M17 9l4 6M21 9l-4 6"/>',
	auswahl: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 12l3 3 5-6"/>',
};
const NUR_EIGEN = new Set(['senden', 'mikro', 'anhang', 'smiley', 'antworten', 'weiterleiten', 'anheften', 'haken2', 'bot', 'gruppe', 'kanal', 'lesezeichen', 'stumm', 'archiv', 'oben', 'umfrage', 'kontakt', 'play', 'pause', 'tastatur', 'mehr', 'push', 'ungelesen', 'gelesen', 'start', 'leise', 'auswahl', 'ort', 'haken', 'uhr', 'besen']);
function ic(name, klasse = '') {
	if (!NUR_EIGEN.has(name) && document.getElementById('s-' + name)) return `<svg class="ic ${klasse}" aria-hidden="true"><use href="#s-${name}"/></svg>`;
	return `<svg class="ic ${klasse}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${EIGEN[name] || EIGEN.info}</svg>`;
}
const knopf = (text, sym, attr = '', klasse = '') => `<button type="button" class="knopf ${klasse}" ${attr}>${sym ? ic(sym) : ''}<span>${esc(text)}</span></button>`;
const iknopf = (sym, tipp, attr = '', klasse = '') => `<button type="button" class="iknopf ${klasse}" title="${esc(tipp)}" aria-label="${esc(tipp)}" ${attr}>${ic(sym)}</button>`;
const haken = (an, text, attr = '') => `<button type="button" class="haken" role="checkbox" aria-checked="${an ? 'true' : 'false'}" ${attr}><span class="kasten">${ic('haken')}</span><span>${esc(text)}</span></button>`;

/* ================================================================== Schnittstelle */
async function api(m, p = {}) {
	let r;
	try {
		r = await fetch(START.api, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-GLX-CSRF': START.csrf }, body: JSON.stringify({ m, p }) });
	} catch { throw new Error(T('Keine Verbindung zur Cloud. Bitte später noch einmal versuchen.')); }
	let j = null; try { j = await r.json(); } catch { }
	if (!j) throw new Error(T('Die Cloud hat nicht richtig geantwortet.'));
	if (!j.ok) { const f = new Error(j.fehler || T('Fehler')); f.status = j.status; throw f; }
	return j.d;
}
async function tun(fn) { try { return await fn(); } catch (f) { meldung(f.message, 'fehler'); return undefined; } }

/* ================================================================== Kleinkram */
function meldung(text, art = 'ok', dauer = 3800) {
	let w = $('.meldungen'); if (!w) { w = document.createElement('div'); w.className = 'meldungen'; document.body.appendChild(w); }
	const m = document.createElement('div'); m.className = 'meldung ' + art; m.innerHTML = `${ic(art === 'fehler' ? 'info' : 'haken')}<span>${esc(text)}</span>`;
	w.appendChild(m); window.setTimeout(() => m.remove(), dauer);
}
function farbeAus(text) { let h = 0; for (const c of String(text)) h = (h * 31 + c.codePointAt(0)) >>> 0; return `hsl(${h % 360} 55% 48%)`; }
function kuerzel(name) { const t = String(name || '?').trim().split(/\s+/); return esc(((t[0] || '?')[0] + (t[1] ? t[1][0] : '')).toUpperCase()); }
function bildHtml(p, klasse = '', online = false) {
	if (!p) return `<span class="bild ${klasse}">?</span>`;
	if (p.gespeichert) return `<span class="bild ${klasse}">${ic('lesezeichen')}</span>`;
	const f = p.farbe || farbeAus(p.name || '?');
	const innen = p.bild ? `<img src="${esc(p.bild)}" alt="" loading="lazy">` : (p.bot ? ic('bot') : p.kanal ? ic('kanal') : p.gruppe ? ic('gruppe') : kuerzel(p.name));
	return `<span class="bild ${klasse}" style="background:${esc(f)}">${innen}${online ? '<i class="punkt-online"></i>' : ''}</span>`;
}
function zeitKurz(s) {
	if (!s) return '';
	const d = new Date(s * 1000), h = new Date();
	if (d.toDateString() === h.toDateString()) return d.toLocaleTimeString(SPR, { hour: '2-digit', minute: '2-digit' });
	const g = new Date(h); g.setDate(h.getDate() - 1);
	if (d.toDateString() === g.toDateString()) return T('Gestern');
	if (h - d < 6 * 86400000) return d.toLocaleDateString(SPR, { weekday: 'short' });
	return d.toLocaleDateString(SPR, { day: '2-digit', month: '2-digit', year: d.getFullYear() === h.getFullYear() ? undefined : '2-digit' });
}
const uhrzeit = s => new Date(s * 1000).toLocaleTimeString(SPR, { hour: '2-digit', minute: '2-digit' });
function tagText(s) {
	const d = new Date(s * 1000), h = new Date();
	if (d.toDateString() === h.toDateString()) return T('Heute');
	const g = new Date(h); g.setDate(h.getDate() - 1);
	if (d.toDateString() === g.toDateString()) return T('Gestern');
	return d.toLocaleDateString(SPR, { weekday: 'long', day: 'numeric', month: 'long', year: d.getFullYear() === h.getFullYear() ? undefined : 'numeric' });
}
function groesse(b) { if (b < 1024) return b + ' B'; if (b < 1048576) return (b / 1024).toFixed(0) + ' KB'; if (b < 1073741824) return (b / 1048576).toFixed(1) + ' MB'; return (b / 1073741824).toFixed(2) + ' GB'; }
const nurEmoji = t => { const s = String(t || '').trim(); return s.length > 0 && s.length <= 12 && /^(\p{Extended_Pictographic}|\p{Emoji_Component}|‍|️|\s)+$/u.test(s) && !/^[\d#*\s]+$/.test(s); };

/* ================================================================== Textformat (Markdown wie Telegram, HTML-Teilmenge) */
function linkHtml(u, text) {
	let h = u; if (/^www\./i.test(h)) h = 'https://' + h;
	if (!/^(https?:|mailto:|tel:)/i.test(h)) return esc(text ?? u);
	return `<a href="${esc(h)}" target="_blank" rel="noopener noreferrer">${esc(text ?? u)}</a>`;
}
function autoLinks(htmlSicher) {
	return htmlSicher.replace(/(^|[\s(>])((?:https?:\/\/|www\.)[^\s<]+[^\s<.,;:!?)'"])/gi, (_, a, u) => a + linkHtml(u.replace(/&amp;/g, '&')))
		.replace(/(^|[\s(>])@([a-z0-9][a-z0-9_]{2,40})/gi, (_, a, n) => `${a}<a href="#" data-a="erwaehnung" data-wer="${n}">@${n}</a>`);
}
function markdown(text) {
	const teile = [];
	let s = String(text);
	s = s.replace(/```(?:[a-z0-9]+\n)?([\s\S]*?)```/g, (_, c) => { teile.push(`<pre>${esc(c)}</pre>`); return `\u0000${teile.length - 1}\u0000`; });
	s = s.replace(/`([^`\n]+)`/g, (_, c) => { teile.push(`<code>${esc(c)}</code>`); return `\u0000${teile.length - 1}\u0000`; });
	s = s.replace(/\[([^\]\n]+)\]\(((?:https?:\/\/|mailto:|tel:)[^)\s]+)\)/g, (_, t, u) => { teile.push(linkHtml(u, t)); return `\u0000${teile.length - 1}\u0000`; });
	s = esc(s);
	s = s.replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>').replace(/(^|[^\w*])\*([^*\n]+)\*(?!\w)/g, '$1<b>$2</b>')
		.replace(/__([^_\n]+)__/g, '<i>$1</i>').replace(/(^|[^\w_])_([^_\n]+)_(?!\w)/g, '$1<i>$2</i>')
		.replace(/~~([^~\n]+)~~/g, '<s>$1</s>').replace(/(^|[^~])~([^~\n]+)~(?!~)/g, '$1<s>$2</s>')
		.replace(/\|\|([^|\n]+)\|\|/g, '<span class="spoiler" data-a="spoiler">$1</span>')
		.replace(/^&gt; ?(.*)$/gm, '<blockquote>$1</blockquote>');
	s = autoLinks(s);
	return s.replace(/\u0000(\d+)\u0000/g, (_, i) => teile[+i]);
}
const ERLAUBT = { B: 'b', STRONG: 'b', I: 'i', EM: 'i', U: 'u', INS: 'u', S: 's', STRIKE: 's', DEL: 's', CODE: 'code', PRE: 'pre', BLOCKQUOTE: 'blockquote', BR: 'br' };
function htmlSicher(text) {
	const doc = new DOMParser().parseFromString('<div>' + String(text) + '</div>', 'text/html');
	const geh = n => {
		if (n.nodeType === 3) return autoLinks(esc(n.nodeValue));
		if (n.nodeType !== 1) return '';
		const innen = [...n.childNodes].map(geh).join('');
		const tag = n.tagName;
		if (tag === 'A') { const h = n.getAttribute('href') || ''; return /^(https?:|mailto:|tel:)/i.test(h) ? `<a href="${esc(h)}" target="_blank" rel="noopener noreferrer">${innen}</a>` : innen; }
		if (tag === 'TG-SPOILER' || (tag === 'SPAN' && n.classList.contains('tg-spoiler'))) return `<span class="spoiler" data-a="spoiler">${innen}</span>`;
		const e = ERLAUBT[tag]; if (!e) return innen;
		return e === 'br' ? '<br>' : `<${e}>${innen}</${e}>`;
	};
	return [...doc.body.firstChild.childNodes].map(geh).join('');
}
function textHtml(n) {
	const t = n.text || '';
	if (n.format === 'html') return htmlSicher(t);
	if (n.format === 'markdown' || n.format === 'markdownv2' || Z.einst.markdown !== false) return markdown(t);
	return autoLinks(esc(t));
}

/* ================================================================== Cloud-Rahmen (3.4a) */
let kopfSchmal = null;
function kopfMelden() {
	if (!RAHMEN) return;
	parent.postMessage({
		glx: 'kopf', titel: T('Chat'), symbol: 'chat',
		menue: [
			{ id: 'neu', text: T('Neuer Chat'), symbol: 'plus' },
			{ id: 'gruppe', text: T('Neue Gruppe'), symbol: 'benutzer' },
			{ id: 'kanal', text: T('Neuer Kanal'), symbol: 'chat' },
			{ id: 'gespeichert', text: T('Gespeicherte Nachrichten'), symbol: 'stern' },
			{ id: 'bots', text: T('Meine Bots'), symbol: 'einstellungen' },
		],
		symbole: schmal() ? [] : [{ id: 'neu', symbol: 'plus', titel: T('Neuer Chat') }],
		einstellungen: { id: 'einstellungen', text: T('Chat'), symbol: 'chat', unter: [
			{ id: 'einst:allgemein', text: T('Allgemein'), symbol: 'einstellungen' },
			{ id: 'einst:push', text: T('Benachrichtigungen'), symbol: 'info' },
			{ id: 'einst:bots', text: T('Bots'), symbol: 'einstellungen' },
			{ id: 'einst:info', text: T('Lizenz und Version'), symbol: 'info' }] },
		hilfe: { id: 'hilfe', text: T('Hilfe zu Chat') },
		suche: { platzhalter: T('Chats und Nachrichten suchen') },
	}, HERKUNFT);
	kopfSchmal = schmal();
}
addEventListener('message', e => {
	if (e.origin !== HERKUNFT || e.source !== window.parent) return;
	const d = e.data; if (!d || typeof d !== 'object') return;
	if (d.glx === 'aussehen') aussehen(d);
	else if (d.glx === 'befehl') befehl(String(d.id || ''));
	else if (d.glx === 'suche') { Z.suche = String(d.text || ''); Z.ansicht = 'liste'; listeZeichnen(); globaleSuche(); }
});
function aussehen(d) {
	if (SPRACHEN.includes(d.sprache) && !Z.einst.sprache && SPR !== d.sprache) { SPR = d.sprache; document.documentElement.lang = SPR; }
	if (d.design) document.documentElement.dataset.design = String(d.design);
	if (d.farben && typeof d.farben === 'object') for (const [k, v] of Object.entries(d.farben)) if (/^--[a-z0-9-]+$/.test(k) && typeof v === 'string' && v.length < 200) document.documentElement.style.setProperty(k, v);
	if (typeof d.symbole_svg === 'string' && d.symbole_svg.startsWith('<svg')) {
		let h = $('#glx-symbole'); if (!h) { h = document.createElement('div'); h.id = 'glx-symbole'; h.hidden = true; document.body.appendChild(h); }
		const v = document.createElement('template'); v.innerHTML = d.symbole_svg;
		$$('script,foreignObject', v.content).forEach(x => x.remove());
		$$('*', v.content).forEach(x => [...x.attributes].forEach(a => { if (/^on/i.test(a.name) || /javascript:/i.test(a.value)) x.removeAttribute(a.name); }));
		h.replaceChildren(v.content);
	}
	if (Z.geladen) zeichnen();
	kopfMelden();
	appFarbenMelden();
}
/** GLX Chat Android: Farben des Designs an die App, damit ihre eigenen Pop-ups gleich aussehen */
function appFarbenMelden() {
	if (!window.GLXAndroid || typeof window.GLXAndroid.design !== 'function') return;
	try {
		const p = document.createElement('i'); p.hidden = true; document.body.appendChild(p);
		const f = v => { p.style.color = `var(${v})`; return getComputedStyle(p).color; };
		window.GLXAndroid.design(f('--flaeche'), f('--text'), f('--akzent'), f('--text2'));
		p.remove();
	} catch { }
}
function befehl(id) {
	if (id === 'neu') return neuerChatFenster();
	if (id === 'gruppe') return gruppeFenster('gruppe');
	if (id === 'kanal') return gruppeFenster('kanal');
	if (id === 'gespeichert') return chatOeffnen(Z.gespeichert);
	if (id === 'bots') return seiteOeffnen('bots');
	if (id === 'einstellungen') return seiteOeffnen('einst', 'allgemein');
	if (id.startsWith('einst:')) { const t = id.slice(6); return t === 'bots' ? seiteOeffnen('bots') : seiteOeffnen('einst', t); }
	if (id === 'hilfe') return seiteOeffnen('hilfe');
}
// Rechtsklick öffnet nie das Cloud-Menü: eigene Objekte bekommen eigene Menüs, freie Fläche nichts
document.addEventListener('contextmenu', e => {
	if (e.target.closest('input,textarea')) return;
	const b = e.target.closest('.zeile[data-id]');
	const c = e.target.closest('.ceintrag[data-chat]');
	if (b) { e.preventDefault(); return nachrichtMenue(+b.dataset.id, e.clientX, e.clientY, e.target.closest('.medien img, .medien video, a.datei')); }
	if (c) { e.preventDefault(); return chatMenue(+c.dataset.chat, e.clientX, e.clientY); }
	if (e.target.closest('a[href]') || String(getSelection())) return;
	e.preventDefault();
});
let druck = null;
document.addEventListener('touchstart', e => {
	const z = e.target.closest('.zeile[data-id], .ceintrag[data-chat]');
	if (!z || e.touches.length !== 1) return;
	const p = e.touches[0];
	druck = { z, x: p.clientX, y: p.clientY, uhr: window.setTimeout(() => { druck.lang = true; if (z.dataset.id) nachrichtMenue(+z.dataset.id, druck.x, druck.y); else chatMenue(+z.dataset.chat, druck.x, druck.y); }, 520) };
}, { passive: true });
document.addEventListener('touchmove', e => { if (druck && e.touches[0] && Math.hypot(e.touches[0].clientX - druck.x, e.touches[0].clientY - druck.y) > 10) { window.clearTimeout(druck.uhr); druck = null; } }, { passive: true });
document.addEventListener('touchend', e => { if (druck) { window.clearTimeout(druck.uhr); if (druck.lang) e.preventDefault(); druck = null; } });

/* ================================================================== Menüs und Fenster */
function menue(punkte, x, y, schnell = null) {
	$$('.kmenue').forEach(m => m.remove());
	const m = document.createElement('div'); m.className = 'kmenue'; m.setAttribute('role', 'menu');
	m.innerHTML = (schnell ? `<div class="schnell">${schnell.map((s, i) => `<button type="button" data-s="${i}">${s}</button>`).join('')}</div>` : '') +
		punkte.map((p, i) => p === '-' ? '<div class="trenn"></div>' : `<button type="button" data-i="${i}" class="${p.gefahr ? 'gefahr' : ''}">${ic(p.sym || 'info')}<span>${esc(p.text)}</span></button>`).join('');
	document.body.appendChild(m);
	const r = m.getBoundingClientRect();
	m.style.left = Math.max(6, Math.min(x, innerWidth - r.width - 6)) + 'px';
	m.style.top = Math.max(6, Math.min(y, innerHeight - r.height - 6)) + 'px';
	m.addEventListener('click', e => {
		const b = e.target.closest('button'); if (!b) return;
		m.remove(); zu();
		if (b.dataset.s !== undefined) schnell.tun(schnell[+b.dataset.s]); else punkte[+b.dataset.i].tun();
	});
	const weg = e => { if (!m.contains(e.target)) { m.remove(); zu(); } };
	const taste = e => { if (e.key === 'Escape') { m.remove(); zu(); } };
	const zu = () => { document.removeEventListener('mousedown', weg, true); document.removeEventListener('touchstart', weg, true); document.removeEventListener('keydown', taste, true); };
	window.setTimeout(() => { document.addEventListener('mousedown', weg, true); document.addEventListener('touchstart', weg, true); document.addEventListener('keydown', taste, true); }, 0);
	m.querySelector('button')?.focus({ preventScroll: true });
	return m;
}
/** Fenster mit Akzentrand. knoepfe: [{text, sym, art:'haupt'|'gefahr'|'leise', wert}] → Promise mit wert (oder null) */
function fenster(titel, inhalt, knoepfe = [], opt = {}) {
	return new Promise(fertig => {
		const d = document.createElement('div'); d.className = 'dunkel';
		d.innerHTML = `<div class="fenster ${opt.breit ? 'breit' : ''}" role="dialog" aria-modal="true"><div class="fkopf"><b>${esc(titel)}</b>${iknopf('x', T('Schließen'), 'data-f="zu"')}</div>
			<div class="finhalt">${inhalt}</div>${knoepfe.length ? `<div class="ffuss">${knoepfe.map((k, i) => knopf(k.text, k.sym, `data-k="${i}"`, k.art || '')).join('')}</div>` : ''}</div>`;
		document.body.appendChild(d);
		const ende = w => { d.remove(); document.removeEventListener('keydown', taste, true); fertig(w); };
		const taste = e => { if (e.key === 'Escape') { e.stopPropagation(); ende(null); } if (e.key === 'Enter' && opt.enter !== false && e.target.tagName === 'INPUT') { const k = knoepfe.findIndex(k => k.art !== 'leise' && k.art !== 'gefahr'); if (k >= 0) { e.preventDefault(); los(k); } } };
		const los = async i => { const k = knoepfe[i]; if (k.pruefen && !(await k.pruefen(d))) return; ende(k.wert !== undefined ? k.wert : (opt.lesen ? opt.lesen(d) : true)); };
		document.addEventListener('keydown', taste, true);
		d.addEventListener('mousedown', e => { if (e.target === d) d.dataset.weg = '1'; });
		d.addEventListener('click', e => {
			if (e.target === d && d.dataset.weg) return ende(null);
			delete d.dataset.weg;
			if (e.target.closest('[data-f="zu"]')) return ende(null);
			const k = e.target.closest('[data-k]'); if (k) return los(+k.dataset.k);
			const h = e.target.closest('.haken'); if (h && !h.dataset.a) h.setAttribute('aria-checked', h.getAttribute('aria-checked') === 'true' ? 'false' : 'true');
			opt.klick?.(e, d);
		});
		opt.fertig?.(d);
		window.setTimeout(() => (d.querySelector('[autofocus]') || d.querySelector('input,textarea'))?.focus(), 30);
	});
}
const frage = (titel, text, ja, gefahr = false) => fenster(titel, `<p>${esc(text)}</p>`, [{ text: T('Abbrechen'), art: 'leise', wert: false }, { text: ja, art: gefahr ? 'gefahr' : '', wert: true }]);
async function eingabe(titel, beschriftung, wert = '', opt = {}) {
	const r = await fenster(titel, `<label class="feld"><span>${esc(beschriftung)}</span>${opt.mehrzeilig ? `<textarea id="ein" rows="4" autofocus>${esc(wert)}</textarea>` : `<input id="ein" value="${esc(wert)}" autofocus maxlength="${opt.max || 200}">`}</label>${opt.hinweis ? `<p class="hinweis">${esc(opt.hinweis)}</p>` : ''}`,
		[{ text: T('Abbrechen'), art: 'leise', wert: null }, { text: opt.ok || T('Speichern') }], { lesen: d => $('#ein', d).value, enter: !opt.mehrzeilig });
	return r === null ? null : r;
}

/* ================================================================== Laden und Takt */
async function laden() {
	try {
		const s = await api('start');
		Z.ich = s.ich; Z.einst = s.einstellungen && !Array.isArray(s.einstellungen) ? s.einstellungen : {}; Z.benutzer = s.benutzer; Z.chats = s.chats; Z.bots = s.bots;
		Z.takt = s.takt; Z.version = s.version; Z.gesperrt = s.gesperrt; Z.blockiert = new Set(s.blockiert || []); Z.verwalter = s.ich?.rolle === 'verwalter'; Z.meldungenOffen = s.meldungen || 0; Z.kontoLoeschen = !!s.kontoLoeschen; Z.grenze = s.grenze; Z.gespeichert = s.gespeichert; Z.ntfy = s.ntfy_server;
		if (SPRACHEN.includes(Z.einst.sprache)) SPR = Z.einst.sprache; else if (SPRACHEN.includes(s.sprache)) SPR = s.sprache;
		document.documentElement.lang = SPR;
		einstAnwenden(); tastaturFarben();
		Z.geladen = true; appFarbenMelden();
		const ziel = +START.chat || +(location.hash.match(/chat=(\d+)/) || [])[1] || 0;
		zeichnen();
		kopfMelden();
		if (ziel) chatOeffnen(ziel);
		taktSchleife();
	} catch (f) {
		$('#app').innerHTML = `<div class="willkommen"><div>${ic('info', 'gross')}<h2>${esc(T('Chat konnte nicht geladen werden'))}</h2><p>${esc(f.message)}</p>${knopf(T('Erneut versuchen'), 'zurueck', 'data-a="neuladen"')}</div></div>`;
	}
}
function einstAnwenden() {
	const g = { klein: '14px', normal: '15px', gross: '17px', riesig: '19px' }[Z.einst.schrift] || '15px';
	document.documentElement.style.setProperty('--groesse', g);
	if (Z.einst.listeBreite) document.documentElement.style.setProperty('--liste', Math.max(240, Math.min(640, +Z.einst.listeBreite)) + 'px');
}
let taktLaeuft = false, taktFehler = 0;
async function taktSchleife() {
	if (taktLaeuft) return; taktLaeuft = true;
	while (true) {
		try {
			const r = await api('warten', { seit: Z.takt, chat: Z.offen, sekunden: document.hidden ? 25 : 20 });
			taktFehler = 0;
			// Neues Modul eingespielt: Seite neu laden (z. B. in GLX Chat Windows, das im Hintergrund weiterläuft)
			if (r.version && START.version && r.version !== START.version) { location.reload(); return; }
			Z.takt = r.takt;
			if (r.ereignisse.length) await ereignisse(r.ereignisse);
		} catch (f) {
			if (f.status === 401) { meldung(T('Bitte in GLX Cloud neu anmelden.'), 'fehler', 8000); break; }
			taktFehler++; await new Promise(z => window.setTimeout(z, Math.min(30000, 1500 * taktFehler)));
		}
	}
	taktLaeuft = false;
}
let listeNeu = null;
// Profilbilder ändern sich in der Cloud ohne Ereignis: Liste alle 5 Minuten und beim Zurückkehren auffrischen
async function listeAuffrischen() { if (!Z.geladen) return; const c = await api('chats').catch(() => null); if (c) { Z.chats = c; listeZeichnen(); } }
window.setInterval(() => { if (!document.hidden) listeAuffrischen(); }, 300000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) listeAuffrischen(); });
async function ereignisse(liste) {
	let verlaufNeu = false, liste2 = false, tastatur = false;
	for (const e of liste) {
		if (e.art === 'tippen' && e.daten && e.daten.wer !== Z.ich.t) { Z.tippen.set(e.chat + ':' + e.daten.wer, { name: e.daten.name, aktion: e.daten.aktion, bis: Date.now() + 6000, chat: e.chat }); tippenZeigen(); continue; }
		if (e.art === 'hinweis' && e.daten) { if (e.daten.fenster) fenster(T('Hinweis'), `<p>${esc(e.daten.text)}</p>`, [{ text: 'OK' }]); else if (e.daten.text) meldung(e.daten.text); if (e.daten.url) window.open(e.daten.url, '_blank', 'noopener'); continue; }
		liste2 = true;
		if (e.chat === Z.offen) { if (e.art === 'tastatur') tastatur = true; else verlaufNeu = true; }
		if (e.art === 'weg' && e.chat === Z.offen) { Z.offen = 0; Z.verlauf = null; Z.ansicht = 'liste'; }
		if (e.art === 'neu' && e.chat !== Z.offen && e.daten) tonSpielen(e.chat);
		if (e.art === 'neu' && e.daten) for (const k of [...Z.tippen.keys()]) if (k.startsWith(e.chat + ':')) Z.tippen.delete(k);
	}
	if (verlaufNeu || tastatur) await verlaufAktualisieren();
	if (liste2) { window.clearTimeout(listeNeu); listeNeu = window.setTimeout(async () => { const c = await tun(() => api('chats')); if (c) { Z.chats = c; listeZeichnen(); ungelesenMelden(); } }, verlaufNeu ? 0 : 150); }
}
function tonSpielen(chat) {
	const c = Z.chats.find(x => x.id === chat);
	if (c?.stumm || Z.einst.ton === false || !document.hidden && Z.offen === chat || HOST) return;
	try { const a = new (window.AudioContext || window.webkitAudioContext)(); const o = a.createOscillator(), g = a.createGain(); o.connect(g); g.connect(a.destination); o.frequency.value = 880; g.gain.setValueAtTime(.06, a.currentTime); g.gain.exponentialRampToValueAtTime(.0001, a.currentTime + .25); o.start(); o.stop(a.currentTime + .26); } catch { }
}
/* GLX Chat Windows/macOS: das Programm zeigt eigene Hinweise und die Zahl im Infobereich */
const HOST = window.chrome?.webview || window.webkit?.messageHandlers?.glx || window.GLXAndroid || null;
const hostSenden = d => { try { if (window.chrome?.webview) window.chrome.webview.postMessage(d); else if (window.GLXAndroid) window.GLXAndroid.post(JSON.stringify(d)); else window.webkit?.messageHandlers?.glx?.postMessage(d); } catch { } };
/* GLX Chat Android: App meldet ihr ntfy-Thema an (Push auch wenn die App zu ist) und erfährt den ntfy-Server */
window.glxAppPush = async (topic, name, mitInhalt) => {
	for (let i = 0; i < 40 && !Z.ich; i++) await new Promise(r => window.setTimeout(r, 250));
	if (!Z.ich) return '';
	await api('pushNtfy', { topic, name: name || 'Android', ohne_inhalt: !mitInhalt });
	return Z.ntfy || '';
};
let hostVorher = null;
function hostMelden(n) {
	if (!HOST) return;
	hostSenden({ glx: 'chat', m: 'zaehler', anzahl: n });
	const jetzt = new Map(Z.chats.map(c => [c.id, c.ungelesen || 0]));
	if (hostVorher) for (const c of Z.chats) {
		if (c.stumm || (c.ungelesen || 0) <= (hostVorher.get(c.id) || 0)) continue;
		if (!document.hidden && document.hasFocus() && Z.offen === c.id) continue;
		const v = c.vorschau || {};
		const wer = c.art === 'gruppe' && v.von && v.von !== 'ich' ? v.von + ': ' : '';
		hostSenden({ glx: 'chat', m: 'neu', chat: c.id, titel: chatTitel(c), text: wer + artText(v.art, v.text), offen: !document.hidden && document.hasFocus() });
	}
	hostVorher = jetzt;
}
if (HOST && window.chrome?.webview) window.chrome.webview.addEventListener('message', e => {
	const d = typeof e.data === 'string' ? (() => { try { return JSON.parse(e.data); } catch { return null; } })() : e.data;
	if (d?.glx === 'chat' && d.m === 'oeffnen' && d.chat) chatOeffnen(+d.chat);
});
window.glxChatOeffnen = id => chatOeffnen(+id);
/* Android-Zurück-Taste: erst Fenster/Seite/Chat schließen, sonst false (App geht in den Hintergrund) */
window.glxZurueck = () => {
	const zu = document.querySelector('.fenster [data-f="zu"]');
	if (zu) { zu.click(); return true; }
	if (document.querySelector('.bildansicht')) { document.querySelector('.bildansicht').click(); return true; }
	if (Z.seite) { Z.seite = ''; Z.ansicht = Z.offen ? 'chat' : 'liste'; zeichnen(); return true; }
	if (Z.offen) { entwurfSpeichern(); Z.ansicht = 'liste'; Z.info = false; Z.offen = 0; Z.verlauf = null; zeichnen(); return true; }
	return false;
};
function ungelesenMelden() {
	const n = Z.chats.reduce((s, c) => s + (c.stumm ? 0 : (c.ungelesen || 0)), 0);
	if (RAHMEN) parent.postMessage({ glx: 'zaehler', anzahl: n }, HERKUNFT);
	hostMelden(n);
	document.title = (n ? `(${n}) ` : '') + T('Chat');
}

/* ================================================================== Gerüst */
function zeichnen() {
	const app = $('#app');
	if (!$('.app', app)) app.innerHTML = `<div class="app"><aside class="links"></aside><main class="mitte"></main><aside class="rechts" hidden></aside></div>`;
	layout();
	listeZeichnen();
	mitteZeichnen();
	rechtsZeichnen();
}
function layout() {
	const a = $('.app'); if (!a) return;
	a.classList.toggle('schmal', schmal());
	a.dataset.ansicht = Z.ansicht;
	$('.rechts').hidden = !(Z.info && Z.offen && !Z.seite);
}
addEventListener('resize', () => { if (!Z.geladen) return; layout(); if (RAHMEN && kopfSchmal !== null && kopfSchmal !== schmal()) kopfMelden(); });

/* ------------------------------------------------------------------ Liste */
const ORDNER = [['alle', 'Alle'], ['ungelesen', 'Ungelesen'], ['personen', 'Personen'], ['gruppen', 'Gruppen'], ['kanaele', 'Kanäle'], ['bots', 'Bots'], ['archiv', 'Archiv']];
function imOrdner(c, o) {
	if (o === 'archiv') return c.archiv;
	if (c.archiv) return false;
	if (o === 'ungelesen') return c.ungelesen > 0;
	if (o === 'personen') return c.art === 'privat' || c.art === 'gespeichert';
	if (o === 'gruppen') return c.art === 'gruppe';
	if (o === 'kanaele') return c.art === 'kanal';
	if (o === 'bots') return c.art === 'bot';
	return true;
}
function chatPerson(c) {
	if (c.art === 'gespeichert') return { gespeichert: true, name: T('Gespeicherte Nachrichten') };
	if (c.partner) {
		// Bot-Bild/Name aus "Meine Bots" nehmen, falls die Chatliste älter ist
		const b = c.partner.bot && (Z.bots || []).find(x => x.t === c.partner.t);
		return b ? { ...c.partner, name: b.name || c.partner.name, bild: b.bild || c.partner.bild } : c.partner;
	}
	return { name: c.titel, bild: c.bild, gruppe: c.art === 'gruppe', kanal: c.art === 'kanal' };
}
const chatTitel = c => c.art === 'gespeichert' ? T('Gespeicherte Nachrichten') : (c.partner ? c.partner.name : c.titel);
function vorschauText(c) {
	if (c.entwurf && c.id !== Z.offen) return `<span class="entwurf">${esc(T('Entwurf'))}:</span> ${esc(c.entwurf)}`;
	const v = c.vorschau; if (!v) return c.art === 'bot' ? esc(T('Bot starten')) : '';
	if (v.geloescht) return `<i>${esc(T('Nachricht gelöscht'))}</i>`;
	const wer = (c.art === 'gruppe' && v.von) ? `<b>${esc(v.von === 'ich' ? T('Du') : v.von)}:</b> ` : (v.von === 'ich' && c.art !== 'gespeichert' ? `<b>${esc(T('Du'))}:</b> ` : '');
	return wer + esc(artText(v.art, v.text));
}
function artText(art, text) {
	const vor = { foto: '🖼️ ' + T('Foto'), video: '🎬 ' + T('Video'), audio: '🎵 ' + T('Audio'), sprache: '🎤 ' + T('Sprachnachricht'), datei: '📄 ' + T('Datei'), ort: '📍 ' + T('Standort'), kontakt: '👤 ' + T('Kontakt'), umfrage: '📊 ' + T('Umfrage'), sticker: T('Sticker'), animation: 'GIF' }[art];
	if (!vor) return text || '';
	if (text && ['umfrage', 'ort', 'kontakt'].includes(art)) return vor.split(' ')[0] + ' ' + text;
	return text ? `${vor}, ${text}` : vor;
}
function listeZeichnen() {
	const l = $('.links'); if (!l) return;
	const such = Z.suche.trim().toLowerCase();
	let chats = Z.chats.slice();
	const zahl = {}; for (const [o] of ORDNER) zahl[o] = chats.filter(c => imOrdner(c, o) && c.ungelesen > 0 && !c.stumm).length;
	const vorhanden = ORDNER.filter(([o]) => o === 'alle' || chats.some(c => imOrdner(c, o)));
	if (!vorhanden.some(([o]) => o === Z.ordner)) Z.ordner = 'alle';
	chats = such ? chats.filter(c => chatTitel(c).toLowerCase().includes(such) || (c.partner?.username || '').includes(such)) : chats.filter(c => imOrdner(c, Z.ordner));
	chats.sort((a, b) => (b.oben || 0) - (a.oben || 0) || (b.letzte || 0) - (a.letzte || 0));
	if (!$('.chatliste', l)) l.innerHTML = `<div class="links-oben">${RAHMEN && !schmal() ? '' : ''}<label class="suche">${ic('suche')}<input type="search" id="lsuche" placeholder="${esc(T('Suchen'))}" autocomplete="off"></label>${iknopf('plus', T('Neuer Chat'), 'data-a="neu"')}</div><nav class="ordner"></nav><div class="chatliste" role="list"></div><div class="links-unten"></div><div class="griff" title="${esc(T('Breite ziehen'))}"></div>`;
	const s = $('#lsuche', l); if (document.activeElement !== s) s.value = Z.suche;
	$('.ordner', l).innerHTML = vorhanden.map(([o, n]) => `<button type="button" data-a="ordner" data-o="${o}" class="${Z.ordner === o && !such ? 'an' : ''}">${esc(T(n))}${zahl[o] ? `<span class="zahl">${zahl[o]}</span>` : ''}</button>`).join('');
	$('.chatliste', l).innerHTML = chats.length ? chats.map(c => {
		const p = chatPerson(c);
		return `<div class="ceintrag ${c.id === Z.offen ? 'an' : ''}" role="listitem" data-chat="${c.id}" tabindex="0">${bildHtml(p, '', c.art === 'bot' ? c.bot_online : false)}
			<span class="name">${c.art === 'gruppe' ? ic('gruppe', 'klein') : c.art === 'kanal' ? ic('kanal', 'klein') : c.art === 'bot' ? ic('bot', 'klein') : ''}${esc(chatTitel(c))}</span>
			<span class="zeit">${c.vorschau?.eigen && c.vorschau.gelesen ? ic('haken2', 'klein') : ''}${esc(zeitKurz(c.vorschau?.datum || c.letzte))}</span>
			<span class="vor">${vorschauText(c)}</span>
			<span class="marken">${c.stumm ? `<span class="marke">${ic('stumm')}</span>` : ''}${c.oben ? `<span class="marke">${ic('oben')}</span>` : ''}${c.ungelesen ? `<span class="ungelesen ${c.stumm ? 'stumm' : ''}">${c.ungelesen > 999 ? '999+' : c.ungelesen}</span>` : ''}</span></div>`;
	}).join('') : `<div class="leer-liste">${such ? esc(T('Nichts gefunden.')) : esc(T('Noch keine Chats. Starte einen neuen Chat mit Plus.'))}</div>`;
	$('.links-unten', l).innerHTML = RAHMEN ? '' : `${knopf(T('Bots'), 'bot', 'data-a="seite" data-s="bots"', 'leise')}${knopf(T('Einstellungen'), 'einstellungen', 'data-a="seite" data-s="einst"', 'leise')}`;
	$('.links-unten', l).hidden = RAHMEN;
	ungelesenMelden();
}
async function globaleSuche() {
	const q = Z.suche.trim(); if (q.length < 2) return;
	const r = await tun(() => api('suchen', { text: q })); if (!r || Z.suche.trim() !== q) return;
	const l = $('.chatliste'); if (!l || !r.length) return;
	l.insertAdjacentHTML('beforeend', `<div class="liste-abschnitt" style="padding:0 8px">${esc(T('Nachrichten'))}</div>` + r.map(n => {
		const c = Z.chats.find(x => x.id === n.chat);
		return `<div class="ceintrag" data-chat="${n.chat}" data-um="${n.id}">${bildHtml(c ? chatPerson(c) : null)}<span class="name">${esc(c ? chatTitel(c) : '')}</span><span class="zeit">${esc(zeitKurz(n.datum))}</span><span class="vor">${esc(n.text)}</span><span></span></div>`;
	}).join(''));
}

/* ------------------------------------------------------------------ Mitte */
function mitteZeichnen() {
	const m = $('.mitte'); if (!m) return;
	if (Z.seite) return seiteZeichnen();
	if (!Z.offen || !Z.verlauf) {
		m.innerHTML = `<div class="willkommen"><div>${START.logo ? `<img class="logo" src="${esc(START.logo)}" alt="" width="84" height="84">` : ic('senden', 'gross')}<h2>${esc(T('Willkommen bei GLX Chat'))}</h2><p>${esc(T('Wähle links einen Chat oder starte einen neuen.'))}</p><div class="knopfreihe" style="justify-content:center">${knopf(T('Neuer Chat'), 'plus', 'data-a="neu"')}${knopf(T('Neue Gruppe'), 'gruppe', 'data-a="gruppe-neu"', 'leise')}</div></div></div>`;
		$('img.logo', m)?.addEventListener('error', x => x.target.replaceWith(document.createRange().createContextualFragment(ic('senden', 'gross'))));
		return;
	}
	const v = Z.verlauf, c = v.chat;
	m.innerHTML = `<header class="ckopf">${schmal() ? iknopf('zurueck', T('Zurück'), 'data-a="zurueck"') : ''}${bildHtml(chatPerson(c), '', c.art === 'bot' && c.bot_online)}
		<div class="titel" data-a="info"><b>${esc(chatTitel(c))}</b><small class="unter"></small></div>
		${iknopf('suche', T('Im Chat suchen'), 'data-a="chatsuche"')}${iknopf('info', T('Info'), 'data-a="info"', Z.info ? 'an' : '')}${iknopf('mehr', T('Mehr'), 'data-a="chatmenue"')}</header>
		<div class="pinleiste" hidden></div>
		<div class="verlauf ${Z.einst.hintergrund === false ? '' : 'hg-muster'}" tabindex="-1"></div>
		<div class="tippt"></div>
		<button type="button" class="unten-knopf" data-a="nachunten" hidden>${ic('runter')}</button>
		<footer class="eingabe"></footer>
		<div class="tastatur-platz"></div>`;
	unterZeile(); pinsZeichnen(); verlaufZeichnen(true); tastaturZeichnen(); eingabeZeichnen();
	const vl = $('.verlauf', m);
	vl.scrollTop = vl.scrollHeight; requestAnimationFrame(() => { vl.scrollTop = vl.scrollHeight; });
	vl.addEventListener('scroll', () => { $('.unten-knopf').hidden = vl.scrollHeight - vl.scrollTop - vl.clientHeight < 200; if (vl.scrollTop < 120) aeltereLaden(); }, { passive: true });
	m.addEventListener('dragover', e => { if (![...e.dataTransfer.types].includes('Files') || !v.chat.schreiben) return; e.preventDefault(); if (!$('.ziehen', m)) m.insertAdjacentHTML('beforeend', `<div class="ziehen">${esc(T('Dateien hier ablegen'))}</div>`); });
	m.addEventListener('dragleave', e => { if (!m.contains(e.relatedTarget)) $('.ziehen', m)?.remove(); });
	m.addEventListener('drop', e => { $('.ziehen', m)?.remove(); if (!e.dataTransfer.files.length) return; e.preventDefault(); dateienNehmen([...e.dataTransfer.files]); });
}
function unterZeile() {
	const u = $('.ckopf .unter'); if (!u || !Z.verlauf) return;
	const c = Z.verlauf.chat;
	const tip = [...Z.tippen.values()].filter(x => x.chat === c.id && x.bis > Date.now());
	if (tip.length) { u.classList.add('aktiv'); u.textContent = tip.length === 1 ? (c.art === 'privat' || c.art === 'bot' ? aktionText(tip[0].aktion) : `${tip[0].name} ${aktionText(tip[0].aktion)}`) : T('{0} Personen schreiben …', tip.length); return; }
	u.classList.remove('aktiv');
	if (c.art === 'gespeichert') u.textContent = T('Nur für dich');
	else if (c.art === 'bot') {
		// Jedes Programm hinter dem Bot (ioBroker, Node-RED …) mit eigenem Zustand, offline mit Uhrzeit
		const pr = c.bot_programme || [];
		if (pr.length) u.textContent = pr.map(p => p.online ? `🟢 ${p.name}` : `🔴 ${p.name} ${T('offline seit {0}', zeitKurz(p.zuletzt))}`).join(' · ');
		else u.textContent = c.bot_online ? T('Bot ist online') : (c.bot_zuletzt ? T('Bot offline seit {0}', zeitKurz(c.bot_zuletzt)) : T('Bot ist gerade nicht verbunden'));
	}
	else if (c.art === 'privat') u.textContent = c.partner?.username ? '@' + c.partner.username : '';
	else u.textContent = T('{0} Mitglieder', (c.liste || []).length);
}
const aktionText = a => ({ record_voice: T('nimmt eine Sprachnachricht auf …'), upload_photo: T('sendet ein Foto …'), upload_document: T('sendet eine Datei …') }[a] || T('schreibt …'));
let tippUhr = null;
function tippenZeigen() {
	unterZeile();
	const t = $('.tippt'); if (t && Z.verlauf) { const l = [...Z.tippen.values()].filter(x => x.chat === Z.offen && x.bis > Date.now()); t.textContent = l.length && Z.verlauf.chat.art === 'gruppe' ? l.map(x => x.name).join(', ') + ' ' + aktionText(l[0].aktion) : ''; }
	listeTippen();
	window.clearTimeout(tippUhr); tippUhr = window.setTimeout(() => { for (const [k, x] of Z.tippen) if (x.bis <= Date.now()) Z.tippen.delete(k); unterZeile(); const t2 = $('.tippt'); if (t2) t2.textContent = ''; listeTippen(); }, 6200);
}
function listeTippen() {
	for (const e of $$('.ceintrag[data-chat]')) {
		const id = +e.dataset.chat, l = [...Z.tippen.values()].filter(x => x.chat === id && x.bis > Date.now());
		const v = $('.vor', e); if (!v) continue;
		if (l.length) { if (!v.dataset.alt) v.dataset.alt = v.innerHTML; v.innerHTML = `<span style="color:var(--akzent)">${esc(aktionText(l[0].aktion))}</span>`; }
		else if (v.dataset.alt) { v.innerHTML = v.dataset.alt; delete v.dataset.alt; }
	}
}
function pinsZeichnen() {
	const p = $('.pinleiste'); if (!p || !Z.verlauf) return;
	const pins = Z.verlauf.chat.pins || [];
	p.hidden = !pins.length;
	if (!pins.length) return;
	const i = (Z.pinIndex || 0) % pins.length;
	p.innerHTML = `<span class="strich"></span><div class="text" data-a="springen" data-id="${pins[i].id}"><small>${esc(T('Angeheftet'))}${pins.length > 1 ? ` ${i + 1}/${pins.length}` : ''}</small>${esc(pins[i].text)}</div>${iknopf('x', T('Lösen'), `data-a="losloesen" data-id="${pins[i].id}"`)}`;
}

/* ------------------------------------------------------------------ Verlauf */
async function chatOeffnen(id, um = 0) {
	if (!id) return;
	if (Z.offen && Z.offen !== id) entwurfSpeichern();
	Z.seite = ''; Z.offen = id; Z.ansicht = 'chat'; Z.antwort = null; Z.bearbeiten = null; Z.anhaenge = []; Z.auswahl.clear(); Z.pinIndex = 0; Z.tastaturZu = false;
	if (RAHMEN) history.replaceState(null, '', '#chat=' + id);
	listeZeichnen(); layout();
	const v = await tun(() => api('verlauf', { chat: id, um }));
	if (!v || Z.offen !== id) return;
	Z.verlauf = v;
	const c = Z.chats.find(x => x.id === id);
	if (c && c.leer) delete c.leer;
	mitteZeichnen(); rechtsZeichnen(); layout();
	if (um) springen(um); else gelesenMelden();
	if (!GROB) $('.eingabe textarea')?.focus();
}
async function verlaufAktualisieren() {
	if (!Z.offen || !Z.verlauf) return;
	const id = Z.offen;
	const vl = $('.verlauf'), unten = vl ? vl.scrollHeight - vl.scrollTop - vl.clientHeight < 80 : true;
	const erst = Z.verlauf.nachrichten[0]?.id || 0;
	const v = await tun(() => api('verlauf', { chat: id, vor: 0 }));
	if (!v || Z.offen !== id) return;
	// ältere, schon geladene Nachrichten behalten
	const neu = new Map(v.nachrichten.map(n => [n.id, n]));
	const alt = Z.verlauf.nachrichten.filter(n => n.id < (v.nachrichten[0]?.id || Infinity) && n.id >= erst && !neu.has(n.id));
	v.nachrichten = [...alt, ...v.nachrichten];
	v.mehr = Z.verlauf.mehr;
	Z.verlauf = v;
	unterZeile(); pinsZeichnen(); verlaufZeichnen(unten); tastaturZeichnen();
	if (!$('.eingabe textarea') !== !v.chat.schreiben) eingabeZeichnen();
	if (unten) { const vl2 = $('.verlauf'); if (vl2) vl2.scrollTop = vl2.scrollHeight; }
	if (Z.info) rechtsZeichnen();
	if (unten && !document.hidden) gelesenMelden();
}
async function aeltereLaden() {
	const v = Z.verlauf; if (!v || !v.mehr || Z.laedt || !v.nachrichten.length) return;
	Z.laedt = true;
	const id = Z.offen, erst = v.nachrichten[0].id;
	const r = await tun(() => api('verlauf', { chat: id, vor: erst }));
	Z.laedt = false;
	if (!r || Z.offen !== id) return;
	const vl = $('.verlauf'), h = vl.scrollHeight;
	v.nachrichten = [...r.nachrichten, ...v.nachrichten]; v.mehr = r.mehr;
	verlaufZeichnen(false);
	vl.scrollTop += vl.scrollHeight - h;
}
let gelesenUhr = null;
function gelesenMelden() {
	const v = Z.verlauf; if (!v || !v.nachrichten.length) return;
	const letzte = v.nachrichten[v.nachrichten.length - 1].id;
	const c = Z.chats.find(x => x.id === Z.offen);
	if (c && (c.ungelesen || 0) === 0 && (c.gelesen || 0) >= letzte) return;
	window.clearTimeout(gelesenUhr);
	gelesenUhr = window.setTimeout(() => { api('gelesen', { chat: Z.offen, id: letzte }).catch(() => { }); if (c) { c.ungelesen = 0; c.gelesen = letzte; listeZeichnen(); } }, 300);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) gelesenMelden(); });

function verlaufZeichnen(nachUnten) {
	const vl = $('.verlauf'); if (!vl || !Z.verlauf) return;
	const v = Z.verlauf, c = v.chat, l = v.nachrichten;
	let html = v.mehr ? '' : (c.art === 'bot' && !l.length ? `<div class="sys">${esc(c.bot_beschreibung || T('Tippe auf Start, um den Bot zu benutzen.'))}</div>` : '');
	let tag = '';
	const gruppen = new Set();
	for (let i = 0; i < l.length; i++) {
		const n = l[i], vor = l[i - 1], nach = l[i + 1];
		const t = new Date(n.datum * 1000).toDateString();
		if (t !== tag) { tag = t; html += `<div class="tag">${esc(tagText(n.datum))}</div>`; }
		if (n.gruppe) { if (gruppen.has(n.gruppe)) continue; gruppen.add(n.gruppe); }
		if (n.art === 'system') { html += `<div class="sys">${esc(systemText(n))}</div>`; continue; }
		const album = n.gruppe ? l.filter(x => x.gruppe === n.gruppe) : [n];
		const folgt = nach && nach.von === n.von && nach.art !== 'system' && nach.datum - n.datum < 300 && new Date(nach.datum * 1000).toDateString() === t;
		const voran = vor && vor.von === n.von && vor.art !== 'system' && n.datum - vor.datum < 300 && new Date(vor.datum * 1000).toDateString() === t;
		html += nachrichtHtml(n, album, c, voran, folgt);
	}
	vl.innerHTML = html;
	if (nachUnten) vl.scrollTop = vl.scrollHeight;
	$$('img', vl).forEach(b => { if (!b.complete) b.addEventListener('load', () => { if (nachUnten && vl.scrollHeight - vl.scrollTop - vl.clientHeight < 400) vl.scrollTop = vl.scrollHeight; }, { once: true }); });
}
function systemText(n) {
	const d = n.daten || {}, wer = d.wer_name || '', ziel = d.ziel_name || '';
	const was = d.was || n.text, selbst = !!d.wer && d.wer === Z.ich?.t;
	return ({
		gruppe_erstellt: selbst ? T('Du hast die Gruppe „{0}“ erstellt', d.titel || '') : T('{0} hat die Gruppe „{1}“ erstellt', wer, d.titel || ''), kanal_erstellt: T('Kanal „{0}“ erstellt', d.titel || ''),
		hinzu: selbst ? T('Du hast {0} hinzugefügt', ziel) : T('{0} hat {1} hinzugefügt', wer, ziel), entfernt: selbst ? T('Du hast {0} entfernt', ziel) : T('{0} hat {1} entfernt', wer, ziel), verlassen: selbst ? T('Du hast die Gruppe verlassen') : T('{0} hat die Gruppe verlassen', wer),
		beigetreten: T('{0} ist beigetreten', wer), titel: selbst ? T('Du hast den Namen in „{0}“ geändert', d.titel || '') : T('{0} hat den Namen in „{1}“ geändert', wer, d.titel || ''), angeheftet: selbst ? T('Du hast eine Nachricht angeheftet') : T('{0} hat eine Nachricht angeheftet', wer),
		bot_keine_antwort: T('Der Bot hat nicht geantwortet. Ist er verbunden?'),
		bot_programm_weg: T('🔴 {0}: {1} ist offline (letztes Lebenszeichen {2})', d.bot_name || 'Bot', d.programm || T('Programm'), zeitKurz(d.seit)),
		bot_programm_da: T('🟢 {0}: {1} ist wieder online', d.bot_name || 'Bot', d.programm || T('Programm')), bot_offline: T('⚠️ {0} ist gerade nicht erreichbar (ioBroker/Node-RED offline). Deine Eingabe wird ausgeführt, sobald er wieder da ist.', d.bot_name || 'Bot'), geleert: T('Verlauf geleert'),
	}[was] || n.text || '');
}
function nachrichtHtml(n, album, c, voran, folgt) {
	const ich = n.eigen;
	const zeigeName = !ich && !voran && (c.art === 'gruppe' || (c.art === 'kanal' && n.person));
	const p = n.person || {};
	let innen = '';
	if (zeigeName) innen += `<div class="absender" style="color:${esc(p.farbe || farbeAus(p.name || ''))}" data-a="person" data-von="${esc(n.von)}">${esc(p.name || '')}${p.bot ? ' 🤖' : ''}</div>`;
	if (n.weiter) innen += `<div class="weiter"><b>${esc(T('Weitergeleitet von {0}', n.weiter.name || ''))}</b></div>`;
	if (n.antwort) innen += `<div class="zitat" data-a="springen" data-id="${n.antwort.id}"><b>${esc(n.antwort.name || '')}</b><span>${esc(n.antwort.geloescht ? T('Nachricht gelöscht') : artText(n.antwort.art, n.antwort.text))}</span></div>`;
	if (n.geloescht) innen += `<div class="text"><i>${esc(T('Nachricht gelöscht'))}</i></div>`;
	else {
		const medien = album.flatMap(x => x.anhaenge.map(a => ({ a, art: x.art }))).filter(x => ['foto', 'video', 'animation', 'sticker'].includes(x.art));
		if (medien.length) innen += `<div class="medien ${medien.length > 1 ? 'zwei' : ''}">${medien.map(({ a, art }) => art === 'video' || art === 'animation' ? `<video src="${esc(a.url)}" ${art === 'animation' ? 'autoplay loop muted playsinline' : 'controls preload="metadata"'}></video>` : `<img src="${esc(a.url)}" alt="${esc(a.name)}" loading="lazy" data-a="bild" ${a.breite ? `width="${a.breite}" height="${a.hoehe}"` : ''}>`).join('')}</div>`;
		for (const x of album) for (const a of x.anhaenge) {
			if (x.art === 'audio') innen += `<audio src="${esc(a.url)}" controls preload="none"></audio><div class="hinweis">${esc(a.name)}</div>`;
			else if (x.art === 'sprache') innen += spracheHtml(a, x.daten || {});
			else if (x.art === 'datei') innen += `<a class="datei" href="${esc(a.url)}?dl=1" download="${esc(a.name)}"><span class="rund">${ic('herunterladen')}</span><span><b>${esc(a.name)}</b><small>${esc(groesse(a.groesse || 0))}</small></span></a>`;
		}
		if (n.art === 'ort' && n.daten) { const d = n.daten; innen += `<a class="ort" target="_blank" rel="noopener" href="https://www.openstreetmap.org/?mlat=${+d.lat}&mlon=${+d.lon}#map=16/${+d.lat}/${+d.lon}"><div class="karte">${ic('ort')}</div><div style="padding:6px 2px">${esc(d.titel || T('Standort'))}${d.adresse ? `<br><small class="hinweis">${esc(d.adresse)}</small>` : ''}</div></a>`; }
		if (n.art === 'kontakt' && n.daten) { const d = n.daten; innen += `<div class="kontakt">${bildHtml({ name: (d.vorname || '') + ' ' + (d.nachname || '') })}<div><b>${esc((d.vorname || '') + ' ' + (d.nachname || ''))}</b><br>${d.telefon ? `<a href="tel:${esc(d.telefon)}">${esc(d.telefon)}</a>` : ''}${d.email ? `<br><a href="mailto:${esc(d.email)}">${esc(d.email)}</a>` : ''}</div></div>`; }
		if (n.art === 'umfrage' && n.daten) innen += umfrageHtml(n);
		const textQuelle = album.find(x => x.text) || n;
		if (textQuelle.text) innen += `<div class="text ${nurEmoji(textQuelle.text) && !n.anhaenge.length ? 'gross-emoji' : ''}">${textHtml(textQuelle)}</div>`;
	}
	const haken = ich && c.art !== 'gespeichert' ? (n.geplant > Date.now() / 1000 ? ic('uhr') : (n.gelesen || n.id <= (Z.verlauf.chat.anderegelesen || 0)) ? `<span class="gelesen">${ic('haken2')}</span>` : ic('haken')) : '';
	innen += `<span class="fuss">${n.leise ? ic('leise', 'klein') : ''}${n.angeheftet ? ic('anheften', 'klein') : ''}${n.bearbeitet ? esc(T('bearbeitet')) + ' ' : ''}${n.geplant > Date.now() / 1000 ? esc(T('geplant')) + ' ' : ''}${esc(uhrzeit(n.geplant || n.datum))}${haken}</span>`;
	if (n.reaktionen?.length) innen += `<div class="reaktionen">${n.reaktionen.map(r => `<button type="button" class="${r.ich ? 'ich' : ''}" data-a="reaktion" data-id="${n.id}" data-e="${esc(r.emoji)}" title="${esc(r.wer.join(', '))}">${esc(r.emoji)}<small>${r.anzahl}</small></button>`).join('')}</div>`;
	const zeigeBild = !ich && (c.art === 'gruppe') && !folgt;
	const zeile = `<div class="zeile ${ich ? 'ich' : ''} ${voran ? 'folge' : ''} ${Z.auswahl.has(n.id) ? 'gewaehlt' : ''}" data-id="${n.id}">${c.art === 'gruppe' && !ich ? (zeigeBild ? bildHtml(p, 'mini') : '<span class="platz"></span>') : ''}<div class="blase">${innen}</div></div>`;
	const mk = n.markup?.inline_keyboard;
	return zeile + (mk && !n.geloescht ? `<div class="inline-tasten ${ich ? 'ich' : ''}" ${c.art === 'gruppe' && !ich ? 'style="margin-left:40px"' : ''}>${mk.map((reihe, ri) => `<div class="reihe">${reihe.map((b, bi) => `<button type="button" data-a="inline" data-id="${n.id}" data-r="${ri}" data-b="${bi}">${esc(b.text)}${b.url ? ' ↗' : ''}</button>`).join('')}</div>`).join('')}</div>` : '');
}
function spracheHtml(a, d) {
	const w = (d.welle && d.welle.length ? d.welle : Array.from({ length: 40 }, (_, i) => 30 + ((i * 37) % 60)));
	const dauer = d.dauer ? `${Math.floor(d.dauer / 60)}:${String(d.dauer % 60).padStart(2, '0')}` : '';
	return `<div class="sprache" data-url="${esc(a.url)}"><button type="button" class="rund" data-a="abspielen">${ic('play')}</button><span class="welle">${w.slice(0, 48).map(h => `<i style="height:${Math.max(12, Math.min(100, h))}%"></i>`).join('')}</span><small class="hinweis">${dauer}</small></div>`;
}
function umfrageHtml(n) {
	const d = n.daten, u = n.umfrage || { stimmen: {}, meine: [], gesamt: 0 };
	const abgestimmt = u.meine.length > 0 || d.geschlossen;
	const summe = Object.values(u.stimmen).reduce((a, b) => a + b, 0) || 1;
	return `<div class="umfrage"><div class="frage">${esc(d.frage)}</div><div class="art">${esc(d.geschlossen ? T('Umfrage beendet') : d.anonym ? T('Anonyme Umfrage') : T('Öffentliche Umfrage'))}${d.mehrere ? ' · ' + esc(T('Mehrfachauswahl')) : ''}</div>
		${d.optionen.map((o, i) => { const z = u.stimmen[i] || 0, pr = Math.round(z * 100 / summe); return `<button type="button" data-a="abstimmen" data-id="${n.id}" data-o="${i}" ${d.geschlossen ? 'disabled' : ''}><span class="opt ${u.meine.includes(i) ? 'meine' : ''}">${abgestimmt ? `<span class="proz">${pr}%</span>` : '<span class="kreis"></span>'}<span>${esc(o)}</span></span>${abgestimmt ? `<div class="balken" style="width:${pr}%"></div>` : ''}</button>`; }).join('')}
		<div class="hinweis">${esc(T(u.gesamt === 1 ? '{0} Stimme' : '{0} Stimmen', u.gesamt))}</div></div>`;
}
function springen(id) {
	const z = $(`.zeile[data-id="${id}"]`);
	if (!z) { chatOeffnen(Z.offen, id); return; }
	z.scrollIntoView({ block: 'center', behavior: 'smooth' });
	z.classList.add('markiert'); window.setTimeout(() => z.classList.remove('markiert'), 1800);
}

/* ------------------------------------------------------------------ Tastatur (Bot-Menü / Antworttastatur) */
function tastaturZeichnen() {
	const p = $('.tastatur-platz'); if (!p || !Z.verlauf) return;
	const k = Z.verlauf.chat.tastatur;
	if (!k || !k.rows?.length || Z.tastaturZu) { p.innerHTML = ''; tastaturKnopf(); return; }
	p.innerHTML = `<div class="tastatur">${k.menue ? `<div class="kopfzeile">${ic('liste', 'klein')}<span class="pfad">${esc(k.titel || k.seite || '')}</span>${iknopf('x', T('Menü schließen'), 'data-a="menuezu"')}</div>` : ''}
		${k.rows.map((r, ri) => `<div class="reihe">${r.map((b, bi) => `<button type="button" class="taste ${b.nav ? 'nav' : ''}" data-a="taste" data-r="${ri}" data-b="${bi}">${b.icon ? esc(b.icon) + ' ' : ''}${esc(b.text)}</button>`).join('')}</div>`).join('')}</div>`;
	tastaturKnopf();
}
function tastaturKnopf() {
	const k = Z.verlauf?.chat.tastatur, b = $('[data-a="tastaturauf"]');
	if (b) b.classList.toggle('an', !!(k && k.rows?.length && !Z.tastaturZu));
}

/* ------------------------------------------------------------------ Eingabe */
function eingabeZeichnen() {
	const e = $('.eingabe'); if (!e || !Z.verlauf) return;
	const c = Z.verlauf.chat;
	if (!c.schreiben) { e.innerHTML = `<div class="gesperrt">${esc(c.art === 'kanal' ? T('Nur Admins können in diesem Kanal schreiben.') : T('Du kannst hier nicht schreiben.'))}</div>`; return; }
	if (Z.gesperrt) { e.innerHTML = `<div class="gesperrt">${esc(T('Die Testzeit ist abgelaufen. Lesen geht weiter, Schreiben nach dem Kauf.'))}</div>`; return; }
	const leiste = Z.bearbeiten ? `<div class="leiste">${ic('bearbeiten')}<span class="strich"></span><div class="text"><b>${esc(T('Bearbeiten'))}</b><span>${esc(Z.bearbeiten.text)}</span></div>${iknopf('x', T('Abbrechen'), 'data-a="leiste-zu"')}</div>`
		: Z.antwort ? `<div class="leiste">${ic('antworten')}<span class="strich"></span><div class="text"><b>${esc(T('Antwort an {0}', Z.antwort.name))}</b><span>${esc(Z.antwort.text)}</span></div>${iknopf('x', T('Abbrechen'), 'data-a="leiste-zu"')}</div>` : '';
	const anh = Z.anhaenge.length ? `<div class="leiste"><div class="vorschauliste">${Z.anhaenge.map((a, i) => `<div class="vd">${a.vorschau ? `<img src="${esc(a.vorschau)}" alt="">` : esc(a.name)}${a.fertig ? '' : `<span style="position:absolute;bottom:2px;left:2px;right:2px;background:var(--flaeche);border-radius:4px">${a.proz || 0}%</span>`}</div>`).join('')}</div><span style="flex:1"></span>${iknopf('x', T('Entfernen'), 'data-a="anh-weg"')}</div>` : '';
	const alt = $('textarea', e)?.value;
	const hatteFokus = document.activeElement?.id === 'text';
	e.innerHTML = `<div class="befehle" hidden></div>${leiste}${anh}<div class="reihe">${iknopf('anhang', T('Anhängen'), 'data-a="anhang"')}
		<div class="eingabefeld">${c.art === 'bot' ? iknopf('menue', T('Menü ein/aus'), 'data-a="tastaturauf"', 'imfeld') : ''}<textarea rows="1" id="text" placeholder="${esc(c.art === 'kanal' ? T('Beitrag schreiben') : T('Nachricht'))}" maxlength="16000"></textarea>${iknopf('smiley', T('Emoji'), 'data-a="emoji"', 'imfeld')}</div>
		<button type="button" class="senden" data-a="senden" title="${esc(T('Senden'))}">${ic('mikro')}</button></div>`;
	const t = $('#text', e);
	t.value = alt ?? (Z.bearbeiten ? Z.bearbeiten.text : (Z.chats.find(x => x.id === Z.offen)?.entwurf || ''));
	groesseAnpassen(t); sendenSymbol(); tastaturKnopf();
	if (hatteFokus) t.focus();
	t.addEventListener('input', () => { groesseAnpassen(t); sendenSymbol(); tippenSenden(); befehleZeigen(); });
	t.addEventListener('keydown', e2 => {
		const b = $('.befehle:not([hidden])');
		if (b && (e2.key === 'ArrowDown' || e2.key === 'ArrowUp')) { e2.preventDefault(); const l = $$('button', b), a = l.findIndex(x => x.classList.contains('an')); l.forEach(x => x.classList.remove('an')); l[(a + (e2.key === 'ArrowDown' ? 1 : -1) + l.length) % l.length]?.classList.add('an'); return; }
		if (b && (e2.key === 'Tab' || e2.key === 'Enter') && $('button.an', b)) { e2.preventDefault(); t.value = $('button.an', b).dataset.b + ' '; b.hidden = true; return; }
		const enterSendet = Z.einst.enter !== false && !GROB;
		if (e2.key === 'Enter' && !e2.isComposing && (enterSendet ? !e2.shiftKey : (e2.ctrlKey || e2.metaKey))) { e2.preventDefault(); senden(); }
		if (e2.key === 'ArrowUp' && !t.value && !Z.bearbeiten) { const n = [...(Z.verlauf?.nachrichten || [])].reverse().find(x => x.eigen && !x.geloescht && (x.art === 'text')); if (n) { e2.preventDefault(); bearbeitenStarten(n); } }
		if (e2.key === 'Escape' && (Z.antwort || Z.bearbeiten)) { Z.antwort = null; Z.bearbeiten = null; eingabeZeichnen(); }
	});
	t.addEventListener('paste', e2 => { const f = [...(e2.clipboardData?.files || [])]; if (f.length) { e2.preventDefault(); dateienNehmen(f); } });
}
function groesseAnpassen(t) { t.style.height = 'auto'; t.style.height = Math.min(180, t.scrollHeight + 2) + 'px'; }
function sendenSymbol() {
	const t = $('#text'), b = $('.eingabe .senden'); if (!t || !b) return;
	const leer = !t.value.trim() && !Z.anhaenge.length && !Z.bearbeiten;
	b.innerHTML = Z.aufnahme ? ic('senden') : leer ? ic('mikro') : (Z.bearbeiten ? ic('haken') : ic('senden'));
	b.title = Z.aufnahme ? T('Aufnahme senden') : leer ? T('Sprachnachricht aufnehmen') : T('Senden');
	b.classList.toggle('aufnahme', !!Z.aufnahme);
}
let tippZuletzt = 0;
function tippenSenden() { if (Date.now() - tippZuletzt < 4000 || !Z.offen) return; tippZuletzt = Date.now(); api('tippen', { chat: Z.offen }).catch(() => { }); }
function befehleZeigen() {
	const b = $('.befehle'), t = $('#text'); if (!b || !t || !Z.verlauf) return;
	const bef = Z.verlauf.chat.befehle || [];
	const m = t.value.match(/^\/(\w*)$/);
	if (!m || !bef.length) { b.hidden = true; return; }
	const l = bef.filter(x => x.command.startsWith(m[1].toLowerCase()));
	b.hidden = !l.length;
	b.innerHTML = l.map((x, i) => `<button type="button" data-a="befehl" data-b="/${esc(x.command)}" class="${i ? '' : 'an'}"><b>/${esc(x.command)}</b><span>${esc(x.description || '')}</span></button>`).join('');
}
function entwurfSpeichern() {
	const t = $('#text'); if (!t || !Z.offen || Z.bearbeiten) return;
	const c = Z.chats.find(x => x.id === Z.offen); const w = t.value;
	if (c && (c.entwurf || '') !== w) { c.entwurf = w; api('entwurf', { chat: Z.offen, text: w }).catch(() => { }); }
}
async function senden(textErsatz) {
	if (Z.aufnahme) return aufnahmeEnde(true);
	const t = $('#text');
	const text = textErsatz ?? (t ? t.value : '');
	if (Z.bearbeiten) {
		const n = Z.bearbeiten; Z.bearbeiten = null;
		if (text.trim() !== n.text) await tun(() => api('bearbeiten', { id: n.id, text }));
		if (t) t.value = ''; eingabeZeichnen(); return verlaufAktualisieren();
	}
	if (Z.anhaenge.some(a => !a.fertig)) return meldung(T('Bitte warten, bis alle Dateien hochgeladen sind.'));
	if (!text.trim() && !Z.anhaenge.length) { if (textErsatz === undefined) return aufnahmeStart(); return; }
	const p = { chat: Z.offen, text, antwort: Z.antwort?.id || 0, anhaenge: Z.anhaenge.map(a => a.id) };
	if (Z.planen) { p.geplant = Z.planen; Z.planen = 0; }
	if (Z.leise) { p.leise = true; Z.leise = false; }
	if (Z.alsDatei) { p.als_datei = true; Z.alsDatei = false; }
	Z.antwort = null; Z.anhaenge = [];
	if (t && textErsatz === undefined) { t.value = ''; groesseAnpassen(t); }
	const c = Z.chats.find(x => x.id === Z.offen); if (c) c.entwurf = '';
	eingabeZeichnen();
	const fokusZurueck = textErsatz === undefined || !matchMedia('(pointer: coarse)').matches;
	if (fokusZurueck) $('#text')?.focus();
	const r = await tun(() => api('senden', p));
	if (r === undefined && t && textErsatz === undefined) { t.value = text; sendenSymbol(); }
	await verlaufAktualisieren();
	const vl = $('.verlauf'); if (vl) vl.scrollTop = vl.scrollHeight;
	// Cursor bleibt im Eingabefeld, damit man gleich weiterschreiben kann
	if (fokusZurueck) $('#text')?.focus();
}

/* ------------------------------------------------------------------ Dateien */
function dateienNehmen(dateien) {
	if (!Z.offen) return;
	for (const f of dateien.slice(0, 10 - Z.anhaenge.length)) {
		if (f.size > Z.grenze) { meldung(T('„{0}“ ist zu groß (höchstens {1}).', f.name, groesse(Z.grenze)), 'fehler'); continue; }
		const a = { name: f.name, fertig: false, proz: 0, vorschau: /^image\//.test(f.type) ? URL.createObjectURL(f) : '' };
		Z.anhaenge.push(a);
		hochladen(f, x => { a.proz = x; const e = $('.vorschauliste'); if (e) eingabeZeichnen(); }).then(d => { Object.assign(a, d, { fertig: true }); eingabeZeichnen(); }).catch(f2 => { Z.anhaenge.splice(Z.anhaenge.indexOf(a), 1); meldung(f2.message, 'fehler'); eingabeZeichnen(); });
	}
	eingabeZeichnen();
}
function hochladen(datei, fortschritt) {
	return new Promise((ok, fehler) => {
		const x = new XMLHttpRequest(); const fd = new FormData(); fd.append('datei', datei, datei.name);
		x.open('POST', START.hoch); x.setRequestHeader('X-GLX-CSRF', START.csrf);
		let letzt = 0;
		x.upload.onprogress = e => { if (e.lengthComputable && Date.now() - letzt > 250) { letzt = Date.now(); fortschritt?.(Math.round(e.loaded * 100 / e.total)); } };
		x.onload = () => { let j = null; try { j = JSON.parse(x.responseText); } catch { } if (j?.ok) ok(j.d); else fehler(new Error(j?.fehler || T('Hochladen fehlgeschlagen.'))); };
		x.onerror = () => fehler(new Error(T('Hochladen fehlgeschlagen.')));
		x.send(fd);
	});
}
function dateiWaehlen(accept = '') {
	const i = document.createElement('input'); i.type = 'file'; i.multiple = true; if (accept) i.accept = accept; i.className = 'versteckt'; i.style.cssText = 'position:fixed;left:-9999px';
	i.addEventListener('change', () => { dateienNehmen([...i.files]); i.remove(); });
	document.body.appendChild(i); i.click();
}
function anhangMenue(x, y) {
	menue([
		{ text: T('Foto oder Video'), sym: 'bild', tun: () => dateiWaehlen('image/*,video/*') },
		{ text: T('Datei'), sym: 'datei', tun: () => dateiWaehlen() },
		{ text: T('Datei ohne Komprimierung'), sym: 'datei', tun: () => { Z.alsDatei = true; dateiWaehlen(); } },
		'-',
		{ text: T('Umfrage'), sym: 'umfrage', tun: umfrageFenster },
		{ text: T('Standort'), sym: 'ort', tun: standortSenden },
		{ text: T('Kontakt'), sym: 'kontakt', tun: kontaktFenster },
		'-',
		{ text: T('Nachricht planen'), sym: 'uhr', tun: planenFenster },
		{ text: T('Ohne Ton senden'), sym: 'leise', tun: () => { Z.leise = true; meldung(T('Die nächste Nachricht kommt ohne Ton an.')); } },
	], x, y);
}

/* ------------------------------------------------------------------ Sprachnachricht */
async function aufnahmeStart() {
	if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return meldung(T('Dein Browser kann keine Sprachnachrichten aufnehmen.'), 'fehler');
	let strom;
	try { strom = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { return meldung(T('Kein Zugriff auf das Mikrofon. Bitte im Browser erlauben.'), 'fehler'); }
	const typ = ['audio/ogg;codecs=opus', 'audio/webm;codecs=opus', 'audio/mp4'].find(t => MediaRecorder.isTypeSupported(t)) || '';
	const rec = new MediaRecorder(strom, typ ? { mimeType: typ } : {});
	const teile = [], welle = [];
	const ctx = new (window.AudioContext || window.webkitAudioContext)(); const an = ctx.createAnalyser(); an.fftSize = 256; ctx.createMediaStreamSource(strom).connect(an);
	const puffer = new Uint8Array(an.frequencyBinCount);
	Z.aufnahme = { rec, strom, ctx, start: Date.now(), welle, uhr: window.setInterval(() => { an.getByteTimeDomainData(puffer); let m = 0; for (const v of puffer) m = Math.max(m, Math.abs(v - 128)); welle.push(Math.min(100, Math.round(m * 1.6))); const s = Math.floor((Date.now() - Z.aufnahme.start) / 1000); const z = $('.aufnahme-zeile b'); if (z) z.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }, 250) };
	rec.ondataavailable = e => { if (e.data.size) teile.push(e.data); };
	rec.onstop = async () => {
		strom.getTracks().forEach(t => t.stop()); ctx.close().catch(() => { });
		const a = Z.aufnahme; Z.aufnahme = null; window.clearInterval(a.uhr); eingabeZeichnen();
		if (!a.senden) return;
		const dauer = Math.round((Date.now() - a.start) / 1000); if (dauer < 1) return;
		const endung = (rec.mimeType || '').includes('ogg') ? 'ogg' : (rec.mimeType || '').includes('mp4') ? 'm4a' : 'webm';
		const datei = new File(teile, `sprachnachricht.${endung}`, { type: (rec.mimeType || 'audio/webm').split(';')[0] });
		api('tippen', { chat: Z.offen, aktion: 'stop' }).catch(() => { });
		const d = await hochladen(datei).catch(f => { meldung(f.message, 'fehler'); return null; }); if (!d) return;
		const st = Math.max(1, Math.floor(a.welle.length / 48)); const w = []; for (let i = 0; i < a.welle.length; i += st) w.push(a.welle[i]);
		await tun(() => api('senden', { chat: Z.offen, art: 'sprache', anhaenge: [d.id], daten: { dauer, welle: w.slice(0, 64) }, antwort: Z.antwort?.id || 0 }));
		Z.antwort = null; eingabeZeichnen(); verlaufAktualisieren();
	};
	rec.start(500);
	api('tippen', { chat: Z.offen, aktion: 'record_voice' }).catch(() => { });
	const r = $('.eingabe .reihe'); const t = $('#text');
	if (t) { t.hidden = true; t.insertAdjacentHTML('afterend', `<div class="aufnahme-zeile">${ic('mikro')}<b>0:00</b><span class="hinweis" style="margin:0">${esc(T('Aufnahme läuft'))}</span><span style="flex:1"></span>${knopf(T('Verwerfen'), 'loeschen', 'data-a="aufnahme-weg"', 'gefahr')}</div>`); }
	sendenSymbol(); void r;
}
function aufnahmeEnde(senden) { if (!Z.aufnahme) return; Z.aufnahme.senden = senden; Z.aufnahme.rec.stop(); }
let spieler = null;
function abspielen(knopfEl) {
	const s = knopfEl.closest('.sprache'); const url = s.dataset.url;
	if (spieler && spieler.dataset.url === url) { if (spieler.paused) spieler.play(); else spieler.pause(); return; }
	spieler?.pause(); $$('.sprache .rund').forEach(b => b.innerHTML = ic('play'));
	spieler = new Audio(url); spieler.dataset.url = url;
	const striche = $$('.welle i', s);
	spieler.ontimeupdate = () => { const q = spieler.currentTime / (spieler.duration || 1); striche.forEach((x, i) => x.classList.toggle('gespielt', i / striche.length <= q)); };
	spieler.onplay = () => { knopfEl.innerHTML = ic('pause'); }; spieler.onpause = spieler.onended = () => { knopfEl.innerHTML = ic('play'); };
	spieler.play().catch(() => meldung(T('Abspielen nicht möglich.'), 'fehler'));
}

/* ------------------------------------------------------------------ Emojis */
function emojiAuswahl(anker, waehlen) {
	$$('.emojis').forEach(e => e.remove());
	const zuletzt = (Z.einst.emoji_zuletzt || []).slice(0, 32);
	const reiter = [['🕘', 'zuletzt', zuletzt.join(' ')], ...EMOJI];
	const e = document.createElement('div'); e.className = 'emojis';
	let akt = zuletzt.length ? 0 : 1;
	const fuellen = () => {
		e.innerHTML = `<div class="ereiter">${reiter.map((r, i) => `<button type="button" data-r="${i}" class="${i === akt ? 'an' : ''}" title="${esc(r[1])}">${r[0]}</button>`).join('')}</div>
			<div class="eraster">${(reiter[akt][2] || '').split(' ').filter(Boolean).map(x => `<button type="button" data-e="${esc(x)}">${x}</button>`).join('') || `<p class="hinweis" style="grid-column:1/-1">${esc(T('Noch keine zuletzt benutzten Emojis.'))}</p>`}</div>`;
	};
	fuellen();
	document.body.appendChild(e);
	const r = anker.getBoundingClientRect();
	e.style.left = Math.max(8, Math.min(r.right - 352, innerWidth - 360)) + 'px';
	e.style.top = Math.max(8, r.top - 390) + 'px';
	e.addEventListener('mousedown', x => x.preventDefault());
	e.addEventListener('click', x => {
		const rb = x.target.closest('[data-r]'); if (rb) { akt = +rb.dataset.r; fuellen(); return; }
		const b = x.target.closest('[data-e]'); if (!b) return;
		const em = b.dataset.e; waehlen(em);
		const l = [em, ...(Z.einst.emoji_zuletzt || []).filter(y => y !== em)].slice(0, 32); Z.einst.emoji_zuletzt = l;
		window.clearTimeout(emojiMerken); emojiMerken = window.setTimeout(() => api('einstellungen', { setzen: { emoji_zuletzt: l } }).catch(() => { }), 1500);
	});
	const weg = x => { if (!e.contains(x.target) && x.target !== anker && !anker.contains(x.target)) { e.remove(); document.removeEventListener('mousedown', weg, true); } };
	window.setTimeout(() => document.addEventListener('mousedown', weg, true), 0);
}
let emojiMerken = null;
function einfuegen(t, text) {
	const a = t.selectionStart ?? t.value.length, b = t.selectionEnd ?? a;
	t.value = t.value.slice(0, a) + text + t.value.slice(b); t.selectionStart = t.selectionEnd = a + text.length;
	t.dispatchEvent(new Event('input')); if (!GROB) t.focus();
}

/* ------------------------------------------------------------------ Nachrichten-Menü */
const SCHNELL = ['👍', '❤️', '😂', '😮', '😢', '🙏', '🔥', '👏'];
function nachrichtFinden(id) { return Z.verlauf?.nachrichten.find(n => n.id === id); }
/* Dateien nacheinander laden: Browser und WebView lassen mehrere Downloads auf einmal oft nur einmal zu */
function ladeDateien(liste) {
	liste.forEach((a, i) => window.setTimeout(() => { const l = document.createElement('a'); l.href = a.url + '?dl=1'; l.download = a.name || ''; document.body.appendChild(l); l.click(); l.remove(); }, i * 700));
	if (liste.length > 1) hostSenden({ glx: 'chat', m: 'dateien', liste: liste.map(a => ({ url: new URL(a.url + '?dl=1', location.href).href, name: a.name || '' })) });
}
function nachrichtMenue(id, x, y, ziel) {
	const n = nachrichtFinden(id); if (!n || n.geloescht && !n.eigen) return;
	const c = Z.verlauf.chat;
	const admin = ['besitzer', 'admin'].includes(c.rolle);
	const p = [];
	if (c.schreiben && !n.geloescht) p.push({ text: T('Antworten'), sym: 'antworten', tun: () => antwortStarten(n) });
	if (n.text) p.push({ text: T('Text kopieren'), sym: 'kopieren', tun: () => kopieren(n.text) });
	if (n.eigen && !n.geloescht && ['text', 'foto', 'video', 'datei', 'audio'].includes(n.art) && c.art !== 'kanal' || n.eigen && c.art === 'kanal' && !n.geloescht) p.push({ text: T('Bearbeiten'), sym: 'bearbeiten', tun: () => bearbeitenStarten(n) });
	if (!n.geloescht) p.push({ text: T('Weiterleiten'), sym: 'weiterleiten', tun: () => weiterleitenFenster([n.id]) });
	if (!n.geloescht && (c.art === 'privat' || c.art === 'gespeichert' || c.art === 'bot' || admin)) p.push({ text: n.angeheftet ? T('Lösen') : T('Anheften'), sym: 'anheften', tun: () => tun(async () => { await api('anheften', { id: n.id, aus: n.angeheftet }); verlaufAktualisieren(); }) });
	// Album: mehrere Bilder einer Gruppe stehen in einer Blase, gehören aber zu eigenen Nachrichten
	const albumAnh = (n.gruppe ? Z.verlauf.nachrichten.filter(m => m.gruppe === n.gruppe && !m.geloescht) : [n]).flatMap(m => (m.anhaenge || []).map(a => ({ ...a, art: m.art })));
	if (albumAnh.length) {
		const quelle = ziel ? (ziel.getAttribute('src') || ziel.getAttribute('href') || '').replace(/\?dl=1$/, '') : '';
		const eins = quelle ? albumAnh.find(a => a.url === quelle || new URL(a.url, location.href).href === new URL(quelle, location.href).href) : null;
		if (eins) p.push({ text: T(eins.art === 'foto' ? 'Dieses Bild speichern' : 'Diese Datei speichern'), sym: 'herunterladen', tun: () => ladeDateien([eins]) });
		if (!eins || albumAnh.length > 1) p.push({ text: albumAnh.length > 1 ? T('Alle herunterladen') + ` (${albumAnh.length})` : T('Herunterladen'), sym: 'herunterladen', tun: () => ladeDateien(albumAnh) });
	}
	if (n.art === 'umfrage' && n.eigen && !n.daten?.geschlossen) p.push({ text: T('Umfrage beenden'), sym: 'umfrage', tun: () => tun(async () => { await api('umfrageSchliessen', { id: n.id }); verlaufAktualisieren(); }) });
	p.push({ text: T('Auswählen'), sym: 'auswahl', tun: () => { Z.auswahl.add(n.id); auswahlLeiste(); verlaufZeichnen(false); } });
	if (!n.eigen && n.id > (c.gelesen || 0) - 1) p.push({ text: T('Ab hier ungelesen'), sym: 'ungelesen', tun: () => tun(async () => { await api('ungelesen', { chat: c.id, id: n.id }); }) });
	if (!n.eigen && !n.geloescht && /^u\d+$/.test(n.von || '')) p.push({ text: T('Melden'), sym: 'info', tun: () => meldenFenster({ nachricht: n.id }, nachrichtName(n)) });
	p.push('-');
	p.push({ text: T('Löschen'), sym: 'loeschen', gefahr: true, tun: () => loeschenFenster([n.id]) });
	const sch = !n.geloescht ? Object.assign([...SCHNELL], { tun: e => reagieren(n.id, e) }) : null;
	menue(p, x, y, sch);
}
async function reagieren(id, emoji) { await tun(() => api('reagieren', { id, emoji })); verlaufAktualisieren(); }
function kopieren(text) { navigator.clipboard?.writeText(text).then(() => meldung(T('Kopiert.')), () => meldung(T('Kopieren nicht möglich.'), 'fehler')); }
function antwortStarten(n) { Z.bearbeiten = null; Z.antwort = { id: n.id, name: n.person?.name || '', text: artText(n.art, n.text) }; eingabeZeichnen(); $('#text')?.focus(); }
function bearbeitenStarten(n) { Z.antwort = null; Z.bearbeiten = { id: n.id, text: n.text || '' }; const t = $('#text'); if (t) t.value = n.text || ''; eingabeZeichnen(); const t2 = $('#text'); t2?.focus(); if (t2) t2.selectionStart = t2.value.length; }
async function loeschenFenster(ids) {
	const l = ids.map(nachrichtFinden).filter(Boolean); if (!l.length) return;
	const c = Z.verlauf.chat, admin = ['besitzer', 'admin'].includes(c.rolle) && ['gruppe', 'kanal'].includes(c.art);
	const alleDarf = l.every(n => n.eigen || admin) && c.art !== 'gespeichert';
	const r = await fenster(ids.length > 1 ? T('{0} Nachrichten löschen', ids.length) : T('Nachricht löschen'), `<p>${esc(T('Möchtest du das wirklich löschen?'))}</p>${alleDarf ? haken(true, c.art === 'privat' || c.art === 'bot' ? T('Auch für {0} löschen', chatTitel(c)) : T('Für alle löschen'), 'id="alle"') : ''}`,
		[{ text: T('Abbrechen'), art: 'leise', wert: null }, { text: T('Löschen'), art: 'gefahr' }], { lesen: d => ({ alle: $('#alle', d)?.getAttribute('aria-checked') === 'true' }) });
	if (!r) return;
	await tun(() => api('loeschen', { ids, fuer_alle: !!r.alle }));
	Z.auswahl.clear(); auswahlLeiste(); verlaufAktualisieren();
}
function auswahlLeiste() {
	const k = $('.ckopf'); if (!k) return;
	$('.auswahlleiste')?.remove();
	if (!Z.auswahl.size) return;
	k.insertAdjacentHTML('afterend', `<div class="pinleiste auswahlleiste"><b style="flex:1">${esc(T('{0} ausgewählt', Z.auswahl.size))}</b>${knopf(T('Weiterleiten'), 'weiterleiten', 'data-a="ausw-weiter"', 'leise')}${knopf(T('Kopieren'), 'kopieren', 'data-a="ausw-kopieren"', 'leise')}${knopf(T('Löschen'), 'loeschen', 'data-a="ausw-loeschen"', 'gefahr')}${iknopf('x', T('Abbrechen'), 'data-a="ausw-zu"')}</div>`);
}
async function weiterleitenFenster(ids) {
	const ziele = Z.chats.filter(c => !c.archiv);
	const r = await fenster(T('Weiterleiten an …'), `<input type="search" id="wsuche" placeholder="${esc(T('Suchen'))}" autofocus><div id="wliste" style="margin-top:8px">${ziele.map(c => `<div class="person" data-ziel="${c.id}">${bildHtml(chatPerson(c), 'mini')}<div class="wer">${esc(chatTitel(c))}</div></div>`).join('')}</div>`, [], {
		fertig: d => $('#wsuche', d).addEventListener('input', e => { const q = e.target.value.toLowerCase(); $$('[data-ziel]', d).forEach(x => x.hidden = !x.textContent.toLowerCase().includes(q)); }),
		klick: (e, d) => { const z = e.target.closest('[data-ziel]'); if (z) { d.remove(); weiterleiten(ids, +z.dataset.ziel); } },
	});
	void r;
}
async function weiterleiten(ids, ziel) {
	const r = await tun(() => api('weiterleiten', { ids, chat: ziel }));
	if (r === undefined) return;
	Z.auswahl.clear();
	meldung(T('Weitergeleitet.'));
	chatOeffnen(ziel);
}

/* ------------------------------------------------------------------ Chat-Menü */
function chatMenue(id, x, y) {
	const c = Z.chats.find(z => z.id === id) || (Z.verlauf?.chat.id === id ? Z.verlauf.chat : null); if (!c) return;
	const p = [
		{ text: c.oben ? T('Nicht mehr oben halten') : T('Oben anheften'), sym: 'oben', tun: () => schalter(id, 'oben', !c.oben) },
		{ text: c.stumm ? T('Ton an') : T('Stummschalten'), sym: c.stumm ? 'glocke' : 'stumm', tun: () => schalter(id, 'stumm', !c.stumm) },
		{ text: c.archiv ? T('Aus dem Archiv holen') : T('Archivieren'), sym: 'archiv', tun: () => schalter(id, 'archiv', !c.archiv) },
		{ text: (c.ungelesen ? T('Als gelesen markieren') : T('Als ungelesen markieren')), sym: c.ungelesen ? 'gelesen' : 'ungelesen', tun: () => tun(async () => { if (c.ungelesen) await api('gelesen', { chat: id, id: 2147483647 }); else await api('ungelesen', { chat: id }); Z.chats = await api('chats'); listeZeichnen(); }) },
		'-',
		{ text: T('Verlauf exportieren'), sym: 'export', tun: () => exportieren(id) },
		{ text: T('Verlauf leeren'), sym: 'besen', tun: () => verlaufLeeren(id) },
	];
	if (c.art === 'bot' && Z.verlauf?.chat.id === id) p.splice(4, 0, { text: T('Bot-Menü öffnen'), sym: 'liste', tun: () => menueOeffnen() });
	if (c.art === 'privat' && c.partner && /^u\d+$/.test(c.partner.t || '')) p.push('-', ...personPunkte(c.partner.t, c.partner.name));
	p.push({ text: c.art === 'gruppe' || c.art === 'kanal' ? T('Verlassen') : T('Chat löschen'), sym: 'loeschen', gefahr: true, tun: () => chatLoeschen(id) });
	menue(p, x, y);
}
async function schalter(id, was, an) { await tun(() => api('schalter', { chat: id, was, an })); const c = await tun(() => api('chats')); if (c) { Z.chats = c; listeZeichnen(); } }
async function exportieren(id) {
	const r = await tun(() => api('export', { chat: id })); if (!r) return;
	const b = new Blob([JSON.stringify(r, null, 2)], { type: 'application/json' });
	const u = URL.createObjectURL(b), l = document.createElement('a'); l.href = u; l.download = `GLX-Chat-${String(r.name).replace(/[^\w\-]+/g, '_')}.json`; document.body.appendChild(l); l.click(); l.remove(); window.setTimeout(() => URL.revokeObjectURL(u), 4000);
}
async function verlaufLeeren(id) {
	if (!(await frage(T('Verlauf leeren'), T('Alle Nachrichten in diesem Chat werden für dich ausgeblendet.'), T('Leeren'), true))) return;
	await tun(() => api('verlaufLeeren', { chat: id }));
	if (Z.offen === id) chatOeffnen(id);
}
async function chatLoeschen(id) {
	const c = Z.chats.find(z => z.id === id); if (!c) return;
	const gruppe = c.art === 'gruppe' || c.art === 'kanal';
	const besitzer = gruppe && c.rolle === 'besitzer';
	const r = await fenster(gruppe ? T('„{0}“ verlassen', chatTitel(c)) : T('Chat löschen'), `<p>${esc(gruppe ? T('Du verlässt diesen Chat.') : T('Der Chat verschwindet aus deiner Liste.'))}</p>${besitzer ? haken(false, T('Für alle löschen (du bist Besitzer)'), 'id="alle"') : (c.art === 'privat' ? haken(false, T('Auch für {0} löschen', chatTitel(c)), 'id="alle"') : '')}`,
		[{ text: T('Abbrechen'), art: 'leise', wert: null }, { text: gruppe ? T('Verlassen') : T('Löschen'), art: 'gefahr' }], { lesen: d => ({ alle: $('#alle', d)?.getAttribute('aria-checked') === 'true' }) });
	if (!r) return;
	await tun(() => api(gruppe && !r.alle ? 'verlassen' : 'chatLoeschen', { chat: id, fuer_alle: !!r.alle }));
	Z.chats = Z.chats.filter(z => z.id !== id);
	if (Z.offen === id) { Z.offen = 0; Z.verlauf = null; Z.ansicht = 'liste'; Z.info = false; }
	zeichnen();
}
async function menueOeffnen() { await tun(() => api('menueOeffnen', { chat: Z.offen })); Z.tastaturZu = false; verlaufAktualisieren(); }

/* ------------------------------------------------------------------ Neu: Chat, Gruppe, Kanal */
async function neuerChatFenster() {
	Z.benutzer = await api('benutzer').catch(() => Z.benutzer);
	const leute = Z.benutzer.filter(b => b.t !== Z.ich.t);
	const bots = Z.bots;
	await fenster(T('Neuer Chat'), `<input type="search" id="nsuche" placeholder="${esc(T('Name, @Benutzername oder E-Mail'))}" autofocus>
		<div class="knopfreihe">${knopf(T('Neue Gruppe'), 'gruppe', 'data-n="gruppe"', 'leise')}${knopf(T('Neuer Kanal'), 'kanal', 'data-n="kanal"', 'leise')}${knopf(T('Neuer Bot'), 'bot', 'data-n="bot"', 'leise')}${Z.ich.rolle === 'verwalter' ? knopf(T('Einladen'), 'plus', 'data-n="link"', 'leise') : ''}</div>
		<div id="nmail"></div>
		<div class="liste-abschnitt">${esc(T('Personen'))}</div>${leute.map(b => `<div class="person" data-wer="${esc(b.t)}">${bildHtml(b, 'mini')}<div class="wer">${esc(b.name)}<small>@${esc(b.username)}</small></div></div>`).join('') || `<p class="hinweis">${esc(T('Noch keine weiteren Benutzer in dieser Cloud.'))}</p>`}
		${bots.length ? `<div class="liste-abschnitt">${esc(T('Bots'))}</div>${bots.map(b => `<div class="person" data-wer="${esc(b.t)}">${bildHtml({ ...b, bot: true }, 'mini', b.online)}<div class="wer">${esc(b.name)}<small>@${esc(b.username)}</small></div></div>`).join('')}` : ''}`, [], {
		fertig: d => { let uhr = 0; $('#nsuche', d).addEventListener('input', e => {
			const roh = e.target.value.trim(), q = roh.toLowerCase().replace(/^@/, '');
			$$('[data-wer]:not(.mailtreffer)', d).forEach(x => x.hidden = !x.textContent.toLowerCase().includes(q));
			window.clearTimeout(uhr); $('#nmail', d).innerHTML = '';
			if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(roh)) return;
			uhr = window.setTimeout(async () => {
				const r = await tun(() => api('suchen', { q: roh })); if (!r || $('#nsuche', d).value.trim() !== roh) return;
				$('#nmail', d).innerHTML = r.length ? r.map(b => `<div class="liste-abschnitt">${esc(T('Gefunden'))}</div><div class="person mailtreffer" data-wer="${esc(b.t)}">${bildHtml(b, 'mini')}<div class="wer">${esc(b.name)}<small>@${esc(b.username)}</small></div></div>`).join('')
					: `<div class="karte" style="margin:8px 0"><p class="hinweis" style="margin:0 0 8px">${esc(T('Niemand in dieser Cloud hat diese E-Mail-Adresse.'))}</p>${Z.ich.rolle === 'verwalter' ? knopf(T('Per E-Mail einladen'), 'senden', `data-n="mail" data-mail="${esc(roh)}"`) : `<p class="hinweis" style="margin:0">${esc(T('Bitte den Verwalter der Cloud, die Person einzuladen.'))}</p>`}</div>`;
			}, 350);
		}); },
		klick: async (e, d) => {
			const n = e.target.closest('[data-n]'); if (n) { if (n.dataset.n === 'mail') return einladenMail(n.dataset.mail, d); d.remove(); if (n.dataset.n === 'bot') return botNeuFenster(); if (n.dataset.n === 'link') return einladungslinkFenster(); return gruppeFenster(n.dataset.n); }
			const w = e.target.closest('[data-wer]'); if (!w) return;
			d.remove();
			const r = await tun(() => api('neuerChat', { wer: w.dataset.wer })); if (!r) return;
			Z.chats = await api('chats'); chatOeffnen(r.chat);
		},
	});
}
async function einladenMail(mail, d) {
	const r = await tun(() => api('einladen', { email: mail })); if (!r) return;
	$('#nmail', d).innerHTML = `<div class="karte" style="margin:8px 0"><p style="margin:0 0 8px">${esc(r.gesendet ? T('Einladung an {0} verschickt.', mail) : T('Die E-Mail konnte nicht verschickt werden. Gib den Link selbst weiter:'))}</p>${r.gesendet ? '' : `<div class="schluessel">${esc(r.link)}</div><div class="knopfreihe">${knopf(T('Kopieren'), 'kopieren', `data-x="kopier"`, 'leise')}</div>`}</div>`;
	const k = $('[data-x="kopier"]', d); if (k) k.addEventListener('click', ev => { ev.stopPropagation(); kopieren(r.link); });
}
function qrSvg(text) { try { const q = qrcode(0, 'M'); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 5, margin: 3, scalable: true }); } catch { return ''; } }
async function einladungslinkFenster() {
	const r = await tun(() => api('einladen', { mehrfach: true })); if (!r) return;
	const w = await fenster(T('Leute einladen'), `<p class="hinweis">${esc(T('Wer diesen Link öffnet oder den QR-Code scannt, legt sich ein Konto in deiner Cloud an und kann sofort mit dir chatten. Der Link gilt {0} Tage.', r.tage))}</p>
		<div class="qr">${qrSvg(r.link)}</div><div class="schluessel">${esc(r.link)}</div>`,
		[{ text: T('Schließen'), art: 'leise', wert: null }, { text: T('Kopieren'), sym: 'kopieren', wert: 'k' }]);
	if (w === 'k') kopieren(r.link);
}
async function gruppeFenster(art) {
	Z.benutzer = await api('benutzer').catch(() => Z.benutzer);
	const leute = Z.benutzer.filter(b => b.t !== Z.ich.t);
	const gew = new Set();
	const r = await fenster(art === 'kanal' ? T('Neuer Kanal') : T('Neue Gruppe'), `<label class="feld"><span>${esc(T('Name'))}</span><input id="gtitel" maxlength="120" autofocus></label>
		<label class="feld"><span>${esc(T('Beschreibung (freiwillig)'))}</span><input id="gbeschr" maxlength="300"></label>
		<div class="liste-abschnitt">${esc(art === 'kanal' ? T('Abonnenten hinzufügen') : T('Mitglieder hinzufügen'))}</div>
		${leute.map(b => `<div class="person" data-wer="${esc(b.t)}">${bildHtml(b, 'mini')}<div class="wer">${esc(b.name)}<small>@${esc(b.username)}</small></div><span class="marke" hidden>${ic('haken')}</span></div>`).join('')}`,
		[{ text: T('Abbrechen'), art: 'leise', wert: null }, { text: T('Erstellen'), sym: 'plus', pruefen: d => { if (!$('#gtitel', d).value.trim()) { $('#gtitel', d).focus(); meldung(T('Bitte einen Namen eingeben.'), 'fehler'); return false; } return true; } }],
		{ lesen: d => ({ titel: $('#gtitel', d).value, beschreibung: $('#gbeschr', d).value }), klick: e => { const w = e.target.closest('[data-wer]'); if (!w) return; const t = w.dataset.wer; if (gew.has(t)) gew.delete(t); else gew.add(t); w.classList.toggle('gewaehlt', gew.has(t)); $('.marke', w).hidden = !gew.has(t); } });
	if (!r) return;
	const g = await tun(() => api('gruppeNeu', { art, titel: r.titel, beschreibung: r.beschreibung, mitglieder: [...gew] })); if (!g) return;
	Z.chats = await api('chats'); chatOeffnen(g.chat);
}

/* ------------------------------------------------------------------ Umfrage, Standort, Kontakt, Planen */
async function umfrageFenster() {
	const r = await fenster(T('Umfrage'), `<label class="feld"><span>${esc(T('Frage'))}</span><input id="ufrage" maxlength="300" autofocus></label><div id="uopt">${[1, 2].map(i => `<label class="feld"><span>${esc(T('Antwort {0}', i))}</span><input class="uo" maxlength="200"></label>`).join('')}</div>
		${knopf(T('Antwort hinzufügen'), 'plus', 'data-x="mehr"', 'leise')}${haken(false, T('Anonym abstimmen'), 'id="uanonym"')}${haken(false, T('Mehrere Antworten erlaubt'), 'id="umehr"')}`,
		[{ text: T('Abbrechen'), art: 'leise', wert: null }, { text: T('Senden'), sym: 'senden' }],
		{ lesen: d => ({ frage: $('#ufrage', d).value, optionen: $$('.uo', d).map(x => x.value).filter(x => x.trim()), anonym: $('#uanonym', d).getAttribute('aria-checked') === 'true', mehrere: $('#umehr', d).getAttribute('aria-checked') === 'true' }),
			klick: (e, d) => { if (e.target.closest('[data-x="mehr"]')) { const n = $$('.uo', d).length + 1; if (n > 12) return; $('#uopt', d).insertAdjacentHTML('beforeend', `<label class="feld"><span>${esc(T('Antwort {0}', n))}</span><input class="uo" maxlength="200"></label>`); $$('.uo', d).at(-1).focus(); } } });
	if (!r) return;
	if (!r.frage.trim() || r.optionen.length < 2) return meldung(T('Bitte eine Frage und mindestens zwei Antworten eingeben.'), 'fehler');
	await tun(() => api('senden', { chat: Z.offen, art: 'umfrage', daten: r }));
	verlaufAktualisieren();
}
function standortSenden() {
	if (!navigator.geolocation) return meldung(T('Standort ist hier nicht verfügbar.'), 'fehler');
	navigator.geolocation.getCurrentPosition(async p => { await tun(() => api('senden', { chat: Z.offen, art: 'ort', daten: { lat: p.coords.latitude, lon: p.coords.longitude } })); verlaufAktualisieren(); },
		() => meldung(T('Kein Zugriff auf den Standort. Bitte im Browser erlauben.'), 'fehler'), { enableHighAccuracy: true, timeout: 15000 });
}
async function kontaktFenster() {
	const r = await fenster(T('Kontakt senden'), `<label class="feld"><span>${esc(T('Vorname'))}</span><input id="kv" autofocus></label><label class="feld"><span>${esc(T('Nachname'))}</span><input id="kn"></label><label class="feld"><span>${esc(T('Telefon'))}</span><input id="kt" type="tel"></label><label class="feld"><span>${esc(T('E-Mail'))}</span><input id="ke" type="email"></label>`,
		[{ text: T('Abbrechen'), art: 'leise', wert: null }, { text: T('Senden'), sym: 'senden' }], { lesen: d => ({ vorname: $('#kv', d).value, nachname: $('#kn', d).value, telefon: $('#kt', d).value, email: $('#ke', d).value }) });
	if (!r || !(r.vorname || r.nachname)) return;
	await tun(() => api('senden', { chat: Z.offen, art: 'kontakt', daten: r })); verlaufAktualisieren();
}
async function planenFenster() {
	const jetzt = new Date(Date.now() + 3600000); jetzt.setSeconds(0, 0);
	const wert = new Date(jetzt.getTime() - jetzt.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
	const r = await fenster(T('Nachricht planen'), `<label class="feld"><span>${esc(T('Senden am'))}</span><input id="pz" type="datetime-local" value="${wert}"></label><p class="hinweis">${esc(T('Schreibe danach die Nachricht und tippe auf Senden.'))}</p>`,
		[{ text: T('Abbrechen'), art: 'leise', wert: null }, { text: T('Übernehmen') }], { lesen: d => $('#pz', d).value });
	if (!r) return;
	const z = Math.floor(new Date(r).getTime() / 1000);
	if (!(z > Date.now() / 1000 + 30)) return meldung(T('Bitte eine Zeit in der Zukunft wählen.'), 'fehler');
	Z.planen = z; meldung(T('Geplant für {0}', new Date(z * 1000).toLocaleString(SPR, { dateStyle: 'medium', timeStyle: 'short' })));
}

/* ------------------------------------------------------------------ Info-Spalte */
function rechtsZeichnen() {
	const r = $('.rechts'); if (!r) return;
	layout();
	if (!Z.info || !Z.verlauf) { r.innerHTML = ''; return; }
	const c = Z.verlauf.chat, p = chatPerson(c);
	const admin = ['besitzer', 'admin'].includes(c.rolle);
	let html = `<div class="rkopf">${iknopf(schmal() ? 'zurueck' : 'x', T('Schließen'), 'data-a="info-zu"')}<b>${esc(T('Info'))}</b>${(c.art === 'gruppe' || c.art === 'kanal') && admin ? iknopf('bearbeiten', T('Bearbeiten'), 'data-a="gruppe-bearbeiten"') : ''}</div><div class="rinhalt">
		<div class="profil">${bildHtml(p, 'gross')}<h3>${esc(chatTitel(c))}</h3><small>${esc(c.partner?.username ? '@' + c.partner.username : c.art === 'kanal' ? T('Kanal') : c.art === 'gruppe' ? T('Gruppe') : '')}</small></div>`;
	if (c.beschreibung || c.bot_beschreibung) html += `<p>${esc(c.beschreibung || c.bot_beschreibung)}</p>`;
	html += haken(!c.stumm, T('Benachrichtigungen'), 'data-a="info-stumm"');
	if ((c.art === 'gruppe' || c.art === 'kanal') && c.einladung && admin) html += `<div class="liste-abschnitt">${esc(T('Einladungslink'))}</div><div class="schluessel">${esc(START.modul + '/#beitreten=' + c.einladung)}</div><div class="knopfreihe">${knopf(T('Kopieren'), 'kopieren', `data-a="kopier" data-t="${esc(START.modul + '/#beitreten=' + c.einladung)}"`, 'leise')}</div>`;
	if (c.liste) {
		html += `<div class="liste-abschnitt">${esc(T('{0} Mitglieder', c.liste.length))}</div>${admin ? `<div class="person" data-a="mitglied-hinzu">${bildHtml({ name: '+' }, 'mini')}<div class="wer" style="color:var(--akzent)">${esc(T('Mitglied hinzufügen'))}</div></div>` : ''}`;
		html += c.liste.map(m => `<div class="person" data-a="mitglied" data-wer="${esc(m.t)}">${bildHtml(m, 'mini')}<div class="wer">${esc(m.name)}${m.t === Z.ich.t ? ' (' + esc(T('du')) + ')' : ''}<small>@${esc(m.username || '')}</small></div>${m.rolle !== 'mitglied' ? `<span class="rolle">${esc(m.rolle === 'besitzer' ? T('Besitzer') : T('Admin'))}</span>` : ''}</div>`).join('');
	}
	html += `<div class="liste-abschnitt">${esc(T('Medien'))}</div><div class="medienraster" id="medien"><span class="hinweis">…</span></div></div>`;
	r.innerHTML = html;
	tun(async () => { const m = await api('medien', { chat: c.id }); const e = $('#medien'); if (e) e.innerHTML = m.length ? m.filter(x => x.art === 'foto').slice(0, 60).map(x => `<img src="${esc(x.url)}" alt="" loading="lazy" data-a="bild">`).join('') || `<span class="hinweis">${esc(T('Noch keine Fotos.'))}</span>` : `<span class="hinweis">${esc(T('Noch keine Fotos.'))}</span>`; });
}

/* ------------------------------------------------------------------ Seiten (Bots, Einstellungen, Hilfe) */
function seiteOeffnen(s, teil = '') {
	if (Z.offen) entwurfSpeichern();
	Z.seite = s; Z.seiteTeil = teil; Z.ansicht = 'chat'; Z.info = false;
	zeichnen();
}
function seiteZeichnen() {
	const m = $('.mitte');
	const kopf = t => `<header class="ckopf">${iknopf('zurueck', T('Zurück'), 'data-a="seite-zu"')}<div class="titel"><b>${esc(t)}</b></div></header>`;
	if (Z.seite === 'bots') { m.innerHTML = kopf(T('Meine Bots')) + `<div class="seite" id="seite">${botsHtml()}</div>`; return; }
	if (Z.seite === 'einst') { m.innerHTML = kopf(T('Einstellungen')) + `<div class="seite" id="seite"></div>`; return einstZeichnen(); }
	if (Z.seite === 'hilfe') { m.innerHTML = kopf(T('Hilfe zu Chat')) + `<div class="seite hilfe" id="seite">${hilfeHtml()}</div>`; return; }
	if (Z.seite === 'bot') { m.innerHTML = kopf(T('Bot bearbeiten')) + `<div class="seite" id="seite"></div>`; return botZeichnen(); }
}
function botsHtml() {
	const mein = Z.bots.filter(b => b.mein);
	return `<p class="hinweis">${esc(T('Bots sind Programme, die Chats überwachen und auf Befehle antworten, zum Beispiel ioBroker oder Node-RED. Die Schnittstelle ist mit der Telegram-Bot-API kompatibel.'))}</p>
		<div class="knopfreihe" style="margin-bottom:14px">${knopf(T('Neuer Bot'), 'plus', 'data-a="bot-neu"')}</div>
		${mein.map(b => `<div class="karte botkarte">${bildHtml({ ...b, bot: true }, '', b.online)}<div class="wer"><b>${esc(b.name)}</b><small>@${esc(b.username)} · ${esc(b.online ? T('Programm verbunden') : T('kein Programm verbunden'))}</small></div>${knopf(T('Bearbeiten'), 'bearbeiten', `data-a="bot-auf" data-id="${b.id}"`, 'leise')}${knopf(T('Chat'), 'senden', `data-a="bot-chat" data-t="${esc(b.t)}"`, 'leise')}</div>`).join('') || `<div class="karte"><p class="hinweis" style="margin:0">${esc(T('Du hast noch keinen Bot.'))}</p></div>`}
		<h3>${esc(T('Schnittstelle'))}</h3><div class="karte"><p style="margin-top:0">${esc(T('Adresse für ioBroker, Node-RED und eigene Programme:'))}</p><div class="schluessel">${esc((/^https?:/.test(START.modul) ? '' : location.origin) + START.modul + '/api/bot/v1/')}</div><p class="hinweis">${esc(T('Anmeldung mit dem Kopf „Authorization: Bot <Schlüssel>“ oder wie bei Telegram: …/api/bot/bot<Schlüssel>/<Methode>.'))}</p></div>`;
}
async function botNeuFenster() {
	const r = await fenster(T('Neuer Bot'), `<label class="feld"><span>${esc(T('Name'))}</span><input id="bn" maxlength="64" placeholder="Aqua Bot" autofocus></label><label class="feld"><span>${esc(T('Benutzername (endet auf „bot“)'))}</span><input id="bu" maxlength="32" placeholder="aqua_bot"></label><label class="feld"><span>${esc(T('Beschreibung (freiwillig)'))}</span><input id="bb" maxlength="500"></label>`,
		[{ text: T('Abbrechen'), art: 'leise', wert: null }, { text: T('Erstellen'), sym: 'plus' }], { lesen: d => ({ name: $('#bn', d).value, username: $('#bu', d).value, beschreibung: $('#bb', d).value }), fertig: d => $('#bn', d).addEventListener('input', e => { const u = $('#bu', d); if (!u.dataset.hand) u.value = e.target.value.toLowerCase().normalize('NFKD').replace(/[^\w]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 26) + (e.target.value ? '_bot' : ''); }) || $('#bu', d).addEventListener('input', e => e.target.dataset.hand = '1') });
	if (!r) return;
	const b = await tun(() => api('botNeu', r)); if (!b) return;
	Z.bots = await api('bots'); Z.chats = await api('chats');
	await schluesselZeigen(b.schluessel, b.bot.name);
	Z.botId = b.bot.id; seiteOeffnen('bot');
}
function schluesselZeigen(k, name) {
	return fenster(T('Schlüssel für {0}', name), `<p>${esc(T('Trage diesen Schlüssel in ioBroker, Node-RED oder deinem Programm ein. Du findest ihn jederzeit wieder unter Meine Bots › Bearbeiten.'))}</p><div class="schluessel">${esc(k)}</div>`,
		[{ text: T('Kopieren'), sym: 'kopieren', art: 'leise', wert: undefined, pruefen: () => { kopieren(k); return false; } }, { text: T('Fertig') }]);
}
function botZeichnen() {
	const b = Z.bots.find(x => x.id === Z.botId); const s = $('#seite');
	if (!b) { s.innerHTML = `<p class="hinweis">${esc(T('Bot nicht gefunden.'))}</p>`; return; }
	const erlaubt = b.erlaubt === 'alle' ? 'alle' : (Array.isArray(b.erlaubt) ? b.erlaubt : []);
	s.innerHTML = `<div class="karte botkarte">${bildHtml({ ...b, bot: true }, 'gross', b.online)}<div class="wer"><b style="font-size:1.2rem">${esc(b.name)}</b><small>@${esc(b.username)} · ID ${b.tid}</small><small>${esc(b.online ? T('Programm verbunden') : T('kein Programm verbunden'))}</small></div></div>
		<div class="karte"><label class="feld"><span>${esc(T('Name'))}</span><input id="bn" value="${esc(b.name)}" maxlength="64"></label><label class="feld"><span>${esc(T('Beschreibung'))}</span><input id="bb" value="${esc(b.beschreibung)}" maxlength="500"></label>
		<div class="knopfreihe">${knopf(T('Speichern'), 'haken', 'data-a="bot-speichern"')}${knopf(T('Bild wählen'), 'bild', 'data-a="bot-bild"', 'leise')}</div></div>
		<div class="karte"><b>${esc(T('Schlüssel'))}</b><p class="hinweis">${esc(T('Den Schlüssel trägst du in ioBroker, Node-RED oder deinem Programm ein.'))}</p>
		${b.kopierbar ? `<div class="schluessel" id="bkey">${esc(b.anfang || '')}••••••••••••</div><div class="knopfreihe">${knopf(T('Kopieren'), 'kopieren', 'data-a="bot-key-kopieren"')}${knopf(T('Anzeigen'), 'auge', 'data-a="bot-key-zeigen"', 'leise')}${knopf(T('Neuen Schlüssel erzeugen'), 'schluessel', 'data-a="bot-schluessel"', 'leise')}</div>`
			: `<p class="hinweis">${esc(T('Dieser Bot ist älter, sein Schlüssel wurde nicht aufgehoben. Erzeuge einmal einen neuen Schlüssel, danach kannst du ihn hier jederzeit kopieren.'))}</p><div class="knopfreihe">${knopf(T('Neuen Schlüssel erzeugen'), 'schluessel', 'data-a="bot-schluessel"')}</div>`}
		<p class="hinweis">${esc(T('Ein neuer Schlüssel macht den alten sofort ungültig.'))}</p></div>
		<div class="karte"><b>${esc(T('Wer darf den Bot benutzen?'))}</b>${haken(erlaubt === 'alle', T('Alle Benutzer dieser Cloud'), 'data-a="bot-alle"')}
		<div id="berlaubt" ${erlaubt === 'alle' ? 'hidden' : ''}>${Z.benutzer.map(u => `<div class="person ${erlaubt !== 'alle' && erlaubt.includes(u.id) ? 'gewaehlt' : ''}" data-a="bot-wer" data-id="${u.id}">${bildHtml(u, 'mini')}<div class="wer">${esc(u.name)}<small>@${esc(u.username)}</small></div></div>`).join('')}</div></div>
		<div class="karte"><b>${esc(T('Menü des Bots'))}</b><p class="hinweis">${esc(T('Das Menü steuert normalerweise ioBroker (GLX Chat Menü). Hier kannst du es ansehen oder von Hand ändern.'))}</p><textarea class="code" id="bmenue" spellcheck="false" placeholder="{ }"></textarea><div class="knopfreihe">${knopf(T('Menü speichern'), 'haken', 'data-a="bot-menue"', 'leise')}</div></div>
		<div class="karte">${knopf(T('Bot löschen'), 'loeschen', 'data-a="bot-loeschen"', 'gefahr')}</div>`;
	tun(async () => { const m = await api('botMenue', { id: b.id }); const t = $('#bmenue'); if (t && m) t.value = m.menue ? JSON.stringify(m.menue, null, 2) : ''; });
}
async function einstZeichnen() {
	const s = $('#seite'); const teil = Z.seiteTeil || 'allgemein';
	const reiter = [['allgemein', 'Allgemein'], ['push', 'Benachrichtigungen'], ...(tastaturDa() ? [['tastatur', 'Tastatur']] : []), ...(Z.verwalter ? [['meldungen', 'Meldungen']] : []), ['info', 'Lizenz und Version']];
	let html = `<div class="reiter">${reiter.map(([k, n]) => `<button type="button" data-a="einst-teil" data-t="${k}" class="${teil === k ? 'an' : ''}">${esc(T(n))}</button>`).join('')}</div>`;
	const e = Z.einst;
	if (teil === 'allgemein' && window.GLXAndroid) html += `<div class="karte"><div class="feld"><span>${esc(T('GLX Chat für Android'))}</span>${knopf(T('App-Einstellungen'), 'einstellungen', 'data-a="android-einst"', 'leise')}</div></div>`;
	if (teil === 'allgemein') {
		html += `<div class="karte"><div class="feld"><span>${esc(T('Sprache'))}</span><button type="button" class="wahl" data-a="einst-sprache"><span>${esc(e.sprache ? SPRACHNAMEN[e.sprache] : T('Wie GLX Cloud'))}</span>${ic('runter')}</button></div>
			<div class="feld"><span>${esc(T('Schriftgröße'))}</span><button type="button" class="wahl" data-a="einst-schrift"><span>${esc({ klein: T('Klein'), gross: T('Groß'), riesig: T('Sehr groß') }[e.schrift] || T('Normal'))}</span>${ic('runter')}</button></div>
			${haken(e.enter !== false, T('Enter sendet (Umschalt+Enter = neue Zeile)'), 'data-a="einst" data-k="enter"')}
			${haken(e.markdown !== false, T('Formatierung wie Telegram (**fett**, __kursiv__, `Code`, ||Spoiler||)'), 'data-a="einst" data-k="markdown"')}
			${haken(e.ton !== false, T('Ton bei neuen Nachrichten'), 'data-a="einst" data-k="ton"')}
			${haken(e.hintergrund !== false, T('Muster im Chat-Hintergrund'), 'data-a="einst" data-k="hintergrund"')}</div>`;
	} else if (teil === 'push') {
		html += `<div class="karte" id="pushkarte"><p class="hinweis">…</p></div>`;
	} else if (teil === 'tastatur') {
		html += `<div class="karte"><b>${esc(T('GLX-Tastatur'))}</b><p class="hinweis">${esc(T('Die GLX-Tastatur ist flacher als die normale Tastatur und passt sich deinem Design an. Einschalten: Einstellungen › Tastaturen › GLX-Tastatur, danach über die Weltkugel wechseln.'))}</p><div class="knopfreihe">${knopf(T('Tastatur einschalten'), 'tastatur', 'data-a="tastatur-ein"')}</div></div>`;
	} else if (teil === 'meldungen') {
		html += `<div id="meldungen"><div class="karte"><p class="hinweis">…</p></div></div>`;
	} else {
		html += `<div class="karte"><p><b>GLX Chat</b> ${esc(Z.version)}</p><p class="hinweis">${esc(T('Modul für GLX Cloud. Lizenz und Kauf in GLX Cloud unter Setup › Lizenzen / Module.'))}</p><p class="hinweis">© 2026 GLX Tools · <a href="https://glx-tools.de/" target="_blank" rel="noopener">glx-tools.de</a></p></div>`;
	}
	if (teil === 'allgemein') html += `<div class="karte"><b>${esc(T('Blockierte Personen'))}</b><div id="blockiert"><p class="hinweis">…</p></div></div>
		${Z.kontoLoeschen ? `<div class="karte"><b>${esc(T('Konto'))}</b><p class="hinweis">${esc(T('Löscht dein Konto auf diesem Chat-Server. Deine Nachrichten bleiben bei den anderen ohne deinen Namen stehen.'))}</p><div class="knopfreihe">${knopf(T('Konto löschen'), 'loeschen', 'data-a="konto-loeschen"', 'gefahr')}</div></div>` : ''}`;
	s.innerHTML = html;
	if (teil === 'push') pushZeichnen();
	if (teil === 'allgemein') blockiertZeichnen();
	if (teil === 'meldungen') meldungenZeichnen();
}
async function pushZeichnen() {
	const k = $('#pushkarte'); if (!k) return;
	const p = await tun(() => api('push')); if (!p) return;
	k.innerHTML = `<p style="margin-top:0">${esc(T('Push aufs Handy (Android und iPhone) über die App „ntfy“. Kein Google-Konto nötig.'))}</p>
		<ol class="hinweis" style="padding-left:18px"><li>${esc(T('App „ntfy“ installieren (Play Store, F-Droid oder App Store).'))}</li><li>${esc(T('Hier „Handy verbinden“ tippen.'))}</li><li>${esc(T('In ntfy das angezeigte Thema mit dem Server abonnieren.'))}</li></ol>
		<div class="knopfreihe">${knopf(T('Handy verbinden'), 'push', 'data-a="push-neu"')}</div>
		${p.liste.length ? `<div class="liste-abschnitt">${esc(T('Verbundene Geräte'))}</div>` + p.liste.map(z => `<div class="karte" style="margin:6px 0"><b>${esc(z.name || T('Gerät'))}</b><div class="hinweis">${esc(T('Server'))}: ${esc(z.server)}<br>${esc(T('Thema'))}: <span class="schluessel" style="display:inline-block;padding:2px 6px">${esc(z.topic)}</span><br>${esc(z.ohne_inhalt ? T('Ohne Nachrichtentext') : T('Mit Vorschau des Textes'))}</div><div class="knopfreihe">${knopf(T('Test senden'), 'senden', `data-a="push-test" data-id="${z.id}"`, 'leise')}${knopf(T('Abonnieren-Link'), 'kopieren', `data-a="kopier" data-t="${esc('ntfy://' + z.server.replace(/^https?:\/\//, '') + '/' + z.topic)}"`, 'leise')}${knopf(T('Entfernen'), 'loeschen', `data-a="push-weg" data-id="${z.id}"`, 'gefahr')}</div></div>`).join('') : ''}`;
}
async function pushNeu() {
	const r = await fenster(T('Handy verbinden'), `<label class="feld"><span>${esc(T('Name des Geräts'))}</span><input id="pn" placeholder="${esc(T('z. B. Mein Handy'))}" autofocus maxlength="60"></label>
		<label class="feld"><span>${esc(T('ntfy-Server'))}</span><input id="ps" value="${esc(Z.ntfy)}"></label>${haken(true, T('Ohne Nachrichtentext (nur „Neue Nachricht von …“)'), 'id="po"')}`,
		[{ text: T('Abbrechen'), art: 'leise', wert: null }, { text: T('Verbinden'), sym: 'push' }], { lesen: d => ({ name: $('#pn', d).value, server: $('#ps', d).value, ohne_inhalt: $('#po', d).getAttribute('aria-checked') === 'true' }) });
	if (!r) return;
	await tun(() => api('pushNtfy', r)); pushZeichnen();
}
function hilfeHtml() {
	if (SPR === 'de') return `<h2>Hilfe zu GLX Chat</h2>
		<h3>Chatten</h3><p>Links stehen deine Chats, oben nach Ordnern sortiert (Alle, Ungelesen, Personen, Gruppen, Kanäle, Bots, Archiv). Mit <b>Plus</b> startest du einen neuen Chat, eine Gruppe oder einen Kanal.</p>
		<p>Rechtsklick (am Handy: lange drücken) auf eine Nachricht: Antworten, Kopieren, Bearbeiten, Weiterleiten, Anheften, Reagieren, Löschen. Mit der Pfeiltaste nach oben bearbeitest du deine letzte Nachricht.</p>
		<p>Formatierung wie bei Telegram: <code>**fett**</code>, <code>__kursiv__</code>, <code>~~durchgestrichen~~</code>, <code>\`Code\`</code>, <code>||Spoiler||</code>. Emojis und Text-Symbole werden 1:1 übernommen.</p>
		<h3>Anhänge und Sprache</h3><p>Büroklammer: Fotos, Videos, Dateien, Umfrage, Standort, Kontakt, geplante Nachricht und Senden ohne Ton. Dateien kannst du auch einfach ins Fenster ziehen oder einfügen. Ist das Eingabefeld leer, nimmt der runde Button eine Sprachnachricht auf.</p>
		<h3>Bots</h3><p>Unter <b>Meine Bots</b> legst du beliebig viele Bots an. Jeder Bot hat einen Schlüssel für ioBroker (GLX Chat, GLX Chat Menü), Node-RED oder eigene Programme. Die Schnittstelle versteht die Befehle der Telegram-Bot-API, dazu GLX-Menüs auf dem Server.</p>
		<p>Ein Menü startest du im Bot-Chat mit einem frei wählbaren Wort, zum Beispiel <code>/start</code>, <code>go</code> oder <code>🐚Aqua</code>. Die Tasten erscheinen unten über dem Eingabefeld.</p>
		<h3>Benachrichtigungen</h3><p>Push aufs Handy läuft über die App ntfy, Einstellungen › Benachrichtigungen. In GLX Cloud am PC hörst du einen kurzen Ton.</p>`;
	return `<h2>${esc(T('Hilfe zu Chat'))}</h2>
		<h3>Chatting</h3><p>Your chats are on the left, sorted into folders (All, Unread, People, Groups, Channels, Bots, Archive). Use <b>Plus</b> to start a new chat, group or channel.</p>
		<p>Right-click (on a phone: long press) a message to reply, copy, edit, forward, pin, react or delete. Arrow up edits your last message.</p>
		<p>Formatting like Telegram: <code>**bold**</code>, <code>__italic__</code>, <code>~~strike~~</code>, <code>\`code\`</code>, <code>||spoiler||</code>. Emojis and text symbols are kept 1:1.</p>
		<h3>Attachments and voice</h3><p>Paper clip: photos, videos, files, poll, location, contact, scheduled message, send silently. You can also drag files into the window or paste them. With an empty input field the round button records a voice message.</p>
		<h3>Bots</h3><p>Under <b>My bots</b> you create as many bots as you like. Each bot has a key for ioBroker (GLX Chat, GLX Chat Menu), Node-RED or your own programs. The interface understands the Telegram Bot API plus GLX menus on the server.</p>
		<p>Start a menu in the bot chat with any word you choose, for example <code>/start</code>, <code>go</code> or <code>🐚Aqua</code>. The buttons appear above the input field.</p>
		<h3>Notifications</h3><p>Push to your phone uses the ntfy app, Settings › Notifications. In GLX Cloud on the PC you hear a short sound.</p>`;
}

/* ================================================================== Klicks */
document.addEventListener('click', async e => {
	const sp = e.target.closest('[data-a="spoiler"]'); if (sp) { sp.classList.add('auf'); return; }
	const a = e.target.closest('[data-a]');
	const ce = e.target.closest('.ceintrag[data-chat]');
	if (ce && !a) { if (ce.dataset.um) { Z.suche = ''; chatOeffnen(+ce.dataset.chat, +ce.dataset.um); } else chatOeffnen(+ce.dataset.chat); return; }
	if (!a) return;
	const d = a.dataset, w = d.a;
	if (w === 'neuladen') return location.reload();
	if (w === 'neu') return neuerChatFenster();
	if (w === 'gruppe-neu') return gruppeFenster('gruppe');
	if (w === 'ordner') { Z.ordner = d.o; Z.suche = ''; return listeZeichnen(); }
	if (w === 'android-einst') { try { window.GLXAndroid?.appEinstellungen(); } catch { } return; }
	if (w === 'zurueck') { entwurfSpeichern(); Z.ansicht = 'liste'; Z.info = false; Z.offen = 0; Z.verlauf = null; if (RAHMEN) history.replaceState(null, '', '#'); return zeichnen(); }
	if (w === 'info') { Z.info = !Z.info; if (schmal()) Z.ansicht = Z.info ? 'info' : 'chat'; rechtsZeichnen(); mitteKopfAktualisieren(); return; }
	if (w === 'info-zu') { Z.info = false; if (schmal()) Z.ansicht = 'chat'; rechtsZeichnen(); mitteKopfAktualisieren(); return; }
	if (w === 'chatmenue') { const r = a.getBoundingClientRect(); return chatMenue(Z.offen, r.left - 180, r.bottom + 4); }
	if (w === 'chatsuche') return chatSuche();
	if (w === 'nachunten') { const vl = $('.verlauf'); vl.scrollTo({ top: vl.scrollHeight, behavior: 'smooth' }); return; }
	if (w === 'springen') { Z.pinIndex = (Z.pinIndex || 0) + 1; springen(+d.id); pinsZeichnen(); return; }
	if (w === 'losloesen') { await tun(() => api('anheften', { id: +d.id, aus: true })); return verlaufAktualisieren(); }
	if (w === 'senden') return senden();
	if (w === 'anhang') { const r = a.getBoundingClientRect(); return anhangMenue(r.left, r.top - 380); }
	if (w === 'emoji') return emojiAuswahl(a, x => einfuegen($('#text'), x));
	if (w === 'leiste-zu') { Z.antwort = null; Z.bearbeiten = null; const t = $('#text'); if (t && Z.bearbeiten === null) { } return eingabeZeichnen(); }
	if (w === 'anh-weg') { Z.anhaenge = []; return eingabeZeichnen(); }
	if (w === 'aufnahme-weg') return aufnahmeEnde(false);
	if (w === 'befehl') { const t = $('#text'); t.value = d.b; return senden(); }
	if (w === 'reaktion') return reagieren(+d.id, d.e);
	if (w === 'abstimmen') { const n = nachrichtFinden(+d.id); if (!n) return; const opt = +d.o; let neu = n.umfrage?.meine || []; neu = n.daten.mehrere ? (neu.includes(opt) ? neu.filter(x => x !== opt) : [...neu, opt]) : [opt]; await tun(() => api('abstimmen', { id: n.id, optionen: neu })); return verlaufAktualisieren(); }
	if (w === 'abspielen') return abspielen(a);
	if (w === 'bild') return bildAnsicht(a.src);
	if (w === 'inline') return inlineKnopf(+d.id, +d.r, +d.b);
	if (w === 'taste') { const b = Z.verlauf.chat.tastatur.rows[+d.r][+d.b]; if (b.url) { window.open(b.url, '_blank', 'noopener'); return; } return senden(((b.icon ? b.icon + ' ' : '') + b.text).trim()); }
	if (w === 'menuestart') { await tun(() => api('menueOeffnen', { chat: Z.offen, start: true })); Z.tastaturZu = false; return verlaufAktualisieren(); }
	if (w === 'menuezu') { await tun(() => api('menueSchliessen', { chat: Z.offen })); return verlaufAktualisieren(); }
	if (w === 'tastaturauf') {
		const k = Z.verlauf?.chat.tastatur;
		if (k && k.rows?.length) { Z.tastaturZu = !Z.tastaturZu; tastaturZeichnen(); if (!matchMedia('(pointer: coarse)').matches) $('#text')?.focus(); return; }
		if (Z.verlauf?.chat.art === 'bot') { await tun(() => api('menueOeffnen', { chat: Z.offen, start: !k })); Z.tastaturZu = false; return verlaufAktualisieren(); }
		return;
	}
	if (w === 'person' || w === 'erwaehnung') { e.preventDefault(); const t = d.von || d.wer; const r = await tun(() => api('neuerChat', { wer: t })); if (r) { Z.chats = await api('chats'); chatOeffnen(r.chat); } return; }
	if (w === 'ausw-zu') { Z.auswahl.clear(); auswahlLeiste(); return verlaufZeichnen(false); }
	if (w === 'ausw-weiter') return weiterleitenFenster([...Z.auswahl]);
	if (w === 'ausw-kopieren') { kopieren([...Z.auswahl].sort((x, y) => x - y).map(nachrichtFinden).filter(Boolean).map(n => n.text).join('\n\n')); return; }
	if (w === 'ausw-loeschen') return loeschenFenster([...Z.auswahl]);
	if (w === 'kopier') return kopieren(d.t);
	if (w === 'info-stumm') { const c = Z.verlauf.chat; await schalter(c.id, 'stumm', !c.stumm); c.stumm = !c.stumm; return rechtsZeichnen(); }
	if (w === 'mitglied-hinzu') return mitgliedHinzu();
	if (w === 'mitglied') return mitgliedMenue(d.wer, a);
	if (w === 'gruppe-bearbeiten') return gruppeBearbeiten();
	if (w === 'seite') return seiteOeffnen(d.s);
	if (w === 'seite-zu') { Z.seite = ''; if (schmal()) Z.ansicht = Z.offen ? 'chat' : 'liste'; return zeichnen(); }
	if (w === 'bot-neu') return botNeuFenster();
	if (w === 'bot-auf') { Z.botId = +d.id; Z.benutzer = await api('benutzer').catch(() => Z.benutzer); return seiteOeffnen('bot'); }
	if (w === 'bot-chat') { const r = await tun(() => api('neuerChat', { wer: d.t })); if (r) { Z.chats = await api('chats'); chatOeffnen(r.chat); } return; }
	if (w === 'bot-speichern') { await tun(() => api('botAendern', { id: Z.botId, name: $('#bn').value, beschreibung: $('#bb').value })); Z.bots = await api('bots'); Z.chats = await api('chats'); listeZeichnen(); meldung(T('Gespeichert.')); return botZeichnen(); }
	if (w === 'bot-bild') { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.style.cssText = 'position:fixed;left:-9999px'; i.onchange = async () => { const f = i.files[0]; i.remove(); if (!f) return; const x = await hochladen(f).catch(f2 => { meldung(f2.message, 'fehler'); return null; }); if (!x) return; await tun(() => api('botAendern', { id: Z.botId, bild: x.id })); Z.bots = await api('bots'); Z.chats = await api('chats'); listeZeichnen(); botZeichnen(); }; document.body.appendChild(i); i.click(); return; }
	if (w === 'bot-key-kopieren' || w === 'bot-key-zeigen') {
		const r = await tun(() => api('botSchluesselLesen', { id: Z.botId })); if (!r) return;
		if (!r.schluessel) { meldung(T('Schlüssel nicht lesbar. Bitte einmal neu erzeugen.'), 'fehler'); return; }
		if (w === 'bot-key-kopieren') { kopieren(r.schluessel); return; }
		const el = $('#bkey'); if (el) el.textContent = r.schluessel; return;
	}
	if (w === 'bot-schluessel') { if (!(await frage(T('Neuer Schlüssel'), T('Der alte Schlüssel funktioniert danach nicht mehr. ioBroker und Node-RED brauchen dann den neuen.'), T('Neu erzeugen'), true))) return; const r = await tun(() => api('botSchluessel', { id: Z.botId })); if (r) await schluesselZeigen(r.schluessel, Z.bots.find(x => x.id === Z.botId)?.name || ''); Z.bots = await api('bots'); return botZeichnen(); }
	if (w === 'bot-alle') { const b = Z.bots.find(x => x.id === Z.botId); const alle = a.getAttribute('aria-checked') !== 'true'; await tun(() => api('botAendern', { id: Z.botId, erlaubt: alle ? 'alle' : [Z.ich.id] })); Z.bots = await api('bots'); void b; return botZeichnen(); }
	if (w === 'bot-wer') { const b = Z.bots.find(x => x.id === Z.botId); let l = Array.isArray(b.erlaubt) ? [...b.erlaubt] : []; const id = +d.id; l = l.includes(id) ? l.filter(x => x !== id) : [...l, id]; await tun(() => api('botAendern', { id: Z.botId, erlaubt: l })); Z.bots = await api('bots'); return botZeichnen(); }
	if (w === 'bot-menue') { let m = null; const t = $('#bmenue').value.trim(); if (t) { try { m = JSON.parse(t); } catch (f) { return meldung(T('Das Menü ist kein gültiges JSON: {0}', f.message), 'fehler'); } } await tun(() => api('botMenue', { id: Z.botId, menue: m, setzen: true })); return meldung(T('Gespeichert.')); }
	if (w === 'bot-loeschen') { if (!(await frage(T('Bot löschen'), T('Der Bot und sein Chat-Verlauf werden gelöscht. ioBroker und Node-RED können ihn danach nicht mehr benutzen.'), T('Löschen'), true))) return; await tun(() => api('botLoeschen', { id: Z.botId })); Z.bots = await api('bots'); Z.chats = await api('chats'); return seiteOeffnen('bots'); }
	if (w === 'einst-teil') { Z.seiteTeil = d.t; return einstZeichnen(); }
	if (w === 'tastatur-ein') return tastaturEinschalten();
	if (w === 'konto-loeschen') return kontoLoeschenFenster();
	if (w === 'entblocken') { await tun(() => api('blockieren', { wer: d.wer, an: false })); Z.blockiert.delete(d.wer); return blockiertZeichnen(); }
	if (w === 'meldung-tun') {
		if (d.x === 'sperren' && !(await frage(T('Sperren'), T('Die Person kann sich danach nicht mehr anmelden, bis du sie wieder freigibst.'), T('Sperren'), true))) return;
		await tun(() => api('meldungTun', { id: +d.id, aktion: d.x })); return meldungenZeichnen();
	}
	if (w === 'einst') { const an = a.getAttribute('aria-checked') !== 'true'; a.setAttribute('aria-checked', an); return einstSetzen(d.k, an); }
	if (w === 'einst-sprache') { const r = a.getBoundingClientRect(); return menue([{ text: T('Wie GLX Cloud'), sym: 'einstellungen', tun: () => einstSetzen('sprache', '') }, ...SPRACHEN.map(s => ({ text: SPRACHNAMEN[s], sym: 'info', tun: () => einstSetzen('sprache', s) }))], r.left, r.bottom + 4); }
	if (w === 'einst-schrift') { const r = a.getBoundingClientRect(); return menue([['klein', 'Klein'], ['normal', 'Normal'], ['gross', 'Groß'], ['riesig', 'Sehr groß']].map(([k, n]) => ({ text: T(n), sym: 'info', tun: () => einstSetzen('schrift', k) })), r.left, r.bottom + 4); }
	if (w === 'push-neu') return pushNeu();
	if (w === 'push-test') { const r = await tun(() => api('pushTest', { id: +d.id })); if (r !== undefined) meldung(r ? T('Test gesendet. Kommt er auf dem Handy an?') : T('Der ntfy-Server hat nicht angenommen.'), r ? 'ok' : 'fehler'); return; }
	if (w === 'push-weg') { await tun(() => api('pushLoeschen', { id: +d.id })); return pushZeichnen(); }
});
document.addEventListener('keydown', e => {
	if (e.target.closest?.('.ceintrag') && e.key === 'Enter') chatOeffnen(+e.target.closest('.ceintrag').dataset.chat);
	if (e.key === 'Escape' && Z.auswahl.size) { Z.auswahl.clear(); auswahlLeiste(); verlaufZeichnen(false); }
});
document.addEventListener('input', e => { if (e.target.id === 'lsuche') { Z.suche = e.target.value; listeZeichnen(); window.clearTimeout(sucheUhr); sucheUhr = window.setTimeout(globaleSuche, 400); } });
let sucheUhr = null;
// Auswahl per Klick, wenn bereits Nachrichten gewählt sind
document.addEventListener('click', e => {
	if (!Z.auswahl.size) return;
	const z = e.target.closest('.zeile[data-id]'); if (!z || e.target.closest('[data-a]')) return;
	const id = +z.dataset.id; if (Z.auswahl.has(id)) Z.auswahl.delete(id); else Z.auswahl.add(id);
	z.classList.toggle('gewaehlt', Z.auswahl.has(id)); auswahlLeiste();
}, true);

function mitteKopfAktualisieren() { const b = $('.ckopf [data-a="info"].iknopf'); if (b) b.classList.toggle('an', Z.info); layout(); }
async function einstSetzen(k, v) {
	Z.einst[k] = v;
	await tun(() => api('einstellungen', { setzen: { [k]: v } }));
	if (k === 'sprache') { SPR = v || (SPRACHEN.includes(START.sprache) ? START.sprache : 'de'); document.documentElement.lang = SPR; kopfMelden(); }
	einstAnwenden(); zeichnen();
}
async function inlineKnopf(id, r, b) {
	const n = nachrichtFinden(id); const k = n?.markup?.inline_keyboard?.[r]?.[b]; if (!k) return;
	if (k.url) { window.open(k.url, '_blank', 'noopener'); return; }
	if (k.switch_inline_query !== undefined) { const t = $('#text'); if (t) einfuegen(t, '@' + (n.person?.username || '') + ' ' + k.switch_inline_query); return; }
	if (k.copy_text?.text) return kopieren(k.copy_text.text);
	const x = await tun(() => api('knopf', { id, data: k.callback_data || '' }));
	if (x && x.online === false) meldung(T('Der Bot ist gerade nicht verbunden.'), 'fehler');
}
function bildAnsicht(src) {
	const d = document.createElement('div'); d.className = 'bildansicht';
	d.innerHTML = `<img src="${esc(src)}" alt=""><div class="leiste"><a class="iknopf" href="${esc(src)}?dl=1" download title="${esc(T('Herunterladen'))}">${ic('herunterladen')}</a>${iknopf('x', T('Schließen'), 'data-z="1"')}</div>`;
	document.body.appendChild(d);
	const zu = () => { d.remove(); document.removeEventListener('keydown', t, true); };
	const t = x => { if (x.key === 'Escape') zu(); };
	d.addEventListener('click', x => { if (x.target === d || x.target.closest('[data-z]')) zu(); });
	document.addEventListener('keydown', t, true);
}
async function chatSuche() {
	const q = await eingabe(T('Im Chat suchen'), T('Suchbegriff'), '', { ok: T('Suchen') });
	if (!q || !q.trim()) return;
	const r = await tun(() => api('suchen', { text: q, chat: Z.offen })); if (!r) return;
	if (!r.length) return meldung(T('Nichts gefunden.'));
	await fenster(T('{0} Treffer', r.length), r.map(n => `<div class="person" data-um="${n.id}"><div class="wer">${esc(n.text)}<small>${esc(zeitKurz(n.datum))}</small></div></div>`).join(''), [], { klick: (e, d) => { const x = e.target.closest('[data-um]'); if (x) { d.remove(); springen(+x.dataset.um); } } });
}
async function mitgliedHinzu() {
	Z.benutzer = await api('benutzer').catch(() => Z.benutzer);
	const c = Z.verlauf.chat, drin = new Set((c.liste || []).map(m => m.t));
	const leute = Z.benutzer.filter(b => !drin.has(b.t));
	if (!leute.length) return meldung(T('Alle Benutzer sind schon dabei.'));
	await fenster(T('Mitglied hinzufügen'), leute.map(b => `<div class="person" data-wer="${esc(b.t)}">${bildHtml(b, 'mini')}<div class="wer">${esc(b.name)}<small>@${esc(b.username)}</small></div></div>`).join('') +
		(Z.bots.length ? `<div class="liste-abschnitt">${esc(T('Bots'))}</div>` + Z.bots.filter(b => !drin.has(b.t)).map(b => `<div class="person" data-wer="${esc(b.t)}">${bildHtml({ ...b, bot: true }, 'mini')}<div class="wer">${esc(b.name)}<small>@${esc(b.username)}</small></div></div>`).join('') : ''), [],
		{ klick: async (e, d) => { const w = e.target.closest('[data-wer]'); if (!w) return; d.remove(); await tun(() => api('mitgliedHinzu', { chat: c.id, wer: [w.dataset.wer] })); verlaufAktualisieren(); } });
}
/* ---------------- Melden und Blockieren (App Store, Gordon 27.12.2026) */
function nachrichtName(n) { return (Z.verlauf?.chat.liste || []).find(x => x.t === n.von)?.name || chatPerson(Z.verlauf?.chat || {}).name || ''; }
function personPunkte(t, name) {
	const b = Z.blockiert?.has(t);
	return [
		{ text: T('Melden'), sym: 'info', tun: () => meldenFenster({ ziel: t }, name) },
		{ text: b ? T('Blockierung aufheben') : T('Blockieren'), sym: 'stumm', gefahr: !b, tun: () => blockieren(t, name, !b) },
	];
}
async function blockieren(t, name, an) {
	if (an && !(await frage(T('Blockieren'), T('{0} kann dir dann keine Nachrichten mehr schicken. Du kannst das jederzeit in den Einstellungen aufheben.', name || ''), T('Blockieren'), true))) return;
	await tun(() => api('blockieren', { wer: t, an }));
	if (an) Z.blockiert.add(t); else Z.blockiert.delete(t);
	meldung(an ? T('Blockiert') : T('Blockierung aufgehoben'));
}
async function meldenFenster(p, name) {
	const r = await fenster(T('Melden'), `<p>${esc(T('Du meldest {0} an den Verwalter dieses Chat-Servers.', name || ''))}</p><label class="feld"><span>${esc(T('Grund (Pflicht)'))}</span><textarea id="mg" rows="3" maxlength="1000" autofocus></textarea></label>${haken(false, T('Person auch blockieren'), 'id="mb"')}`,
		[{ text: T('Abbrechen'), art: 'leise', wert: null }, { text: T('Melden'), pruefen: d => { const ok = $('#mg', d).value.trim().length >= 3; if (!ok) meldung(T('Bitte gib einen Grund an.'), 'fehler'); return ok; } }],
		{ lesen: d => ({ grund: $('#mg', d).value.trim(), block: $('#mb', d).getAttribute('aria-checked') === 'true' }), enter: false });
	if (!r) return;
	const ok = await tun(() => api('melden', { ...p, grund: r.grund })); if (!ok) return;
	if (r.block) {
		const t = p.ziel || nachrichtFinden(p.nachricht)?.von;
		if (t) { await tun(() => api('blockieren', { wer: t, an: true })); Z.blockiert.add(t); }
	}
	meldung(T('Danke. Die Meldung ist beim Verwalter.'));
}
async function blockiertZeichnen() {
	const k = $('#blockiert'); if (!k) return;
	const l = await tun(() => api('blockiert')); if (!l || !$('#blockiert')) return;
	k.innerHTML = l.length ? l.map(x => `<div class="blockzeile"><span>${esc(x.name || x.t)}</span>${knopf(T('Aufheben'), '', `data-a="entblocken" data-wer="${esc(x.t)}"`, 'leise')}</div>`).join('') : `<p class="hinweis">${esc(T('Niemand blockiert.'))}</p>`;
}
async function meldungenZeichnen() {
	const k = $('#meldungen'); if (!k) return;
	const l = await tun(() => api('meldungen')); if (!l || !$('#meldungen')) return;
	const st = { offen: T('offen'), gesperrt: T('gesperrt'), verworfen: T('verworfen'), entsperrt: T('freigegeben') };
	const wer = x => `${esc(x.name)}${x.kennung ? ` <small>@${esc(x.kennung)}</small>` : ''}`;
	k.innerHTML = l.length ? l.map(m => `<div class="karte meldungkarte ${m.status === 'offen' ? 'offen' : ''}">
		<div><b>${esc(T('Soll gesperrt werden'))}:</b> ${wer(m.ziel)}${m.ziel.aktiv ? '' : ` · ${esc(T('gesperrt'))}`}</div>
		<div><b>${esc(T('Gemeldet von'))}:</b> ${wer(m.von)} · ${esc(new Date(m.datum * 1000).toLocaleString(SPR))}</div>
		<div><b>${esc(T('Grund'))}:</b> ${esc(m.grund)}</div>${m.text ? `<blockquote>${esc(m.text)}</blockquote>` : ''}
		<div class="hinweis">${esc(T('Stand'))}: ${esc(st[m.status] || m.status)}</div>
		<div class="knopfreihe">${m.ziel.geloescht ? '' : m.ziel.aktiv ? knopf(T('Sperren'), 'stumm', `data-a="meldung-tun" data-x="sperren" data-id="${m.id}"`, 'gefahr') : knopf(T('Freigeben'), 'haken', `data-a="meldung-tun" data-x="entsperren" data-id="${m.id}"`)}${m.status === 'offen' ? knopf(T('Verwerfen'), 'x', `data-a="meldung-tun" data-x="verwerfen" data-id="${m.id}"`, 'leise') : ''}</div></div>`).join('')
		: `<div class="karte"><p class="hinweis">${esc(T('Keine Meldungen.'))}</p></div>`;
}
async function kontoLoeschenFenster() {
	const wort = T('LÖSCHEN');
	const r = await fenster(T('Konto löschen'), `<p>${esc(T('Dein Konto, deine Geräte und Einstellungen werden gelöscht. Das lässt sich nicht rückgängig machen.'))}</p><label class="feld"><span>${esc(T('Zur Bestätigung {0} eingeben', wort))}</span><input id="kw" autocomplete="off" autofocus></label>`,
		[{ text: T('Abbrechen'), art: 'leise', wert: null }, { text: T('Konto löschen'), art: 'gefahr' }], { lesen: d => $('#kw', d).value });
	if (r === null || r === undefined || r === false) return;
	const ok = await tun(() => api('kontoLoeschen', { wort: r })); if (!ok) return;
	try { window.GLXAndroid?.kontoGeloescht?.(); window.webkit?.messageHandlers?.glx?.postMessage(JSON.stringify({ m: 'kontoGeloescht' })); } catch { }
	meldung(T('Dein Konto wurde gelöscht.'));
	setTimeout(() => location.reload(), 1500);
}
// GLX-Tastatur: nur in den Apps (iPhone/iPad: window.GLXTastatur, Android: GLXAndroid.tastatur)
const tastaturDa = () => !!(window.GLXTastatur || typeof window.GLXAndroid?.tastatur === 'function');
function tastaturFarben() {
	if (!tastaturDa()) return;
	setTimeout(() => {
		const c = getComputedStyle(document.documentElement), w = n => c.getPropertyValue(n).trim();
		const f = JSON.stringify({ hg: w('--hg'), taste: w('--flaeche2'), text: w('--text'), akzent: w('--akzent'), linie: w('--linie'), hell: w('color-scheme') === 'light' });
		try { if (typeof window.GLXAndroid?.tastaturFarben === 'function') window.GLXAndroid.tastaturFarben(f); else window.webkit?.messageHandlers?.glxtastatur?.postMessage(f); } catch { }
	}, 50);
}
function tastaturEinschalten() {
	try { if (typeof window.GLXAndroid?.tastatur === 'function') return window.GLXAndroid.tastatur(); window.webkit?.messageHandlers?.glxtastatur?.postMessage('einstellungen'); } catch { }
}
function mitgliedMenue(t, el) {
	const c = Z.verlauf.chat; if (t === Z.ich.t) return;
	const m = (c.liste || []).find(x => x.t === t); const admin = ['besitzer', 'admin'].includes(c.rolle);
	const r = el.getBoundingClientRect();
	const p = [{ text: T('Nachricht schreiben'), sym: 'senden', tun: async () => { const x = await tun(() => api('neuerChat', { wer: t })); if (x) { Z.chats = await api('chats'); chatOeffnen(x.chat); } } }];
	if (admin && c.rolle === 'besitzer' && m) p.push({ text: m.rolle === 'admin' ? T('Admin-Rechte entziehen') : T('Zum Admin machen'), sym: 'stern', tun: () => tun(async () => { await api('rolle', { chat: c.id, wer: t, rolle: m.rolle === 'admin' ? 'mitglied' : 'admin' }); verlaufAktualisieren(); }) });
	if (/^u\d+$/.test(t)) p.push(...personPunkte(t, m?.name || ''));
	if (admin && m?.rolle !== 'besitzer') p.push('-', { text: T('Aus der Gruppe entfernen'), sym: 'loeschen', gefahr: true, tun: () => tun(async () => { await api('mitgliedEntfernen', { chat: c.id, wer: t }); verlaufAktualisieren(); }) });
	menue(p, r.left, r.bottom);
}
async function gruppeBearbeiten() {
	const c = Z.verlauf.chat; const e = c.einstellungen && !Array.isArray(c.einstellungen) ? c.einstellungen : {};
	const r = await fenster(T('Bearbeiten'), `<label class="feld"><span>${esc(T('Name'))}</span><input id="gt" value="${esc(c.titel)}" maxlength="120"></label><label class="feld"><span>${esc(T('Beschreibung'))}</span><input id="gb" value="${esc(c.beschreibung || '')}" maxlength="2000"></label>
		${c.art === 'gruppe' ? haken(!!e.nur_admins, T('Nur Admins dürfen schreiben'), 'id="gn"') : haken(!!e.signatur, T('Namen der Verfasser zeigen'), 'id="gs"')}${knopf(T('Bild wählen'), 'bild', 'data-x="bild"', 'leise')}`,
		[{ text: T('Abbrechen'), art: 'leise', wert: null }, { text: T('Speichern') }], {
			lesen: d => ({ titel: $('#gt', d).value, beschreibung: $('#gb', d).value, einstellungen: c.art === 'gruppe' ? { nur_admins: $('#gn', d).getAttribute('aria-checked') === 'true' } : { signatur: $('#gs', d).getAttribute('aria-checked') === 'true' } }),
			klick: e2 => { if (e2.target.closest('[data-x="bild"]')) { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.style.cssText = 'position:fixed;left:-9999px'; i.onchange = async () => { const f = i.files[0]; i.remove(); if (!f) return; const x = await hochladen(f).catch(f2 => { meldung(f2.message, 'fehler'); return null; }); if (x) { await tun(() => api('chatAendern', { chat: c.id, bild: x.id })); meldung(T('Bild gespeichert.')); } }; document.body.appendChild(i); i.click(); } },
		});
	if (!r) return;
	await tun(() => api('chatAendern', { chat: c.id, ...r }));
	Z.chats = await api('chats'); verlaufAktualisieren(); listeZeichnen();
}
// Einladungslink: …/#beitreten=<code>
async function einladungPruefen() {
	const m = location.hash.match(/beitreten=([\w-]+)/); if (!m) return;
	history.replaceState(null, '', '#');
	const r = await tun(() => api('beitreten', { code: m[1] })); if (!r) return;
	Z.chats = await api('chats'); chatOeffnen(r.chat);
}
addEventListener('beforeunload', () => entwurfSpeichern());
window.setInterval(() => { const vl = $('.verlauf'); if (vl && Z.verlauf) $$('.blase .fuss', vl).length; }, 60000);

laden().then(einladungPruefen);

/* 0.1.7: Breite der Chatliste mit der Maus ziehen, Doppelklick = Standard */
document.addEventListener('pointerdown', e => {
	const g = e.target.closest?.('.griff'); if (!g || e.button !== 0) return;
	e.preventDefault(); g.classList.add('an'); g.setPointerCapture?.(e.pointerId);
	const links = g.parentElement, start = e.clientX, breite = links.getBoundingClientRect().width;
	let neu = breite;
	const zieh = x => { neu = Math.round(Math.max(240, Math.min(640, innerWidth - 360, breite + x.clientX - start))); document.documentElement.style.setProperty('--liste', neu + 'px'); };
	const los = () => { g.classList.remove('an'); removeEventListener('pointermove', zieh); removeEventListener('pointerup', los); removeEventListener('pointercancel', los);
		if (neu !== breite) { Z.einst.listeBreite = neu; api('einstellungen', { setzen: { listeBreite: neu } }).catch(() => { }); } };
	addEventListener('pointermove', zieh); addEventListener('pointerup', los); addEventListener('pointercancel', los);
});
document.addEventListener('dblclick', e => {
	if (!e.target.closest?.('.griff')) return;
	document.documentElement.style.setProperty('--liste', '340px'); Z.einst.listeBreite = 340; api('einstellungen', { setzen: { listeBreite: 340 } }).catch(() => { });
});
