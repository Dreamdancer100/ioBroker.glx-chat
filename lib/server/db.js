'use strict';
/**
 * GLX Chat Server im ioBroker-Adapter – Datenbank (SQLite im Datenordner der Instanz) und kleine Helfer.
 * Nachbau des Cloud-Moduls glx-cloud-chat (lib/Db.php), gleiche Tabellen, dazu Benutzer und Anmeldung.
 * Teilnehmer-Kennung: "u<id>" = Benutzer, "b<id>" = Bot.
 * © 2026 GLX Tools – glx-tools.de
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { EventEmitter } = require('node:events');

class ChatFehler extends Error {
    constructor(text, status = 400) {
        super(text);
        this.status = status;
    }
}

const jetzt = () => Math.floor(Date.now() / 1000);
const j = v => JSON.stringify(v);
/** JSON lesen, bei leer/kaputt Standardwert (wie c_jl) */
const jl = (s, std = null) => {
    if (s === '' || s === null || s === undefined) return std;
    try {
        const v = JSON.parse(s);
        return v ?? std;
    } catch {
        return std;
    }
};
/** wie mb_substr(s, 0, n) */
const mbs = (s, n) => {
    s = String(s ?? '');
    if (s.length <= n) return s;
    return Array.from(s).slice(0, n).join('');
};
const mblen = s => Array.from(String(s ?? '')).length;
const hex = n => crypto.randomBytes(n).toString('hex');
const zufall = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

class Db extends EventEmitter {
    constructor(ordner) {
        super();
        this.setMaxListeners(0);
        this.ordner = ordner;
        fs.mkdirSync(ordner, { recursive: true, mode: 0o700 });
        fs.mkdirSync(path.join(ordner, 'dateien'), { recursive: true, mode: 0o700 });
        const Sqlite = require('better-sqlite3');
        this.db = new Sqlite(path.join(ordner, 'chat.sqlite'));
        this.db.pragma('journal_mode = WAL');
        this.db.pragma('busy_timeout = 10000');
        this.db.pragma('foreign_keys = ON');
        this.db.pragma('synchronous = NORMAL');
        this.st = new Map();
        this.schema();
    }

