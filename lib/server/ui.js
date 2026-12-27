'use strict';
const timer = require('../timer');
/**
 * GLX Chat Server – Schnittstelle der Oberfläche (Browser, Windows, macOS, Android). Nachbau von lib/Ui.php.
 * POST <server>/api  {"m": "<methode>", "p": {...}}  mit Sitzung (+ CSRF) oder App-Passwort (Basic/Bearer, für die Apps).
 * © 2026 GLX Tools – glx-tools.de
 */
const { ChatFehler, jetzt, j, jl, mbs, mblen, hex } = require('./db');
const { DATEI_GRENZE, TEXT_GRENZE } = require('./kern');
const { t: CST, SPRACHEN } = require('./texte');

const s = (p, k, std = '') => {
    const v = p[k] ?? std;
    return typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean' ? String(v) : std;
};
const i = (p, k) => parseInt(p[k] ?? 0, 10) || 0;
const b = (p, k) => !!p[k] && p[k] !== 'false';
const ADMIN = ['besitzer', 'admin'];
const GRUPPE = ['gruppe', 'kanal'];

class Ui {
    /** ctx: { uid, rolle } (Benutzer aus Sitzung oder App-Passwort) */
    constructor(S, ctx, signal = null) {
        this.S = S;
        this.db = S.db;
        this.K = S.kern;
        this.B = S.bot;
        this.signal = signal;
        this.uid = ctx.uid;
        this.ich = `u${ctx.uid}`;
        this.rolle = ctx.rolle || '';
        this.sprache = this.spracheLesen();
    }
    CS(k) {
        return CST(k, this.sprache);
    }

    spracheLesen() {
        let sp = String(this.einst().sprache || '');
        if (!SPRACHEN.includes(sp)) sp = this.db.feld('SELECT sprache FROM benutzer WHERE id=?', [this.uid]) || 'de';
        return SPRACHEN.includes(sp) ? sp : 'de';
    }
    einst() {
        return jl(this.db.wert(`einst_${this.ich}`, '{}'), {});
    }

    /** Mitgliedschaft prüfen → [chat, mitglied] */
    zugriff(chat) {
        const c = this.K.chat(chat);
        const m = c ? this.K.mitglied(chat, this.ich) : null;
        if (!c || !m) throw new ChatFehler(this.CS('kein_zugriff'), 403);
        return [c, m];
    }
    admin(c, m) {
        if (!ADMIN.includes(m.rolle)) throw new ChatFehler(this.CS('nur_admins'), 403);
    }