    schema() {
        const v = this.db.pragma('user_version', { simple: true });
        if (v < 1) {
            this.db.exec(`
CREATE TABLE IF NOT EXISTS chats (id INTEGER PRIMARY KEY, art TEXT NOT NULL, titel TEXT NOT NULL DEFAULT '', beschreibung TEXT NOT NULL DEFAULT '',
  bild TEXT NOT NULL DEFAULT '', schluessel TEXT UNIQUE, erstellt INTEGER NOT NULL, ersteller TEXT NOT NULL DEFAULT '', einladung TEXT UNIQUE,
  einstellungen TEXT NOT NULL DEFAULT '{}', letzte INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS mitglieder (chat INTEGER NOT NULL REFERENCES chats(id) ON DELETE CASCADE, t TEXT NOT NULL, rolle TEXT NOT NULL DEFAULT 'mitglied',
  seit INTEGER NOT NULL, gelesen INTEGER NOT NULL DEFAULT 0, stumm INTEGER NOT NULL DEFAULT 0, archiv INTEGER NOT NULL DEFAULT 0, oben INTEGER NOT NULL DEFAULT 0,
  entwurf TEXT NOT NULL DEFAULT '', tastatur TEXT NOT NULL DEFAULT '', geleert INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (chat, t));
CREATE INDEX IF NOT EXISTS mitglieder_t ON mitglieder(t);
CREATE TABLE IF NOT EXISTS nachrichten (id INTEGER PRIMARY KEY AUTOINCREMENT, chat INTEGER NOT NULL REFERENCES chats(id) ON DELETE CASCADE, von TEXT NOT NULL,
  datum INTEGER NOT NULL, art TEXT NOT NULL DEFAULT 'text', text TEXT NOT NULL DEFAULT '', format TEXT NOT NULL DEFAULT '', antwort INTEGER NOT NULL DEFAULT 0,
  weiter TEXT NOT NULL DEFAULT '', bearbeitet INTEGER NOT NULL DEFAULT 0, geloescht INTEGER NOT NULL DEFAULT 0, anhaenge TEXT NOT NULL DEFAULT '',
  daten TEXT NOT NULL DEFAULT '', markup TEXT NOT NULL DEFAULT '', leise INTEGER NOT NULL DEFAULT 0, geplant INTEGER NOT NULL DEFAULT 0,
  gruppe TEXT NOT NULL DEFAULT '', thema INTEGER NOT NULL DEFAULT 0, nur TEXT NOT NULL DEFAULT '');
CREATE INDEX IF NOT EXISTS nachrichten_chat ON nachrichten(chat, id);
CREATE TABLE IF NOT EXISTS reaktionen (nachricht INTEGER NOT NULL REFERENCES nachrichten(id) ON DELETE CASCADE, t TEXT NOT NULL, emoji TEXT NOT NULL,
  datum INTEGER NOT NULL, PRIMARY KEY (nachricht, t, emoji));
CREATE TABLE IF NOT EXISTS stimmen (nachricht INTEGER NOT NULL REFERENCES nachrichten(id) ON DELETE CASCADE, t TEXT NOT NULL, option INTEGER NOT NULL,
  PRIMARY KEY (nachricht, t, option));
CREATE TABLE IF NOT EXISTS angeheftet (chat INTEGER NOT NULL REFERENCES chats(id) ON DELETE CASCADE, nachricht INTEGER NOT NULL, datum INTEGER NOT NULL,
  PRIMARY KEY (chat, nachricht));
CREATE TABLE IF NOT EXISTS dateien (id TEXT PRIMARY KEY, name TEXT NOT NULL, mime TEXT NOT NULL, groesse INTEGER NOT NULL, erstellt INTEGER NOT NULL,
  von TEXT NOT NULL, breite INTEGER NOT NULL DEFAULT 0, hoehe INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS bots (id INTEGER PRIMARY KEY, name TEXT NOT NULL, username TEXT NOT NULL UNIQUE COLLATE NOCASE, beschreibung TEXT NOT NULL DEFAULT '',
  besitzer INTEGER NOT NULL, hash TEXT NOT NULL UNIQUE, anfang TEXT NOT NULL, erlaubt TEXT NOT NULL DEFAULT '"alle"', befehle TEXT NOT NULL DEFAULT '[]',
  bild TEXT NOT NULL DEFAULT '', aktiv INTEGER NOT NULL DEFAULT 1, zuletzt INTEGER NOT NULL DEFAULT 0, erstellt INTEGER NOT NULL, geheim TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS updates (id INTEGER PRIMARY KEY AUTOINCREMENT, bot INTEGER NOT NULL, daten TEXT NOT NULL, datum INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS updates_bot ON updates(bot, id);
CREATE TABLE IF NOT EXISTS menues (bot INTEGER NOT NULL, benutzer INTEGER NOT NULL, menue TEXT NOT NULL, seite TEXT NOT NULL DEFAULT '', verlauf TEXT NOT NULL DEFAULT '[]',
  offen INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (bot, benutzer));
CREATE TABLE IF NOT EXISTS menuewerte (bot INTEGER NOT NULL, k TEXT NOT NULL, v TEXT NOT NULL, PRIMARY KEY (bot, k));
CREATE TABLE IF NOT EXISTS menueaktionen (id TEXT PRIMARY KEY, bot INTEGER NOT NULL, benutzer INTEGER NOT NULL, chat INTEGER NOT NULL, datum INTEGER NOT NULL, erledigt INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS takt (id INTEGER PRIMARY KEY AUTOINCREMENT, chat INTEGER NOT NULL DEFAULT 0, t TEXT NOT NULL DEFAULT '', art TEXT NOT NULL, daten TEXT NOT NULL DEFAULT '', datum INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS tippen (chat INTEGER NOT NULL, t TEXT NOT NULL, aktion TEXT NOT NULL, bis INTEGER NOT NULL, PRIMARY KEY (chat, t));
CREATE TABLE IF NOT EXISTS push (id INTEGER PRIMARY KEY, benutzer INTEGER NOT NULL, art TEXT NOT NULL, daten TEXT NOT NULL, erstellt INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS werte (k TEXT PRIMARY KEY, v TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS benutzer (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, anzeige TEXT NOT NULL DEFAULT '', email TEXT NOT NULL DEFAULT '',
  bild TEXT NOT NULL DEFAULT '', farbe TEXT NOT NULL DEFAULT '', sprache TEXT NOT NULL DEFAULT 'de', aktiv INTEGER NOT NULL DEFAULT 1, rolle TEXT NOT NULL DEFAULT 'benutzer',
  hash TEXT NOT NULL, erstellt INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sitzungen (hash TEXT PRIMARY KEY, benutzer INTEGER NOT NULL, csrf TEXT NOT NULL, erstellt INTEGER NOT NULL, zuletzt INTEGER NOT NULL, geraet TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS apppw (id INTEGER PRIMARY KEY, benutzer INTEGER NOT NULL, hash TEXT NOT NULL UNIQUE, geraet TEXT NOT NULL DEFAULT '', erstellt INTEGER NOT NULL, zuletzt INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS loginflows (token TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, geraet TEXT NOT NULL DEFAULT '', benutzer INTEGER NOT NULL DEFAULT 0, pw TEXT NOT NULL DEFAULT '', erstellt INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS einladungen (code TEXT PRIMARY KEY, email TEXT NOT NULL DEFAULT '', mehrfach INTEGER NOT NULL DEFAULT 0, bis INTEGER NOT NULL, von INTEGER NOT NULL DEFAULT 0, erstellt INTEGER NOT NULL);
PRAGMA user_version = 2;`);
        }
        if (this.db.pragma('user_version', { simple: true }) < 3) {
            // Welche Programme (ioBroker, Node-RED …) hinter einem Bot hängen und seit wann sie weg sind
            this.db
                .exec(`CREATE TABLE IF NOT EXISTS botprogramme (bot INTEGER NOT NULL, programm TEXT NOT NULL, zuletzt INTEGER NOT NULL, offline INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (bot, programm));
PRAGMA user_version = 3;`);
        }
        if (this.db.pragma('user_version', { simple: true }) < 4) {
            // App Store (Apple 1.2): Melden und Blockieren (Gordon 27.12.2026)
            this.db
                .exec(`CREATE TABLE IF NOT EXISTS meldungen (id INTEGER PRIMARY KEY AUTOINCREMENT, von TEXT NOT NULL, ziel TEXT NOT NULL, chat INTEGER NOT NULL DEFAULT 0,
  nachricht INTEGER NOT NULL DEFAULT 0, text TEXT NOT NULL DEFAULT '', grund TEXT NOT NULL, datum INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'offen', erledigt INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS blockiert (wer TEXT NOT NULL, an TEXT NOT NULL, datum INTEGER NOT NULL, PRIMARY KEY (wer, an));
PRAGMA user_version = 4;`);
        }
    }

    p(sql) {
        let s = this.st.get(sql);
        if (!s) {
            s = this.db.prepare(sql);
            this.st.set(sql, s);
        }
        return s;
    }
    static arg(a) {
        return a.map(x => (typeof x === 'boolean' ? (x ? 1 : 0) : x === undefined ? null : x));
    }
    eins(sql, a = []) {
        return this.p(sql).get(...Db.arg(a)) || null;
    }
    alle(sql, a = []) {
        return this.p(sql).all(...Db.arg(a));
    }
    feld(sql, a = []) {
        const s = this.p(sql);
        const r = s.raw(true).get(...Db.arg(a));
        s.raw(false);
        return r ? r[0] : null;
    }
    tu(sql, a = []) {
        const r = this.p(sql).run(...Db.arg(a));
        this.letzteId = Number(r.lastInsertRowid);
        return r.changes;
    }
    neueId() {
        return this.letzteId;
    }
    wert(k, std = '') {
        const v = this.feld('SELECT v FROM werte WHERE k=?', [k]);
        return v === null ? std : String(v);
    }
    setzeWert(k, v) {
        this.tu('INSERT INTO werte(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v', [k, String(v)]);
    }

    /** Änderung melden: wartende Oberflächen wachen auf */
    takt(chat, art, daten = null, t = '') {
        this.tu('INSERT INTO takt(chat,t,art,daten,datum) VALUES(?,?,?,?,?)', [
            chat,
            t,
            art,
            daten && Object.keys(daten).length ? j(daten) : '',
            jetzt(),
        ]);
        if (zufall(0, 200) === 0) this.tu('DELETE FROM takt WHERE datum<?', [jetzt() - 3 * 86400]);
        this.emit('takt');
    }

    schliessen() {
        try {
            this.db.close();
        } catch {
            /* egal */
        }
    }
}

module.exports = { Db, ChatFehler, jetzt, j, jl, mbs, mblen, hex, zufall };