    async ausfuehren(m, p) {
        const db = this.db,
            K = this.K;
        K.geplanteFaellig();
        switch (m) {
            case 'start':
                return this.start();
            case 'chats':
                return this.chats();
            case 'verlauf':
                return this.verlauf(i(p, 'chat'), i(p, 'vor'), i(p, 'nach'), i(p, 'um'));
            case 'nachrichten': {
                const [c, mg] = this.zugriff(i(p, 'chat'));
                const out = [];
                for (const id of [].concat(p.ids || []).slice(0, 200)) {
                    const n = K.nachricht(parseInt(id, 10) || 0);
                    if (n && n.chat === c.id && this.sichtbar(n, mg)) out.push(this.nachrichtUi(n, c));
                }
                return out;
            }
            case 'senden':
                return this.senden(p);
            case 'bearbeiten': {
                const n = K.nachricht(i(p, 'id'));
                if (!n) throw new ChatFehler(this.CS('nicht_gefunden'), 404);
                const [c] = this.zugriff(n.chat);
                if (n.von !== this.ich || n.geloescht) throw new ChatFehler(this.CS('nur_eigene'), 403);
                const text = s(p, 'text');
                if (text.trim() === '' && n.art === 'text') throw new ChatFehler('text');
                db.tu('UPDATE nachrichten SET text=?, format=?, bearbeitet=? WHERE id=?', [
                    mbs(text, TEXT_GRENZE),
                    s(p, 'format', n.format),
                    jetzt(),
                    n.id,
                ]);
                db.takt(c.id, 'aendern', { id: n.id });
                for (const x of K.mitglieder(c.id))
                    if (x.t[0] === 'b') this.B.nachrichtAnBot(parseInt(x.t.slice(1), 10), c, K.nachricht(n.id), true);
                return this.nachrichtUi(K.nachricht(n.id), c);
            }
            case 'loeschen': {
                const fuerAlle = b(p, 'fuer_alle');
                for (const id of [].concat(p.ids || []).slice(0, 500)) {
                    const n = K.nachricht(parseInt(id, 10) || 0);
                    if (!n) continue;
                    const [c, mg] = this.zugriff(n.chat);
                    const darfAlle = n.von === this.ich || (ADMIN.includes(mg.rolle) && GRUPPE.includes(c.art));
                    if (fuerAlle && darfAlle) {
                        db.tu(
                            "UPDATE nachrichten SET geloescht=?, text='', anhaenge='', markup='', daten='' WHERE id=?",
                            [jetzt(), n.id],
                        );
                        db.tu('DELETE FROM angeheftet WHERE nachricht=?', [n.id]);
                    } else {
                        const k = `aus_${this.ich}_${c.id}`;
                        const aus = jl(db.wert(k, '[]'), []);
                        aus.push(n.id);
                        db.setzeWert(k, j([...new Set(aus.slice(-5000))]));
                    }
                    db.takt(c.id, 'aendern', { id: n.id });
                }
                return true;
            }
            case 'reagieren': {
                const n = K.nachricht(i(p, 'id'));
                if (!n) throw new ChatFehler(this.CS('nicht_gefunden'), 404);
                const [c] = this.zugriff(n.chat);
                const e = mbs(s(p, 'emoji'), 8);
                if (e === '') return false;
                if (db.feld('SELECT 1 FROM reaktionen WHERE nachricht=? AND t=? AND emoji=?', [n.id, this.ich, e]))
                    db.tu('DELETE FROM reaktionen WHERE nachricht=? AND t=? AND emoji=?', [n.id, this.ich, e]);
                else {
                    if (
                        (db.feld('SELECT COUNT(*) FROM reaktionen WHERE nachricht=? AND t=?', [n.id, this.ich]) || 0) >=
                        3
                    )
                        db.tu(
                            'DELETE FROM reaktionen WHERE rowid=(SELECT rowid FROM reaktionen WHERE nachricht=? AND t=? ORDER BY datum LIMIT 1)',
                            [n.id, this.ich],
                        );
                    db.tu('INSERT INTO reaktionen(nachricht,t,emoji,datum) VALUES(?,?,?,?)', [
                        n.id,
                        this.ich,
                        e,
                        jetzt(),
                    ]);
                }
                db.takt(c.id, 'aendern', { id: n.id });
                return this.nachrichtUi(K.nachricht(n.id), c);
            }
            case 'weiterleiten': {
                const ziele = []
                    .concat(p.ziele || [])
                    .slice(0, 30)
                    .map(x => parseInt(x, 10) || 0);
                const ids = []
                    .concat(p.ids || [])
                    .slice(0, 100)
                    .map(x => parseInt(x, 10) || 0)
                    .sort((x, y) => x - y);
                for (const z of ziele) {
                    const [zc, zm] = this.zugriff(z);
                    if (!K.darfSchreiben(zc, zm)) continue;
                    for (const id of ids) {
                        const n = K.nachricht(id);
                        if (!n || n.geloescht) continue;
                        const [c, mg] = this.zugriff(n.chat);
                        if (!this.sichtbar(n, mg) || n.art === 'system') continue;
                        const f = {
                            art: n.art,
                            text: n.text,
                            format: n.format,
                            anhaenge: jl(n.anhaenge, []),
                            daten: jl(n.daten, {}),
                        };
                        if (!b(p, 'ohne_absender'))
                            f.weiter = jl(n.weiter, null) || {
                                von: n.von,
                                name: K.person(n.von).name,
                                datum: n.datum,
                                chat: c.art === 'kanal' ? c.titel : '',
                            };
                        K.senden(z, this.ich, f);
                    }
                }
                return true;
            }
            case 'anheften': {
                const [c, mg] = this.zugriff(i(p, 'chat'));
                if (GRUPPE.includes(c.art)) this.admin(c, mg);
                if (b(p, 'an'))
                    db.tu('INSERT OR IGNORE INTO angeheftet(chat,nachricht,datum) VALUES(?,?,?)', [
                        c.id,
                        i(p, 'id'),
                        jetzt(),
                    ]);
                else db.tu('DELETE FROM angeheftet WHERE chat=? AND nachricht=?', [c.id, i(p, 'id')]);
                db.takt(c.id, 'chat');
                return true;
            }
            case 'gelesen': {
                const [c] = this.zugriff(i(p, 'chat'));
                db.tu('UPDATE mitglieder SET gelesen=MAX(gelesen,?) WHERE chat=? AND t=?', [
                    i(p, 'id'),
                    c.id,
                    this.ich,
                ]);
                db.takt(c.id, 'gelesen', { t: this.ich, id: i(p, 'id') });
                return true;
            }
            case 'ungelesen': {
                const [c] = this.zugriff(i(p, 'chat'));
                const letzte =
                    db.feld('SELECT MAX(id) FROM nachrichten WHERE chat=? AND von<>?', [c.id, this.ich]) || 0;
                db.tu('UPDATE mitglieder SET gelesen=? WHERE chat=? AND t=?', [
                    Math.max(0, letzte - 1),
                    c.id,
                    this.ich,
                ]);
                db.takt(c.id, 'chat', null, this.ich);
                return true;
            }
            case 'tippen': {
                const [c] = this.zugriff(i(p, 'chat'));
                let a = s(p, 'aktion', 'typing');
                if (!['typing', 'record_voice', 'upload_document', 'upload_photo', 'stop'].includes(a)) a = 'typing';
                if (a === 'stop') db.tu('DELETE FROM tippen WHERE chat=? AND t=?', [c.id, this.ich]);
                else
                    db.tu(
                        'INSERT INTO tippen(chat,t,aktion,bis) VALUES(?,?,?,?) ON CONFLICT(chat,t) DO UPDATE SET aktion=excluded.aktion, bis=excluded.bis',
                        [c.id, this.ich, a, jetzt() + 6],
                    );
                db.takt(c.id, 'tippen', { wer: this.ich, name: K.person(this.ich).name, aktion: a });
                return true;
            }
            case 'abstimmen': {
                const n = K.nachricht(i(p, 'id'));
                if (!n || n.art !== 'umfrage') throw new ChatFehler(this.CS('nicht_gefunden'), 404);
                const [c] = this.zugriff(n.chat);
                const d = jl(n.daten, {});
                if (d.zu) return this.nachrichtUi(n, c);
                db.tu('DELETE FROM stimmen WHERE nachricht=? AND t=?', [n.id, this.ich]);
                let opt = [].concat(p.optionen || []).map(x => parseInt(x, 10) || 0);
                if (!d.mehrere) opt = opt.slice(0, 1);
                for (const o of opt)
                    if (o >= 0 && o < [].concat(d.optionen || []).length)
                        db.tu('INSERT OR IGNORE INTO stimmen(nachricht,t,option) VALUES(?,?,?)', [n.id, this.ich, o]);
                for (const x of K.mitglieder(c.id))
                    if (x.t[0] === 'b' && n.von === x.t) {
                        const pp = K.person(this.ich);
                        this.B.update(parseInt(x.t.slice(1), 10), {
                            poll_answer: {
                                poll_id: String(n.id),
                                user: { id: pp.id, is_bot: false, first_name: pp.name, username: pp.username },
                                option_ids: opt,
                            },
                        });
                    }
                db.takt(c.id, 'aendern', { id: n.id });
                return this.nachrichtUi(K.nachricht(n.id), c);
            }
            case 'umfrageSchliessen': {
                const n = K.nachricht(i(p, 'id'));
                if (!n || n.von !== this.ich) throw new ChatFehler(this.CS('nur_eigene'), 403);
                const d = jl(n.daten, {});
                d.zu = true;
                db.tu('UPDATE nachrichten SET daten=? WHERE id=?', [j(d), n.id]);
                db.takt(n.chat, 'aendern', { id: n.id });
                return true;
            }
            case 'knopf': {
                // Inline-Button mit callback_data → Update callback_query an den Bot, der die Nachricht geschickt hat
                const n = K.nachricht(i(p, 'id'));
                if (!n) throw new ChatFehler(this.CS('nicht_gefunden'), 404);
                const [c] = this.zugriff(n.chat);
                if (!n.von || n.von[0] !== 'b') return false;
                const bot = parseInt(n.von.slice(1), 10);
                const id = `cq${hex(8)}`;
                db.tu('INSERT INTO menueaktionen(id,bot,benutzer,chat,datum) VALUES(?,?,?,?,?)', [
                    id,
                    bot,
                    this.uid,
                    c.id,
                    jetzt(),
                ]);
                const pp = K.person(this.ich);
                this.B.update(bot, {
                    callback_query: {
                        id,
                        from: {
                            id: pp.id,
                            is_bot: false,
                            first_name: pp.name,
                            username: pp.username,
                            language_code: pp.sprache,
                        },
                        message: this.B.tgNachricht(n, bot, c),
                        chat_instance: String(c.id),
                        data: s(p, 'data'),
                    },
                });
                const bz = db.eins('SELECT zuletzt FROM bots WHERE id=?', [bot]);
                return { online: (bz?.zuletzt || 0) >= jetzt() - 90 };
            }
            case 'menueSchliessen': {
                const [c] = this.zugriff(i(p, 'chat'));
                for (const t of String(c.schluessel || '').split('|'))
                    if (t[0] === 'b')
                        db.tu('UPDATE menues SET offen=0 WHERE bot=? AND benutzer=?', [
                            parseInt(t.slice(1), 10),
                            this.uid,
                        ]);
                db.tu("UPDATE mitglieder SET tastatur='' WHERE chat=? AND t=?", [c.id, this.ich]);
                db.takt(c.id, 'tastatur', null, this.ich);
                return true;
            }
            case 'menueOeffnen': {
                const [c] = this.zugriff(i(p, 'chat'));
                for (const t of String(c.schluessel || '').split('|'))
                    if (t !== '' && t[0] === 'b') {
                        const bot = parseInt(t.slice(1), 10);
                        const r = db.eins('SELECT menue FROM menues WHERE bot=? AND benutzer=?', [bot, this.uid]);
                        if (!r) continue;
                        if (b(p, 'start')) {
                            // Menü-Button (3 Balken): Menü immer von der Startseite neu beginnen, wie das Startwort
                            const mm = jl(r.menue, {});
                            const seite = String(mm.start || '');
                            if (seite === '' || !mm.pages?.[seite]) continue;
                            db.tu("UPDATE menues SET seite=?, verlauf='[]', offen=1 WHERE bot=? AND benutzer=?", [
                                seite,
                                bot,
                                this.uid,
                            ]);
                            const text = String(mm.pages[seite].text || '');
                            if (text.trim() !== '')
                                K.senden(c.id, `b${bot}`, {
                                    text: this.S.menue.platzhalter(bot, text),
                                    format: this.S.menue.constructor.fmt(mm.pages[seite].parse_mode || ''),
                                });
                        } else db.tu('UPDATE menues SET offen=1 WHERE bot=? AND benutzer=?', [bot, this.uid]);
                    }
                db.takt(c.id, 'tastatur', null, this.ich);
                return true;
            }
            case 'suchen': {
                if (p.q === undefined) return this.suchen(s(p, 'text'), i(p, 'chat'));
                // Personen per E-Mail-Adresse oder genauem Benutzernamen finden
                const q = s(p, 'q').trim().replace(/^@+/, '');
                if (q === '') return [];
                const id = db.feld(
                    "SELECT id FROM benutzer WHERE aktiv=1 AND ((email<>'' AND lower(email)=lower(?)) OR name=? COLLATE NOCASE) LIMIT 1",
                    [q, q],
                );
                return id && `u${id}` !== this.ich ? [K.person(`u${id}`)] : [];
            }
            case 'einladen': {
                if (this.rolle !== 'verwalter') throw new ChatFehler(this.CS('nur_verwalter'), 403);
                const email = s(p, 'email').trim();
                const mehrfach = b(p, 'mehrfach');
                if (!mehrfach && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
                    throw new ChatFehler(this.CS('email_ungueltig'));
                const l = this.S.konten.einladen(mehrfach ? '' : email, this.uid, mehrfach ? 14 : 7, mehrfach);
                return {
                    link: l.link,
                    gesendet: false,
                    fehler: mehrfach ? '' : this.CS('kein_mailversand'),
                    tage: mehrfach ? 14 : 7,
                };
            }
            case 'neuerChat': {
                const t = K.finde(s(p, 'wer'));
                if (!t) throw new ChatFehler(this.CS('nicht_gefunden'), 404);
                if (t[0] === 'b' && !this.B.erlaubt(parseInt(t.slice(1), 10), this.uid))
                    throw new ChatFehler(this.CS('bot_zugriff'), 403);
                const id = K.privat(this.ich, t);
                db.tu('UPDATE mitglieder SET archiv=0 WHERE chat=? AND t=?', [id, this.ich]);
                return { chat: id };
            }
            case 'gespeichert':
                return { chat: K.privat(this.ich, this.ich) };
            case 'gruppeNeu': {
                const mit = [].concat(p.mitglieder || []).map(String);
                return {
                    chat: K.gruppe(
                        s(p, 'art', 'gruppe'),
                        s(p, 'titel'),
                        this.ich,
                        mit,
                        s(p, 'beschreibung'),
                        this.sprache,
                    ),
                };
            }
            case 'chatAendern': {
                const [c, mg] = this.zugriff(i(p, 'chat'));
                if (!GRUPPE.includes(c.art)) throw new ChatFehler('art');
                this.admin(c, mg);
                if (p.titel !== undefined) {
                    const t = mbs(s(p, 'titel'), 120).trim();
                    if (t === '') throw new ChatFehler(this.CS('titel_fehlt'));
                    db.tu('UPDATE chats SET titel=? WHERE id=?', [t, c.id]);
                    K.system(c.id, 'titel', { wer: this.ich, titel: t });
                }
                if (p.beschreibung !== undefined)
                    db.tu('UPDATE chats SET beschreibung=? WHERE id=?', [mbs(s(p, 'beschreibung'), 2000), c.id]);
                if (p.bild !== undefined) {
                    const bi = s(p, 'bild');
                    if (bi === '' || (K.datei(bi) && K.dateiSichtbar(bi, this.ich)))
                        db.tu('UPDATE chats SET bild=? WHERE id=?', [bi, c.id]);
                }
                if (p.einstellungen && typeof p.einstellungen === 'object') {
                    const e = jl(c.einstellungen, {});
                    for (const k of ['nur_admins', 'signatur', 'themen'])
                        if (Object.prototype.hasOwnProperty.call(p.einstellungen, k)) e[k] = !!p.einstellungen[k];
                    db.tu('UPDATE chats SET einstellungen=? WHERE id=?', [j(e), c.id]);
                }
                db.takt(c.id, 'chat');
                return true;
            }
            case 'mitgliedHinzu': {
                const [c, mg] = this.zugriff(i(p, 'chat'));
                if (!GRUPPE.includes(c.art)) throw new ChatFehler('art');
                this.admin(c, mg);
                for (const w of [].concat(p.wer || [])) {
                    const t = K.finde(String(w));
                    if (!t || K.mitglied(c.id, t)) continue;
                    db.tu('INSERT INTO mitglieder(chat,t,rolle,seit,gelesen) VALUES(?,?,?,?,?)', [
                        c.id,
                        t,
                        'mitglied',
                        jetzt(),
                        0,
                    ]);
                    K.system(c.id, 'hinzu', { wer: this.ich, neu: t });
                }
                return true;
            }
            case 'mitgliedEntfernen': {
                const [c, mg] = this.zugriff(i(p, 'chat'));
                this.admin(c, mg);
                const t = s(p, 'wer');
                const ziel = K.mitglied(c.id, t);
                if (!ziel || ziel.rolle === 'besitzer') throw new ChatFehler(this.CS('nicht_gefunden'), 404);
                db.tu('DELETE FROM mitglieder WHERE chat=? AND t=?', [c.id, t]);
                K.system(c.id, 'entfernt', { wer: this.ich, weg: t });
                return true;
            }
            case 'rolle': {
                const [c, mg] = this.zugriff(i(p, 'chat'));
                if (mg.rolle !== 'besitzer') throw new ChatFehler(this.CS('nur_admins'), 403);
                const r = s(p, 'rolle') === 'admin' ? 'admin' : 'mitglied';
                db.tu("UPDATE mitglieder SET rolle=? WHERE chat=? AND t=? AND rolle<>'besitzer'", [
                    r,
                    c.id,
                    s(p, 'wer'),
                ]);
                db.takt(c.id, 'chat');
                return true;
            }
            case 'verlassen': {
                const [c, mg] = this.zugriff(i(p, 'chat'));
                if (!GRUPPE.includes(c.art)) throw new ChatFehler('art');
                db.tu('DELETE FROM mitglieder WHERE chat=? AND t=?', [c.id, this.ich]);
                if (mg.rolle === 'besitzer') {
                    const neu = db.feld(
                        "SELECT t FROM mitglieder WHERE chat=? AND t LIKE 'u%' ORDER BY rolle='admin' DESC, seit LIMIT 1",
                        [c.id],
                    );
                    if (neu) db.tu("UPDATE mitglieder SET rolle='besitzer' WHERE chat=? AND t=?", [c.id, neu]);
                    else {
                        db.tu('DELETE FROM chats WHERE id=?', [c.id]);
                        return true;
                    }
                }
                K.system(c.id, 'verlassen', { wer: this.ich });
                return true;
            }
            case 'chatLoeschen': {
                const [c, mg] = this.zugriff(i(p, 'chat'));
                if (GRUPPE.includes(c.art) && mg.rolle === 'besitzer' && b(p, 'fuer_alle')) {
                    db.tu('DELETE FROM chats WHERE id=?', [c.id]);
                    db.takt(c.id, 'weg');
                    return true;
                }
                const letzte = db.feld('SELECT MAX(id) FROM nachrichten WHERE chat=?', [c.id]) || 0;
                db.tu('UPDATE mitglieder SET geleert=?, gelesen=?, archiv=1 WHERE chat=? AND t=?', [
                    letzte,
                    letzte,
                    c.id,
                    this.ich,
                ]);
                if (GRUPPE.includes(c.art)) {
                    db.tu('DELETE FROM mitglieder WHERE chat=? AND t=?', [c.id, this.ich]);
                    K.system(c.id, 'verlassen', { wer: this.ich });
                }
                db.takt(c.id, 'chat', null, this.ich);
                return true;
            }
            case 'verlaufLeeren': {
                const [c] = this.zugriff(i(p, 'chat'));
                const letzte = db.feld('SELECT MAX(id) FROM nachrichten WHERE chat=?', [c.id]) || 0;
                db.tu('UPDATE mitglieder SET geleert=?, gelesen=MAX(gelesen,?) WHERE chat=? AND t=?', [
                    letzte,
                    letzte,
                    c.id,
                    this.ich,
                ]);
                db.takt(c.id, 'chat', null, this.ich);
                return true;
            }
            case 'schalter': {
                const [c] = this.zugriff(i(p, 'chat'));
                const k = s(p, 'k');
                if (!['stumm', 'archiv', 'oben'].includes(k)) throw new ChatFehler('k');
                db.tu(`UPDATE mitglieder SET ${k}=? WHERE chat=? AND t=?`, [
                    k === 'oben' && b(p, 'an') ? jetzt() : b(p, 'an') ? 1 : 0,
                    c.id,
                    this.ich,
                ]);
                db.takt(c.id, 'chat', null, this.ich);
                return true;
            }
            case 'entwurf': {
                const [c] = this.zugriff(i(p, 'chat'));
                db.tu('UPDATE mitglieder SET entwurf=? WHERE chat=? AND t=?', [
                    mbs(s(p, 'text'), 4000),
                    c.id,
                    this.ich,
                ]);
                return true;
            }
            case 'beitreten': {
                const c = db.eins('SELECT * FROM chats WHERE einladung=?', [s(p, 'code')]);
                if (!c) throw new ChatFehler(this.CS('nicht_gefunden'), 404);
                if (!K.mitglied(c.id, this.ich)) {
                    db.tu('INSERT INTO mitglieder(chat,t,rolle,seit) VALUES(?,?,?,?)', [
                        c.id,
                        this.ich,
                        'mitglied',
                        jetzt(),
                    ]);
                    K.system(c.id, 'beigetreten', { wer: this.ich });
                }
                return { chat: c.id };
            }
            case 'medien': {
                const [c, mg] = this.zugriff(i(p, 'chat'));
                const art = s(p, 'art');
                const arten =
                    art === 'dateien'
                        ? "('datei','audio','sprache')"
                        : art === 'links'
                          ? "('text')"
                          : "('foto','video','animation')";
                return db
                    .alle(
                        `SELECT * FROM nachrichten WHERE chat=? AND geloescht=0 AND id>? AND art IN ${arten}${art === 'links' ? " AND text LIKE '%http%'" : ''} ORDER BY id DESC LIMIT 300`,
                        [c.id, mg.geleert],
                    )
                    .filter(n => this.sichtbar(n, mg))
                    .map(n => this.nachrichtUi(n, c));
            }
            case 'export':
                return this.export(i(p, 'chat'));
            // ----- Bots
            case 'bots':
                return this.bots();
            case 'botNeu': {
                const r = this.B.anlegen(this.uid, s(p, 'name'), s(p, 'username'), s(p, 'beschreibung'), this.sprache);
                K.privat(this.ich, `b${r.id}`);
                return {
                    bot: this.B.fuerUi(db.eins('SELECT * FROM bots WHERE id=?', [r.id])),
                    schluessel: r.schluessel,
                };
            }
            case 'botAendern': {
                const bo = this.meinBot(i(p, 'id'));
                if (p.name !== undefined) {
                    const n = mbs(s(p, 'name'), 64).trim();
                    if (n !== '') db.tu('UPDATE bots SET name=? WHERE id=?', [n, bo.id]);
                }
                if (p.beschreibung !== undefined)
                    db.tu('UPDATE bots SET beschreibung=? WHERE id=?', [mbs(s(p, 'beschreibung'), 500), bo.id]);
                if (p.erlaubt !== undefined) {
                    const e =
                        p.erlaubt === 'alle'
                            ? 'alle'
                            : []
                                  .concat(p.erlaubt || [])
                                  .map(String)
                                  .filter(Boolean);
                    db.tu('UPDATE bots SET erlaubt=? WHERE id=?', [j(e), bo.id]);
                }
                if (p.aktiv !== undefined) db.tu('UPDATE bots SET aktiv=? WHERE id=?', [b(p, 'aktiv') ? 1 : 0, bo.id]);
                if (p.bild !== undefined) {
                    const f = s(p, 'bild');
                    if (f === '' || K.datei(f)) db.tu('UPDATE bots SET bild=? WHERE id=?', [f, bo.id]);
                }
                return this.B.fuerUi(db.eins('SELECT * FROM bots WHERE id=?', [bo.id]));
            }
            case 'botSchluessel': {
                const bo = this.meinBot(i(p, 'id'));
                return { schluessel: this.B.neuerSchluessel(bo.id) };
            }
            case 'botSchluesselLesen': {
                const bo = this.meinBot(i(p, 'id'));
                return { schluessel: this.B.schluesselLesen(bo) };
            }
            case 'botLoeschen': {
                const bo = this.meinBot(i(p, 'id'));
                db.tu('DELETE FROM bots WHERE id=?', [bo.id]);
                db.tu('DELETE FROM updates WHERE bot=?', [bo.id]);
                db.tu('DELETE FROM menues WHERE bot=?', [bo.id]);
                db.tu('DELETE FROM mitglieder WHERE t=?', [`b${bo.id}`]);
                return true;
            }
            case 'botMenue': {
                const bo = db.eins('SELECT * FROM bots WHERE id=?', [i(p, 'id')]);
                if (!bo || !this.B.erlaubt(bo.id, this.uid)) throw new ChatFehler(this.CS('bot_zugriff'), 403);
                const r = db.eins('SELECT menue FROM menues WHERE bot=? AND benutzer=?', [bo.id, this.uid]);
                return r ? jl(r.menue, null) : null;
            }
            // ----- Einstellungen und Push
            case 'einstellungen': {
                const e = this.einst();
                if (p.setzen && typeof p.setzen === 'object') {
                    for (const [k, v] of Object.entries(p.setzen))
                        if (
                            [
                                'sprache',
                                'schrift',
                                'enter',
                                'blasen',
                                'kompakt',
                                'vorschau',
                                'ton',
                                'emoji_zuletzt',
                                'zeit24',
                                'breite',
                                'listeBreite',
                                'hintergrund',
                                'animationen',
                                'ordner',
                            ].includes(k)
                        )
                            e[k] = v;
                    db.setzeWert(`einst_${this.ich}`, j(e));
                }
                return Object.keys(e).length ? e : {};
            }
            case 'push':
                return this.pushListe();
            case 'pushNtfy': {
                const topic = s(p, 'topic').replace(/[^A-Za-z0-9_-]/g, '') || `glxchat_${hex(16)}`;
                const server = (s(p, 'server') || this.S.push.server()).replace(/\/+$/, '');
                if (!/^https?:\/\//i.test(server)) throw new ChatFehler('server');
                db.tu("DELETE FROM push WHERE benutzer=? AND art='ntfy' AND daten LIKE ?", [
                    this.uid,
                    `%"topic":"${topic}"%`,
                ]);
                db.tu('INSERT INTO push(benutzer,art,daten,erstellt) VALUES(?,?,?,?)', [
                    this.uid,
                    'ntfy',
                    j({
                        server,
                        topic,
                        token: s(p, 'token'),
                        ohne_inhalt: p.ohne_inhalt === undefined || b(p, 'ohne_inhalt'),
                        name: mbs(s(p, 'name'), 60),
                    }),
                    jetzt(),
                ]);
                return this.pushListe();
            }
            case 'pushTest': {
                const z = db.eins('SELECT * FROM push WHERE id=? AND benutzer=?', [i(p, 'id'), this.uid]);
                if (!z) throw new ChatFehler(this.CS('nicht_gefunden'), 404);
                const d = jl(z.daten, {});
                return this.S.push.ntfy(
                    String(d.server),
                    String(d.topic),
                    String(d.token || ''),
                    'GLX Chat',
                    this.CS('ntfy_test'),
                    this.S.basis() ? `${this.S.basis()}/` : '',
                );
            }
            case 'pushLoeschen':
                db.tu('DELETE FROM push WHERE id=? AND benutzer=?', [i(p, 'id'), this.uid]);
                return this.pushListe();
            // ---------------- Melden, Blockieren, Konto löschen (App Store, Gordon 27.12.2026)
            case 'melden':
                return this.melden(p);
            case 'blockieren': {
                const wer = s(p, 'wer');
                if (!/^u\d+$/.test(wer) || wer === this.ich) throw new ChatFehler('wer');
                if (b(p, 'an'))
                    db.tu('INSERT OR REPLACE INTO blockiert(wer,an,datum) VALUES(?,?,?)', [this.ich, wer, jetzt()]);
                else db.tu('DELETE FROM blockiert WHERE wer=? AND an=?', [this.ich, wer]);
                return { ok: true };
            }
            case 'blockiert':
                return db
                    .alle('SELECT an FROM blockiert WHERE wer=? ORDER BY datum DESC', [this.ich])
                    .map(r => ({ t: r.an, ...(K.person(r.an) || {}) }));
            case 'kontoLoeschen': {
                const wort = s(p, 'wort').trim().toUpperCase();
                if (
                    ![
                        'LÖSCHEN',
                        'LOESCHEN',
                        'DELETE',
                        'SUPPRIMER',
                        'ELIMINA',
                        'ELIMINAR',
                        'VERWIJDEREN',
                        'USUŃ',
                        'УДАЛИТЬ',
                        'ВИДАЛИТИ',
                        '删除',
                        'EXCLUIR',
                    ].includes(wort)
                )
                    throw new ChatFehler(this.CS('konto_wort'));
                if (
                    this.rolle === 'verwalter' &&
                    (db.feld("SELECT COUNT(*) FROM benutzer WHERE rolle='verwalter' AND aktiv=1") || 0) < 2
                )
                    throw new ChatFehler(this.CS('konto_letzter_verwalter'));
                this.kontoEntfernen(this.uid);
                return { ok: true, geloescht: true };
            }
            case 'meldungen': {
                if (this.rolle !== 'verwalter') throw new ChatFehler(this.CS('nur_verwalter'), 403);
                return db
                    .alle("SELECT * FROM meldungen ORDER BY (status='offen') DESC, id DESC LIMIT 200")
                    .map(r => this.meldungUi(r));
            }
            case 'meldungTun': {
                if (this.rolle !== 'verwalter') throw new ChatFehler(this.CS('nur_verwalter'), 403);
                const r = db.eins('SELECT * FROM meldungen WHERE id=?', [i(p, 'id')]);
                if (!r) throw new ChatFehler('id', 404);
                const aktion = s(p, 'aktion');
                const uid = parseInt(String(r.ziel).slice(1), 10) || 0;
                if (aktion === 'sperren') {
                    if (uid === this.uid) throw new ChatFehler(this.CS('nicht_selbst'));
                    db.tu("UPDATE benutzer SET aktiv=0 WHERE id=? AND rolle<>'geloescht'", [uid]);
                    db.tu('DELETE FROM sitzungen WHERE benutzer=?', [uid]);
                    db.tu('UPDATE meldungen SET status=?, erledigt=? WHERE ziel=? AND status=?', [
                        'gesperrt',
                        jetzt(),
                        r.ziel,
                        'offen',
                    ]);
                } else if (aktion === 'entsperren') {
                    db.tu("UPDATE benutzer SET aktiv=1 WHERE id=? AND rolle<>'geloescht'", [uid]);
                    db.tu('UPDATE meldungen SET status=?, erledigt=? WHERE id=?', ['entsperrt', jetzt(), r.id]);
                } else if (aktion === 'verwerfen') {
                    db.tu('UPDATE meldungen SET status=?, erledigt=? WHERE id=?', ['verworfen', jetzt(), r.id]);
                } else throw new ChatFehler('aktion');
                this.S.ereignis?.('meldungen', { offen: this.offeneMeldungen() });
                return this.meldungUi(db.eins('SELECT * FROM meldungen WHERE id=?', [r.id]));
            }
            case 'verwaltung': {
                if (this.rolle !== 'verwalter') throw new ChatFehler(this.CS('nur_admins'), 403);
                if (p.ntfy_server !== undefined) {
                    const sv = s(p, 'ntfy_server').replace(/\/+$/, '');
                    if (sv !== '' && !/^https?:\/\//i.test(sv)) throw new ChatFehler('server');
                    db.setzeWert('ntfy_server', sv || require('./push').STANDARD_SERVER);
                }
                return {
                    ntfy_server: this.S.push.server(),
                    bots: db.feld('SELECT COUNT(*) FROM bots') || 0,
                    chats: db.feld('SELECT COUNT(*) FROM chats') || 0,
                    nachrichten: db.feld('SELECT COUNT(*) FROM nachrichten') || 0,
                    speicher: db.feld('SELECT COALESCE(SUM(groesse),0) FROM dateien') || 0,
                };
            }
            case 'warten':
                return this.warten(i(p, 'seit'), i(p, 'chat'), Math.min(25, Math.max(0, i(p, 'sekunden'))));
        }
        throw new ChatFehler(`Methode ${m}`, 404);
    }

    meinBot(id) {
        const bo = this.db.eins('SELECT * FROM bots WHERE id=?', [id]);
        if (!bo || (bo.besitzer !== this.uid && this.rolle !== 'verwalter'))
            throw new ChatFehler(this.CS('nicht_gefunden'), 404);
        return bo;
    }

    /* ------------------------------------------------------------ Lesen */

    offeneMeldungen() {
        return this.db.feld("SELECT COUNT(*) FROM meldungen WHERE status='offen'") || 0;
    }
    meldungUi(r) {
        const name = t => {
            const pe = this.K.person(t) || {};
            const be =
                this.db.eins('SELECT name, aktiv, rolle FROM benutzer WHERE id=?', [
                    parseInt(String(t).slice(1), 10) || 0,
                ]) || {};
            return {
                t,
                name: pe.name || be.name || t,
                kennung: be.name || '',
                aktiv: !!be.aktiv,
                geloescht: be.rolle === 'geloescht',
            };
        };
        return {
            id: r.id,
            von: name(r.von),
            ziel: name(r.ziel),
            chat: r.chat,
            nachricht: r.nachricht,
            text: r.text,
            grund: r.grund,
            datum: r.datum,
            status: r.status,
            erledigt: r.erledigt,
        };
    }

    /** Person (oder Nachricht) melden. Grund ist Pflicht. Geht an alle Verwalter dieses Servers: Chat-Hinweis, Datenpunkt, E-Mail (über ioBroker). */
    melden(p) {
        const db = this.db,
            K = this.K;
        const grund = s(p, 'grund').trim();
        if (mblen(grund) < 3) throw new ChatFehler(this.CS('grund_fehlt'));
        let ziel = s(p, 'ziel'),
            chat = 0,
            text = '',
            nid = i(p, 'nachricht');
        if (nid) {
            const n = K.nachricht(nid);
            if (!n) throw new ChatFehler('nachricht', 404);
            const [c, mg] = this.zugriff(n.chat);
            if (!this.sichtbar(n, mg)) throw new ChatFehler('nachricht', 404);
            ziel = n.von;
            chat = c.id;
            text = mbs(String(n.text || ''), 2000);
        }
        if (!/^u\d+$/.test(ziel) || ziel === this.ich) throw new ChatFehler(this.CS('melden_ziel'));
        if ((db.feld('SELECT COUNT(*) FROM meldungen WHERE von=? AND datum>?', [this.ich, jetzt() - 3600]) || 0) >= 10)
            throw new ChatFehler(this.CS('zu_viele'), 429);
        db.tu('INSERT INTO meldungen(von,ziel,chat,nachricht,text,grund,datum) VALUES(?,?,?,?,?,?,?)', [
            this.ich,
            ziel,
            chat,
            nid,
            text,
            mbs(grund, 1000),
            jetzt(),
        ]);
        const id = db.feld('SELECT MAX(id) FROM meldungen');
        const m = this.meldungUi(db.eins('SELECT * FROM meldungen WHERE id=?', [id]));
        // Hinweis in „Gespeichert“ jedes Verwalters, damit es im Chat sofort auffällt
        for (const v of db.alle("SELECT id, sprache FROM benutzer WHERE rolle='verwalter' AND aktiv=1")) {
            const sp = SPRACHEN.includes(v.sprache) ? v.sprache : 'de';
            const zeilen = [
                `🚩 ${CST('meldung_titel', sp)}`,
                `${CST('meldung_von', sp)}: ${m.von.name} (@${m.von.kennung})`,
                `${CST('meldung_ziel', sp)}: ${m.ziel.name} (@${m.ziel.kennung})`,
                `${CST('meldung_grund', sp)}: ${m.grund}`,
            ];
            if (m.text) zeilen.push(`${CST('meldung_nachricht', sp)}: „${mbs(m.text, 500)}“`);
            zeilen.push(CST('meldung_hinweis', sp));
            try {
                K.senden(K.privat(`u${v.id}`, `u${v.id}`), `u${v.id}`, { art: 'text', text: zeilen.join('\n') });
            } catch (e) {
                this.S.log?.warn?.(`Meldung: ${e.message}`);
            }
        }
        this.S.ereignis?.('meldung', { ...m, offen: this.offeneMeldungen() });
        return { ok: true };
    }

    /** Konto selbst löschen: Daten weg, Name frei, Nachrichten bleiben anonym im Verlauf der anderen */
    kontoEntfernen(uid) {
        const db = this.db;
        db.tu(
            "UPDATE benutzer SET name=?, anzeige=?, email='', bild='', aktiv=0, rolle='geloescht', hash='!' WHERE id=?",
            [`geloescht_${uid}_${jetzt()}`, this.CS('konto_geloescht_name'), uid],
        );
        for (const sql of [
            'DELETE FROM sitzungen WHERE benutzer=?',
            'DELETE FROM apppw WHERE benutzer=?',
            'DELETE FROM push WHERE benutzer=?',
        ])
            db.tu(sql, [uid]);
        db.tu('DELETE FROM blockiert WHERE wer=? OR an=?', [`u${uid}`, `u${uid}`]);
        db.tu('DELETE FROM werte WHERE k=?', [`einst_u${uid}`]);
        db.tu("DELETE FROM mitglieder WHERE t=? AND chat IN (SELECT id FROM chats WHERE art IN ('gruppe','kanal'))", [
            `u${uid}`,
        ]);
        this.S.ereignis?.('kontoGeloescht', { id: uid });
    }

    start() {
        const ich = this.K.person(this.ich);
        return {
            ich: { ...ich, rolle: this.rolle },
            einstellungen: this.einst(),
            sprache: this.sprache,
            benutzer: this.K.benutzerListe(),
            chats: this.chats(),
            bots: this.bots(),
            takt: this.db.feld('SELECT COALESCE(MAX(id),0) FROM takt') || 0,
            version: this.S.version,
            gesperrt: false,
            blockiert: this.db.alle('SELECT an FROM blockiert WHERE wer=?', [this.ich]).map(r => r.an),
            meldungen: this.rolle === 'verwalter' ? this.offeneMeldungen() : 0,
            kontoLoeschen: true,
            ntfy_server: this.S.push.server(),
            grenze: DATEI_GRENZE,
            gespeichert: this.K.privat(this.ich, this.ich),
        };
    }

    bots() {
        const out = [];
        for (const bo of this.db.alle('SELECT * FROM bots ORDER BY name COLLATE NOCASE')) {
            const mein = bo.besitzer === this.uid;
            if (!mein && !this.B.erlaubt(bo.id, this.uid)) continue;
            const x = this.B.fuerUi(bo);
            x.mein = mein;
            if (!mein) {
                delete x.anfang;
                delete x.erlaubt;
                delete x.kopierbar;
            }
            out.push(x);
        }
        return out;
    }

    sichtbar(n, mg) {
        if (n.id <= mg.geleert) return false;
        if (n.nur !== '' && n.nur !== mg.t) return false;
        if (n.geplant > jetzt() && n.von !== mg.t) return false;
        return true;
    }

    ausgeblendet(chat) {
        return new Set(jl(this.db.wert(`aus_${this.ich}_${chat}`, '[]'), []));
    }

    chatUi(c, mg) {
        const db = this.db,
            K = this.K;
        const out = {
            id: c.id,
            art: c.art,
            titel: c.titel,
            beschreibung: c.beschreibung,
            bild: c.bild !== '' ? `${this.S.pfad}/datei/${c.bild}` : '',
            stumm: !!mg.stumm,
            archiv: !!mg.archiv,
            oben: mg.oben,
            rolle: mg.rolle,
            letzte: c.letzte,
            entwurf: mg.entwurf,
            einstellungen: jl(c.einstellungen, {}),
            gelesen: mg.gelesen,
        };
        if (['privat', 'bot'].includes(c.art)) {
            for (const t of String(c.schluessel || '').split('|'))
                if (t !== this.ich) {
                    const p = K.person(t);
                    out.partner = p;
                    out.titel = p.name;
                    out.bild = p.bild;
                }
        }
        if (c.art === 'gespeichert') out.titel = '';
        if (GRUPPE.includes(c.art)) {
            out.mitglieder = db.feld('SELECT COUNT(*) FROM mitglieder WHERE chat=?', [c.id]) || 0;
            if (ADMIN.includes(mg.rolle)) out.einladung = c.einladung;
        }
        const aus = this.ausgeblendet(c.id);
        let letzte = null;
        for (const n of db.alle(
            "SELECT * FROM nachrichten WHERE chat=? AND id>? AND (nur='' OR nur=?) AND (geplant<=? OR von=?) ORDER BY id DESC LIMIT 8",
            [c.id, mg.geleert, this.ich, jetzt(), this.ich],
        )) {
            if (aus.has(n.id)) continue;
            letzte = n;
            break;
        }
        if (letzte) {
            out.vorschau = {
                id: letzte.id,
                von: letzte.von === this.ich ? 'ich' : letzte.von === 'sys' ? '' : K.person(letzte.von).name,
                text: letzte.geloescht ? '' : this.S.push.vorschau(letzte, false),
                art: letzte.art,
                datum: letzte.datum,
                geloescht: !!letzte.geloescht,
                daten: letzte.art === 'system' ? jl(letzte.daten, {}) : null,
                eigen: letzte.von === this.ich,
                gelesen:
                    letzte.von === this.ich &&
                    !!db.feld('SELECT 1 FROM mitglieder WHERE chat=? AND t<>? AND gelesen>=?', [
                        c.id,
                        this.ich,
                        letzte.id,
                    ]),
            };
        }
        out.ungelesen =
            db.feld(
                "SELECT COUNT(*) FROM nachrichten WHERE chat=? AND id>? AND id>? AND von<>? AND von<>'sys' AND geloescht=0 AND (nur='' OR nur=?) AND geplant<=?",
                [c.id, mg.gelesen, mg.geleert, this.ich, this.ich, jetzt()],
            ) || 0;
        out.erwaehnt =
            out.ungelesen > 0 &&
            !!db.feld('SELECT 1 FROM nachrichten WHERE chat=? AND id>? AND text LIKE ? LIMIT 1', [
                c.id,
                mg.gelesen,
                `%@${K.person(this.ich).username}%`,
            ]);
        out.tippen = db
            .alle('SELECT t, aktion FROM tippen WHERE chat=? AND bis>? AND t<>?', [c.id, jetzt(), this.ich])
            .map(r => ({ name: K.person(r.t).name, aktion: r.aktion }));
        return out;
    }

    chats() {
        const out = [];
        for (const b of this.db.alle('SELECT id FROM bots WHERE aktiv=1'))
            if (this.B.erlaubt(b.id, this.uid)) this.S.kern.privat(this.ich, `b${b.id}`);
        for (const r of this.db.alle(
            'SELECT c.*, m.t AS m_t, m.rolle AS m_rolle, m.seit AS m_seit, m.gelesen AS m_gelesen, m.stumm AS m_stumm, m.archiv AS m_archiv, m.oben AS m_oben, m.entwurf AS m_entwurf, m.tastatur AS m_tastatur, m.geleert AS m_geleert FROM chats c JOIN mitglieder m ON m.chat=c.id AND m.t=? ORDER BY c.letzte DESC LIMIT 1000',
            [this.ich],
        )) {
            const mg = {};
            for (const [k, v] of Object.entries(r)) if (k.startsWith('m_')) mg[k.slice(2)] = v;
            const x = this.chatUi(r, mg);
            if (r.art === 'bot' && !x.vorschau && !x.entwurf) x.leer = true;
            out.push(x);
        }
        return out;
    }

    nachrichtUi(n, c) {
        const db = this.db,
            K = this.K;
        const id = n.id;
        const o = {
            id,
            chat: n.chat,
            von: n.von,
            datum: n.datum,
            art: n.art,
            text: n.text,
            format: n.format,
            bearbeitet: n.bearbeitet,
            geloescht: !!n.geloescht,
            leise: !!n.leise,
            geplant: n.geplant,
            gruppe: n.gruppe,
            eigen: n.von === this.ich,
        };
        if (n.von !== 'sys') {
            const p = K.person(n.von);
            o.person = { name: p.name, bild: p.bild, farbe: p.farbe, bot: p.bot, username: p.username };
        }
        if (c.art === 'kanal' && !jl(c.einstellungen, {}).signatur)
            o.person = {
                name: c.titel,
                bild: c.bild !== '' ? `${this.S.pfad}/datei/${c.bild}` : '',
                farbe: '',
                bot: false,
                kanal: true,
            };
        let a;
        if (n.antwort && (a = K.nachricht(n.antwort)))
            o.antwort = {
                id: a.id,
                name: a.von === 'sys' ? '' : K.person(a.von).name,
                text: a.geloescht ? '' : this.S.push.vorschau(a, false),
                art: a.art,
                geloescht: !!a.geloescht,
            };
        if (n.weiter !== '') o.weiter = jl(n.weiter, null);
        o.anhaenge = jl(n.anhaenge, []).map(x => ({ ...x, url: `${this.S.pfad}/datei/${x.id}` }));
        o.daten = jl(n.daten, null);
        if (n.art === 'system' && o.daten && typeof o.daten === 'object') {
            for (const [k, z] of [
                ['wer', 'wer_name'],
                ['neu', 'ziel_name'],
                ['weg', 'ziel_name'],
                ['bot', 'bot_name'],
            ])
                if (o.daten[k] && typeof o.daten[k] === 'string')
                    o.daten[z] = o.daten[k] === this.ich ? this.CS('du') : K.person(o.daten[k]).name;
        }
        o.markup = jl(n.markup, null);
        o.reaktionen = db
            .alle(
                'SELECT emoji, COUNT(*) AS anzahl, MAX(t=?) AS ich, GROUP_CONCAT(t) AS wer FROM reaktionen WHERE nachricht=? GROUP BY emoji ORDER BY MIN(datum)',
                [this.ich, id],
            )
            .map(r => ({
                emoji: r.emoji,
                anzahl: r.anzahl,
                ich: !!r.ich,
                wer: String(r.wer || '')
                    .split(',')
                    .slice(0, 20)
                    .map(t => K.person(t).name),
            }));
        if (n.art === 'umfrage') {
            const d = o.daten || {};
            if (d.zu) {
                d.geschlossen = true;
                o.daten = d;
            }
            const st = {};
            const meine = [];
            for (const r of db.alle(
                'SELECT option, COUNT(*) AS z, MAX(t=?) AS ich FROM stimmen WHERE nachricht=? GROUP BY option',
                [this.ich, id],
            )) {
                st[r.option] = r.z;
                if (r.ich) meine.push(r.option);
            }
            o.umfrage = {
                stimmen: st,
                meine,
                gesamt: db.feld('SELECT COUNT(DISTINCT t) FROM stimmen WHERE nachricht=?', [id]) || 0,
            };
        }
        if (o.eigen && c.art !== 'gespeichert')
            o.gelesen = !!db.feld('SELECT 1 FROM mitglieder WHERE chat=? AND t<>? AND gelesen>=? LIMIT 1', [
                c.id,
                this.ich,
                id,
            ]);
        o.angeheftet = !!db.feld('SELECT 1 FROM angeheftet WHERE chat=? AND nachricht=?', [c.id, id]);
        return o;
    }

    verlauf(chat, vor, nach, um) {
        const db = this.db,
            K = this.K;
        const [c, mg] = this.zugriff(chat);
        const aus = this.ausgeblendet(chat);
        const w = ['chat=?', 'id>?', "(nur='' OR nur=?)", '(geplant<=? OR von=?)'];
        const a = [chat, mg.geleert, this.ich, jetzt(), this.ich];
        let ord = 'DESC';
        if (um) vor = um + 40;
        if (vor) {
            w.push('id<?');
            a.push(vor);
        }
        if (nach) {
            w.push('id>?');
            a.push(nach);
            ord = 'ASC';
        }
        let liste = db.alle(
            `SELECT * FROM nachrichten WHERE ${w.join(' AND ')} ORDER BY id ${ord} LIMIT ${um ? 120 : 60}`,
            a,
        );
        const anzahl = liste.length;
        if (ord === 'DESC') liste = liste.reverse();
        const out = liste.filter(n => !aus.has(n.id)).map(n => this.nachrichtUi(n, c));
        const info = this.chatUi(c, mg);
        info.schreiben = K.darfSchreiben(c, mg);
        info.pins = [];
        for (const r of db.alle('SELECT nachricht FROM angeheftet WHERE chat=? ORDER BY datum DESC LIMIT 20', [chat])) {
            const n = K.nachricht(r.nachricht);
            if (n && !n.geloescht) info.pins.push({ id: n.id, text: this.S.push.vorschau(n) });
        }
        if (GRUPPE.includes(c.art)) info.liste = K.mitglieder(chat).map(m => ({ ...K.person(m.t), rolle: m.rolle }));
        info.anderegelesen =
            db.feld('SELECT COALESCE(MAX(gelesen),0) FROM mitglieder WHERE chat=? AND t<>?', [chat, this.ich]) || 0;
        if (c.art === 'bot') {
            for (const t of String(c.schluessel || '').split('|'))
                if (t[0] === 'b') {
                    const bot = parseInt(t.slice(1), 10);
                    info.tastatur = this.S.menue.tastaturFuer(bot, this.uid, mg);
                    info.hat_menue = !!db.feld('SELECT 1 FROM menues WHERE bot=? AND benutzer=?', [bot, this.uid]);
                    const bo = db.eins('SELECT befehle, zuletzt, beschreibung FROM bots WHERE id=?', [bot]);
                    info.befehle = jl(String(bo?.befehle ?? '[]'), []);
                    info.bot_online = (bo?.zuletzt || 0) >= jetzt() - 90;
                    info.bot_zuletzt = bo?.zuletzt || 0;
                    info.bot_programme = this.S.bot.programme(bot);
                    info.bot_beschreibung = String(bo?.beschreibung ?? '');
                }
        } else if (mg.tastatur !== '') info.tastatur = { menue: false, ...jl(mg.tastatur, {}) };
        return { chat: info, nachrichten: out, mehr: anzahl >= 60 };
    }

    senden(p) {
        const db = this.db,
            K = this.K;
        let [c, mg] = this.zugriff(i(p, 'chat'));
        if (!K.darfSchreiben(c, mg)) throw new ChatFehler(this.CS('nur_admins'), 403);
        if (c.art === 'privat') {
            // Wer mich blockiert hat, bekommt nichts mehr von mir
            const andere = String(c.schluessel || '')
                .split('|')
                .find(t => t !== this.ich);
            if (andere && db.feld('SELECT 1 FROM blockiert WHERE wer=? AND an=?', [andere, this.ich]))
                throw new ChatFehler(this.CS('blockiert_von'), 403);
        }
        if (c.art === 'bot') {
            for (const t of String(c.schluessel || '').split('|'))
                if (t[0] === 'b' && !this.B.erlaubt(parseInt(t.slice(1), 10), this.uid))
                    throw new ChatFehler(this.CS('bot_zugriff'), 403);
        }
        const art = s(p, 'art', 'text');
        const f = {
            art,
            text: s(p, 'text'),
            format: ['markdown', 'html'].includes(s(p, 'format')) ? s(p, 'format') : '',
            leise: b(p, 'leise'),
        };
        let a;
        if (i(p, 'antwort') && (a = K.nachricht(i(p, 'antwort'))) && a.chat === c.id) f.antwort = a.id;
        if (i(p, 'geplant') > jetzt() + 30) f.geplant = i(p, 'geplant');
        const anh = [];
        for (const id of [].concat(p.anhaenge || []).slice(0, 10)) {
            const d = typeof id === 'string' && /^[a-f0-9]{24}$/.test(id) ? K.datei(id) : null;
            if (d && K.dateiSichtbar(id, this.ich)) anh.push(d);
        }
        const daten = p.daten && typeof p.daten === 'object' ? p.daten : {};
        switch (art) {
            case 'text':
                if (f.text.trim() === '' && !anh.length) throw new ChatFehler('text');
                break;
            case 'ort':
                f.daten = {
                    lat: Number(daten.lat) || 0,
                    lon: Number(daten.lon) || 0,
                    ...(daten.titel
                        ? { titel: mbs(String(daten.titel), 200), adresse: mbs(String(daten.adresse || ''), 300) }
                        : {}),
                };
                break;
            case 'kontakt':
                f.daten = {
                    vorname: mbs(String(daten.vorname || ''), 100),
                    nachname: mbs(String(daten.nachname || ''), 100),
                    telefon: mbs(String(daten.telefon || ''), 40),
                    email: mbs(String(daten.email || ''), 120),
                };
                break;
            case 'umfrage': {
                const opt = []
                    .concat(daten.optionen || [])
                    .map(x => mbs(String(x), 200).trim())
                    .filter(x => x !== '');
                if (opt.length < 2 || String(daten.frage || '').trim() === '') throw new ChatFehler('umfrage');
                f.daten = {
                    frage: mbs(String(daten.frage), 300),
                    optionen: opt.slice(0, 12),
                    anonym: !!daten.anonym,
                    mehrere: !!daten.mehrere,
                };
                break;
            }
            case 'sprache':
                if (anh.length)
                    f.daten = {
                        dauer: parseInt(daten.dauer, 10) || 0,
                        welle: []
                            .concat(daten.welle || [])
                            .slice(0, 64)
                            .map(x => parseInt(x, 10) || 0),
                    };
                break;
        }
        let ids;
        if (
            anh.length &&
            ['text', 'foto', 'video', 'audio', 'datei', 'animation', 'sprache', 'sticker'].includes(art)
        ) {
            // Mehrere Anhänge: eine Nachricht je Datei, gemeinsam als Album; Text an der ersten
            const gruppe = anh.length > 1 ? hex(6) : '';
            ids = anh.map((d, k) => {
                const g = {
                    ...f,
                    art: art === 'sprache' ? 'sprache' : b(p, 'als_datei') ? 'datei' : K.artAus(d.mime),
                    anhaenge: [d],
                    gruppe,
                };
                if (k > 0) {
                    g.text = '';
                    delete g.antwort;
                }
                return K.senden(c.id, this.ich, g);
            });
        } else ids = [K.senden(c.id, this.ich, f)];
        db.tu("UPDATE mitglieder SET entwurf='' WHERE chat=? AND t=?", [c.id, this.ich]);
        db.tu('DELETE FROM tippen WHERE chat=? AND t=?', [c.id, this.ich]);
        c = K.chat(c.id);
        return ids.map(id => this.nachrichtUi(K.nachricht(id), c));
    }

    suchen(text, chat) {
        const db = this.db,
            K = this.K;
        text = text.trim();
        if (mblen(text) < 2) return { nachrichten: [], personen: [] };
        const like = `%${text.replace(/[\\%_]/g, x => `\\${x}`)}%`;
        const out = [];
        for (const n of db.alle(
            `SELECT n.* FROM nachrichten n JOIN mitglieder m ON m.chat=n.chat AND m.t=? WHERE n.geloescht=0 AND n.id>m.geleert AND (n.nur='' OR n.nur=?) AND (n.text LIKE ? ESCAPE '\\' OR n.anhaenge LIKE ? ESCAPE '\\' OR n.daten LIKE ? ESCAPE '\\')${chat ? ' AND n.chat=?' : ''} ORDER BY n.id DESC LIMIT 100`,
            [this.ich, this.ich, like, like, like, ...(chat ? [chat] : [])],
        )) {
            const c = K.chat(n.chat);
            const o = this.nachrichtUi(n, c);
            const mg = K.mitglied(c.id, this.ich);
            o.chatInfo = { id: c.id, titel: this.chatUi(c, mg).titel, art: c.art };
            out.push(o);
        }
        const pers = [];
        if (!chat) {
            const q = text.toLowerCase(),
                q2 = text.replace(/^@+/, '').toLowerCase();
            for (const x of K.benutzerListe())
                if (x.t !== this.ich && (x.name.toLowerCase().includes(q) || x.username.toLowerCase().includes(q2)))
                    pers.push(x);
            for (const bo of db.alle(
                "SELECT * FROM bots WHERE aktiv=1 AND (name LIKE ? ESCAPE '\\' OR username LIKE ? ESCAPE '\\') LIMIT 20",
                [like, `%${text.replace(/^@+/, '').replace(/[\\%_]/g, x => `\\${x}`)}%`],
            ))
                if (this.B.erlaubt(bo.id, this.uid)) pers.push(K.person(`b${bo.id}`));
        }
        return { nachrichten: out, personen: pers.slice(0, 30) };
    }

    /** Lange Abfrage: wartet bis zu 25 s auf Änderungen, wacht sofort bei neuem Takt auf */
    async warten(seit, offen, sek) {
        const db = this.db,
            K = this.K;
        const ende = Date.now() + sek * 1000;
        const meineChats = new Set(db.alle('SELECT chat FROM mitglieder WHERE t=?', [this.ich]).map(r => r.chat));
        for (;;) {
            const liste = db.alle('SELECT * FROM takt WHERE id>? ORDER BY id LIMIT 300', [seit]);
            const ev = [];
            let max = seit;
            for (const r of liste) {
                max = Math.max(max, r.id);
                const c = r.chat;
                if (r.t !== '' && r.t !== this.ich && ['hinweis', 'chat', 'tastatur'].includes(r.art)) continue;
                if (c && !meineChats.has(c)) {
                    if (!K.mitglied(c, this.ich)) {
                        if (r.art !== 'weg') continue;
                    } else meineChats.add(c);
                }
                ev.push({ chat: c, art: r.art, daten: jl(String(r.daten), null) });
            }
            if (ev.length || sek === 0) return { takt: max, ereignisse: ev, version: this.S.version };
            if (liste.length) seit = max;
            if (Date.now() >= ende || this.signal?.aborted)
                return { takt: max, ereignisse: [], version: this.S.version };
            await new Promise(res => {
                const fertig = () => {
                    timer.clear(tm);
                    db.off('takt', fertig);
                    this.signal?.removeEventListener?.('abort', fertig);
                    res();
                };
                const tm = timer.timeout(fertig, Math.min(5000, Math.max(50, ende - Date.now())));
                db.on('takt', fertig);
                this.signal?.addEventListener?.('abort', fertig);
            });
        }
    }

    pushListe() {
        const out = this.db.alle('SELECT * FROM push WHERE benutzer=? ORDER BY id', [this.uid]).map(z => {
            const d = jl(z.daten, {});
            delete d.token;
            return { id: z.id, art: z.art, erstellt: z.erstellt, ...d };
        });
        return { liste: out, server: this.S.push.server() };
    }

    /** Export eines Chats (JSON wie Telegram-Export, ohne Dateien; Dateien über ihre Adressen) */
    export(chat) {
        const [c, mg] = this.zugriff(chat);
        const out = this.db
            .alle('SELECT * FROM nachrichten WHERE chat=? AND id>? ORDER BY id', [chat, mg.geleert])
            .filter(n => this.sichtbar(n, mg) && !n.geloescht)
            .map(n => ({
                id: n.id,
                date: new Date(n.datum * 1000).toISOString(),
                from: n.von === 'sys' ? '' : this.K.person(n.von).name,
                type: n.art,
                text: n.text,
                files: jl(n.anhaenge, []).map(a => ({
                    name: a.name,
                    url: `${this.S.basis() + this.S.pfad}/datei/${a.id}`,
                })),
                data: jl(n.daten, null),
            }));
        return {
            name: this.chatUi(c, mg).titel,
            type: c.art,
            exported: new Date().toISOString(),
            app: `GLX Chat ${this.S.version}`,
            messages: out,
        };
    }
}

module.exports = { Ui };
