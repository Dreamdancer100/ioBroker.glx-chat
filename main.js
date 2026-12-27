'use strict';
const timer = require('./lib/timer');
/*
 * ioBroker-Adapter GLX Chat
 * Verbindet ioBroker mit dem Chat der GLX Cloud (Bot-API). Funktionsumfang nach Vorbild des Telegram-Adapters.
 * (c) Dreamworld GLX Tools, kostenlos.
 */
const utils = require('@iobroker/adapter-core');
const fs = require('node:fs');
const path = require('node:path');
const { GlxBotClient } = require('./lib/glxBotClient');
const { GlxKonto } = require('./lib/konto');
const { t, SPRACHEN } = require('./lib/texte');
const { loadFile } = require('./lib/dateien');
const { HELP } = require('./lib/hilfe');
let ChatServer = null; // wird nur geladen, wenn der eigene Chat-Server an ist

const MEDIEN = ['photo', 'video', 'audio', 'voice', 'document', 'animation', 'sticker'];
const METHODE = {
    photo: 'sendPhoto',
    video: 'sendVideo',
    audio: 'sendAudio',
    voice: 'sendVoice',
    document: 'sendDocument',
    animation: 'sendAnimation',
    sticker: 'sendSticker',
};
const DURCHREICHEN = [
    'parse_mode',
    'disable_notification',
    'reply_markup',
    'reply_to_message_id',
    'message_thread_id',
    'disable_web_page_preview',
    'caption',
    'duration',
    'performer',
    'title',
    'width',
    'height',
    'protect_content',
    'live_period',
];

class GlxChat extends utils.Adapter {
    constructor(options = {}) {
        super({ ...options, name: 'glx-chat' });
        timer.bind(this);
        this.client = null;
        this.users = {}; // id -> {id, userName, firstName, chatId, authenticated, sysMessages}
        this.chats = {}; // id -> {id, type, title}
        this.fragen = []; // offene ask-Fragen
        this.letzteCallback = {}; // userId -> callback_query_id
        this.letzteNachricht = {}; // chatId -> message_id
        this.lang = 'de';
        this.dateiOrdner = '';
        this.aufraeumTimer = null;
        this.on('ready', this.onReady.bind(this));
        this.on('stateChange', this.onStateChange.bind(this));
        this.on('message', this.onMessage.bind(this));
        this.on('unload', this.onUnload.bind(this));
        this.on('objectChange', this.onObjectChange.bind(this));
        this.easy = {}; // Easy-Keyboard: id -> Einstellungen
    }

    // ---------------- Start / Ende ----------------
    async onReady() {
        await this.setStateAsync('info.connection', false, true);
        const sys = await this.getForeignObjectAsync('system.config');
        const sysLang = sys?.common?.language;
        this.lang = this.config.language || (SPRACHEN.includes(sysLang) ? sysLang : 'en');

        // 0.3.2: Bot-Schlüssel und Kennwort einmalig aus "encryptedNative" lösen (siehe schluesselUmstellen)
        if (await this.schluesselUmstellen()) return;

        this.dateiOrdner = this.config.saveFilesPath || path.join(utils.getAbsoluteInstanceDataDir(this), 'files');

        try {
            const st = await this.getStateAsync('communicate.users');
            if (st && st.val && this.config.rememberUsers !== false) this.users = JSON.parse(String(st.val)) || {};
            const ch = await this.getStateAsync('communicate.chats');
            if (ch && ch.val) this.chats = JSON.parse(String(ch.val)) || {};
        } catch (e) {
            this.log.warn(`Benutzerliste nicht lesbar, beginne leer: ${e.message}`);
            this.users = {};
        }

        // Eigener Chat-Server (GLX Chat ohne GLX Cloud)
        if (this.config.serverAktiv) {
            const weiter = await this.serverStarten();
            if (!weiter) return;
        }

        if (!this.config.url || !this.config.botKey) {
            this.log.error('Bitte in den Einstellungen die Adresse der GLX Cloud und den Bot-Schlüssel eintragen.');
            return;
        }

        await this.easyLaden();
        this.subscribeForeignObjects('*');
        this.subscribeStates('communicate.response');
        this.subscribeStates('communicate.responseSilent');
        this.subscribeStates('communicate.responseJson');

        this.client = new GlxBotClient({
            url: this.config.url,
            key: this.config.botKey,
            programm: 'ioBroker',
            pollTimeout: Number(this.config.pollTimeout) || 50,
            log: this.log,
        });
        let ersteVerbindung = true;
        this.client.on('connected', async me => {
            this.log.info(
                `${this.chatServer && /^https?:\/\/(127\.0\.0\.1|localhost)/i.test(this.config.url) ? t(this.lang, 'verbundenServer') : t(this.lang, 'verbundenCloud')} "${me.first_name}" (@${me.username})`,
            );
            await this.setStateAsync('info.connection', true, true);
            await this.ladeChats();
            if (ersteVerbindung) {
                ersteVerbindung = false;
                if (this.config.startMessage)
                    await this.sendeSystem(this.config.startText || t(this.lang, 'gestartet'));
            }
        });
        this.client.on('disconnected', () => this.setStateAsync('info.connection', false, true));
        this.client.on('update', u =>
            this.onUpdate(u).catch(e => this.log.error(`Update ${u.update_id}: ${e.stack || e.message}`)),
        );
        this.client.start();

        const tage = Number(this.config.deleteFilesDays) || 0;
        if (tage > 0) {
            this.aufraeumTimer = this.setInterval(() => this.dateienAufraeumen(tage), 3600 * 1000);
            this.dateienAufraeumen(tage);
        }
    }

    /** Eigenen Chat-Server starten. Gibt false zurück, wenn der Adapter (noch) nicht weiter starten kann. */
    async serverStarten() {
        const port = Number(this.config.serverPort) || 8096;
        try {
            if (!ChatServer) ({ ChatServer } = require('./lib/server/server'));
            const version =
                (await this.getForeignObjectAsync(`system.adapter.${this.namespace}`))?.common?.version || '';
            this.chatServer = new ChatServer({
                ordner: path.join(utils.getAbsoluteInstanceDataDir(this), 'chatserver'),
                port,
                bind: '0.0.0.0',
                version,
                log: this.log,
                externeAdresse: String(this.config.externeAdresse || '').trim(),
                ereignis: (name, daten) => {
                    if (name === 'benutzer' && this.wartetAufKonto)
                        this.serverBotEinrichten().catch(e => this.log.error(e.message));
                    if (name === 'meldung')
                        this.meldungErhalten(daten).catch(e => this.log.warn(`Meldung: ${e.message}`));
                    if (name === 'meldungen') this.setState('meldungen.offen', Number(daten?.offen) || 0, true);
                },
            });
            await this.chatServer.starten();
        } catch (e) {
            this.log.error(
                `${t(this.lang, 'serverFehler')}: ${e.code === 'EADDRINUSE' ? t(this.lang, 'serverPortBelegt').replace('%s', port) : e.message}`,
            );
            this.chatServer = null;
            return !!(this.config.url && this.config.botKey);
        }
        const lan = this.lanAdresse(port);
        const link = String(this.config.externeAdresse || '').trim() || lan;
        this.log.info(
            `${t(this.lang, 'serverLaeuft')}: ${lan}${this.config.externeAdresse ? ` / ${this.config.externeAdresse}` : ''}`,
        );
        const lokal = `http://127.0.0.1:${port}`;
        const native = {};
        if (this.config.chatLink !== link) native.chatLink = link;
        if (!this.config.url || /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/i.test(this.config.url)) {
            if (this.config.url !== lokal) native.url = lokal;
            if (!this.config.botKey || native.url || !/^\d+:[\x21-\x7e]+$/.test(this.config.botKey)) {
                // Bot für diese Instanz automatisch anlegen (sobald es ein Konto gibt)
                const k = this.serverBotSchluessel();
                if (k) native.botKey = k; // geschützt über protectedNative
            }
        }
        if (Object.keys(native).length) {
            await this.extendForeignObjectAsync(`system.adapter.${this.namespace}`, { native });
            if (native.url || native.botKey) return false; // Instanz startet mit den neuen Werten neu
        }
        if (!this.config.botKey) {
            this.wartetAufKonto = true;
            this.log.warn(t(this.lang, 'serverErstesKonto').replace('%s', lan));
            return false;
        }
        return true;
    }

    /**
     * Ab 0.3.2 werden Bot-Schlüssel und Kennwort nicht mehr über "encryptedNative" verschlüsselt,
     * nur noch über "protectedNative" geschützt (andere Adapter können sie nicht lesen).
     * Grund: Der ioBroker-Admin entschlüsselt solche Felder im Browser mit CryptoJS; fehlt das,
     * lassen sich die Einstellungen nicht mehr öffnen ("window.CryptoJS is undefined").
     * Einmalig umstellen; true = Instanz-Objekt neu geschrieben, die Instanz startet gleich neu.
     */
    async schluesselUmstellen() {
        const obj = await this.getForeignObjectAsync(`system.adapter.${this.namespace}`);
        const n = obj?.native;
        if (!n || n.klartext === true) return false;
        const auf = w => {
            if (typeof w !== 'string' || !w) return '';
            try {
                return this.decrypt(w);
            } catch {
                return '';
            }
        };
        const botKey = auf(n.botKey);
        const password = auf(n.password);
        this.config.botKey = botKey;
        this.config.password = password;
        await this.extendForeignObjectAsync(`system.adapter.${this.namespace}`, {
            native: { botKey, password, klartext: true },
        });
        this.log.info('Einstellungen umgestellt, damit sie sich im Admin immer öffnen lassen.');
        return true;
    }

    /** Schlüssel des Instanz-Bots auf dem eigenen Server: vorhandenen nehmen oder neu anlegen. null = noch kein Konto. */
    serverBotSchluessel() {
        const S = this.chatServer;
        if (!S.db.eins("SELECT id FROM benutzer WHERE rolle='verwalter' AND aktiv=1 LIMIT 1")) return null;
        const merk = `adapter_bot_${this.namespace}`;
        const id = Number(S.db.wert(merk) || 0);
        if (id && S.db.eins('SELECT id FROM bots WHERE id=?', [id])) return S.botSchluessel(id).key;
        const r = S.botNeu(this.namespace === 'glx-chat.0' ? 'ioBroker' : `ioBroker ${this.instance}`);
        S.db.setzeWert(merk, String(r.bot.id));
        this.log.info(`${t(this.lang, 'serverBotNeu')}: ${r.bot.name} (@${r.bot.username})`);
        return r.key;
    }

    async serverBotEinrichten() {
        const k = this.serverBotSchluessel();
        if (!k) return;
        this.wartetAufKonto = false;
        await this.extendForeignObjectAsync(`system.adapter.${this.namespace}`, {
            native: {
                url: `http://127.0.0.1:${Number(this.config.serverPort) || 8096}`,
                botKey: k,
            },
        });
    }

    lanAdresse(port) {
        let host = '';
        for (const l of Object.values(require('node:os').networkInterfaces()))
            for (const a of l || []) if (!host && a.family === 'IPv4' && !a.internal) host = a.address;
        return `http://${host || '127.0.0.1'}:${port}/`;
    }

    /** "Von außen erreichbar?": ruft die eigene Adresse von außen auf und prüft, ob wirklich dieser Server antwortet */
    async serverPruefen(adresse) {
        const L = this.lang;
        if (!this.chatServer) return { error: t(L, 'serverAus') };
        let a = String(adresse || this.config.externeAdresse || '')
            .trim()
            .replace(/\/+$/, '');
        if (!a) return { error: t(L, 'serverKeineAdresse') };
        if (!/^https?:\/\//i.test(a)) a = `https://${a}`;
        const n = this.chatServer.pruefWert();
        try {
            const r = await fetch(`${a}/api/pruefen/${n}`, { signal: AbortSignal.timeout(10000), redirect: 'follow' });
            const j = await r.json().catch(() => null);
            if (r.ok && j && j.ok)
                return {
                    result: `✅ ${t(L, 'serverErreichbar').replace('%s', a)}${a.startsWith('http://') ? ` ⚠️ ${t(L, 'serverOhneHttps')}` : ''}`,
                };
            if (r.ok && j && j.ok === false) return { error: `❌ ${t(L, 'serverAndererServer').replace('%s', a)}` };
            return { error: `❌ ${t(L, 'serverAntwortFalsch').replace('%s', a).replace('%n', String(r.status))}` };
        } catch (e) {
            const c = e.cause?.code || e.name || '';
            const grund =
                c === 'ENOTFOUND'
                    ? t(L, 'serverDnsFehlt')
                    : c === 'ECONNREFUSED' || c === 'TimeoutError' || c === 'ETIMEDOUT'
                      ? t(L, 'serverNichtErreicht')
                      : /CERT|SSL|TLS/i.test(c + e.message)
                        ? t(L, 'serverZertifikat')
                        : e.message;
            return { error: `❌ ${a}: ${grund}` };
        }
    }

    async onUnload(callback) {
        try {
            if (this.chatServer) this.chatServer.stoppen().catch(() => {});
            if (this.aufraeumTimer) this.clearInterval(this.aufraeumTimer);
            for (const f of this.fragen) {
                timer.clear(f.timer);
                f.cb('__timeout__');
            }
            this.fragen = [];
            if (this.client && this.client.verbunden && this.config.stopMessage) {
                await Promise.race([
                    this.sendeSystem(this.config.stopText || t(this.lang, 'beendet')),
                    new Promise(r => timer.timeout(r, 2000)),
                ]);
            }
            if (this.client) this.client.stop();
            await this.setStateAsync('info.connection', false, true);
        } catch {
            // egal
        }
        callback();
    }

    // ---------------- Benutzer ----------------
    async speichereBenutzer() {
        await this.setStateAsync('communicate.users', JSON.stringify(this.users), true);
    }

    async ladeChats() {
        try {
            const liste = await this.client.call('getChats');
            for (const c of liste || [])
                this.chats[c.id] = {
                    id: c.id,
                    type: c.type,
                    title: c.title || c.first_name || c.username || String(c.id),
                    username: c.username,
                };
            await this.setStateAsync('communicate.chats', JSON.stringify(this.chats), true);
        } catch (e) {
            this.log.debug(`getChats nicht verfügbar: ${e.message}`);
        }
    }

    nameVon(from) {
        return (this.config.useUsername && from.username) || from.first_name || from.username || String(from.id);
    }

    async merkeBenutzer(from, chat) {
        if (!from || from.is_bot) return null;
        let u = this.users[from.id];
        const neu = !u;
        if (!u) u = this.users[from.id] = { id: from.id, authenticated: !this.config.password, sysMessages: true };
        const vorher = JSON.stringify(u);
        u.userName = from.username || '';
        u.firstName = from.first_name || '';
        if (chat && chat.type === 'private') u.chatId = chat.id;
        if (neu || vorher !== JSON.stringify(u)) await this.speichereBenutzer();
        if (chat && chat.type !== 'private' && !this.chats[chat.id]) {
            this.chats[chat.id] = { id: chat.id, type: chat.type, title: chat.title || String(chat.id) };
            await this.setStateAsync('communicate.chats', JSON.stringify(this.chats), true);
        }
        return u;
    }

    /** Empfänger aus user (Komma-Liste, Name oder `@Benutzername`) bzw. chatId bestimmen. */
    empfaenger(obj) {
        const chatId = obj.chatId ?? obj.chat_id;
        if (chatId !== undefined && chatId !== null && chatId !== '')
            return String(chatId)
                .split(',')
                .map(s => s.trim())
                .filter(Boolean);
        const alle = Object.values(this.users).filter(u => u.authenticated && u.chatId);
        if (obj.user) {
            const namen = String(obj.user)
                .split(',')
                .map(s => s.trim().replace(/^@/, '').toLowerCase())
                .filter(Boolean);
            const treffer = alle.filter(
                u =>
                    namen.includes(String(u.userName).toLowerCase()) ||
                    namen.includes(String(u.firstName).toLowerCase()) ||
                    namen.includes(String(u.id)),
            );
            if (!treffer.length) this.log.warn(`Kein angemeldeter Benutzer passt zu "${obj.user}"`);
            return treffer.map(u => String(u.chatId));
        }
        if (this.config.sendToUsers === 'none') return [];
        return alle.filter(u => !obj._system || u.sysMessages !== false).map(u => String(u.chatId));
    }

    // ---------------- Empfang ----------------
    async onUpdate(u) {
        if (this.config.storeRawRequest !== false)
            await this.setStateAsync('communicate.requestRaw', JSON.stringify(u), true);
        if (u.message || u.edited_message || u.channel_post)
            return this.neueNachricht(u.message || u.edited_message || u.channel_post, !!u.edited_message);
        if (u.callback_query) return this.callback(u.callback_query);
        if (u.menu_action) {
            await this.setStateAsync('communicate.menuAction', JSON.stringify(u.menu_action), true);
            return;
        }
        if (u.chat_member)
            this.log.info(
                `Chat ${u.chat_member.chat?.title || u.chat_member.chat?.id}: ${u.chat_member.user?.first_name} ${u.chat_member.status}`,
            );
    }

    async neueNachricht(msg, bearbeitet) {
        const from = msg.from || { id: msg.chat.id, first_name: msg.chat.title };
        const user = await this.merkeBenutzer(msg.from, msg.chat);
        const text = String(msg.text ?? msg.caption ?? '').trim();

        // Anmeldung mit Kennwort
        const pw = text.match(/^\/(password|p)\s+(.+)$/i);
        if (this.config.password && pw) {
            if (pw[2] === this.config.password) {
                user.authenticated = true;
                await this.speichereBenutzer();
                await this.antworte(msg.chat.id, t(this.lang, 'angemeldet'));
            } else {
                await this.antworte(msg.chat.id, t(this.lang, 'falschesKennwort'));
            }
            try {
                await this.client.call('deleteMessage', { chat_id: msg.chat.id, message_id: msg.message_id });
            } catch {
                // Kennwort-Nachricht konnte nicht gelöscht werden
            }
            return;
        }
        if (user && !user.authenticated) {
            if (msg.chat.type === 'private') await this.antworte(msg.chat.id, t(this.lang, 'bitteAnmelden'));
            return;
        }

        // Datenpunkte setzen
        await this.setStateAsync('communicate.requestChatId', String(msg.chat.id), true);
        await this.setStateAsync('communicate.requestMessageId', Number(msg.message_id), true);
        await this.setStateAsync('communicate.requestUserId', String(from.id), true);
        await this.setStateAsync(
            'communicate.requestThreadId',
            msg.message_thread_id ? String(msg.message_thread_id) : '',
            true,
        );

        if (msg.location) {
            const l = msg.location;
            await this.setStateAsync(
                'communicate.requestLocation',
                JSON.stringify({ latitude: l.latitude, longitude: l.longitude }),
                true,
            );
            await this.setStateAsync('communicate.requestLocationLive', !!l.live_period, true);
            await this.setStateAsync('communicate.requestLocationHeading', l.heading ?? null, true);
            await this.setStateAsync('communicate.requestLocationAccuracy', l.horizontal_accuracy ?? null, true);
        }
        if (this.config.saveFiles) await this.dateiSpeichern(msg);

        // offene Frage (ask) mit Text beantwortet?
        if (text && this.beantworteFrage(msg.chat.id, null, text, from)) return;
        if (!text) return;

        await this.setStateAsync('communicate.request', `[${this.nameVon(from)}]${text}`, true);
        if (bearbeitet) return;

        // Easy-Keyboard
        if (await this.easyBefehl(msg.chat.id, text)) return;

        // /state
        if (this.config.allowStates && /^\/state\s+/i.test(text)) return this.stateBefehl(msg.chat.id, text);

        // text2command
        if (this.config.text2command && !text.startsWith('/')) {
            try {
                const antwort = await this.sendToAsync(this.config.text2command, 'send', {
                    text,
                    language: this.lang,
                    user: this.nameVon(from),
                });
                const a = antwort && (antwort.response || antwort.text || antwort);
                if (a && typeof a === 'string') await this.antworte(msg.chat.id, a);
            } catch (e) {
                this.log.warn(`text2command: ${e.message}`);
            }
        }
    }

    async callback(cq) {
        const from = cq.from;
        const user = await this.merkeBenutzer(from, cq.message?.chat);
        if (user && !user.authenticated) return;
        this.letzteCallback[from.id] = cq.id;
        await this.setStateAsync('communicate.requestChatId', String(cq.message?.chat?.id ?? from.id), true);
        await this.setStateAsync('communicate.requestMessageId', Number(cq.message?.message_id) || 0, true);
        await this.setStateAsync('communicate.requestUserId', String(from.id), true);
        if (this.beantworteFrage(cq.message?.chat?.id, cq.message?.message_id, cq.data, from, cq.id)) return;
        await this.setStateAsync('communicate.request', `[${this.nameVon(from)}]${cq.data}`, true);
    }

    beantworteFrage(chatId, messageId, daten, from, cqId) {
        const i = this.fragen.findIndex(f =>
            messageId ? f.messageIds.includes(Number(messageId)) : f.chatIds.includes(String(chatId)) && f.text,
        );
        if (i < 0) return false;
        const f = this.fragen.splice(i, 1)[0];
        timer.clear(f.timer);
        if (cqId) this.client.call('answerCallbackQuery', { callback_query_id: cqId }).catch(() => {});
        f.cb({ data: daten, user: this.nameVon(from), userId: from.id, chatId, messageId });
        return true;
    }

    async stateBefehl(chatId, text) {
        const teile = text
            .replace(/^\/state\s+/i, '')
            .trim()
            .split(/\s+/);
        const id = teile.shift();
        try {
            if (!teile.length) {
                const st = await this.getForeignStateAsync(id);
                await this.antworte(chatId, st ? `${id} = ${st.val}` : t(this.lang, 'unbekannt', id));
            } else {
                let wert = teile.join(' ');
                if (wert === 'true') wert = true;
                else if (wert === 'false') wert = false;
                else if (wert !== '' && !isNaN(Number(wert))) wert = Number(wert);
                await this.setForeignStateAsync(id, wert, false);
                await this.antworte(chatId, t(this.lang, 'erledigt'));
            }
        } catch (e) {
            await this.antworte(chatId, `${t(this.lang, 'fehler')}: ${e.message}`);
        }
    }

    async dateiSpeichern(msg) {
        let art = MEDIEN.find(k => msg[k]);
        if (!art) return;
        let d = msg[art];
        if (Array.isArray(d)) d = d[d.length - 1]; // größtes Foto
        try {
            const { info, data } = await this.client.download(d.file_id);
            fs.mkdirSync(path.join(this.dateiOrdner, art), { recursive: true });
            const endung =
                path.extname(d.file_name || info.file_name || '') ||
                { photo: '.jpg', voice: '.ogg', video: '.mp4', audio: '.mp3', animation: '.gif' }[art] ||
                '';
            const name = `${new Date().toISOString().replace(/[:.]/g, '-')}_${(d.file_name || info.file_name || art).replace(/[^\w.-]+/g, '_').replace(/\.[^.]+$/, '')}${endung}`;
            const ziel = path.join(this.dateiOrdner, art, name);
            fs.writeFileSync(ziel, data);
            await this.setStateAsync('communicate.pathFile', ziel, true);
            this.log.debug(`Datei gespeichert: ${ziel}`);
        } catch (e) {
            this.log.warn(`Empfangene Datei konnte nicht gespeichert werden: ${e.message}`);
        }
    }

    dateienAufraeumen(tage) {
        const grenze = Date.now() - tage * 86400000;
        const loesche = dir => {
            if (!fs.existsSync(dir)) return;
            for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
                const p = path.join(dir, e.name);
                if (e.isDirectory()) loesche(p);
                else if (fs.statSync(p).mtimeMs < grenze) fs.unlinkSync(p);
            }
        };
        try {
            loesche(this.dateiOrdner);
        } catch (e) {
            this.log.warn(`Aufräumen der Dateien: ${e.message}`);
        }
    }

    // ---------------- Easy-Keyboard ----------------
    /** Datenpunkte mit Zahnrad-Einstellung "GLX Chat" einlesen und auf Änderungen hören. */
    async easyLaden() {
        const alt = this.easy;
        this.easy = {};
        try {
            const v = await this.getObjectViewAsync('system', 'custom', {});
            for (const r of v?.rows || []) {
                const c = r.value && r.value[this.namespace];
                if (!c || !c.enabled) continue;
                const obj = await this.getForeignObjectAsync(r.id);
                if (!obj || obj.type !== 'state') continue;
                const name =
                    typeof obj.common.name === 'object'
                        ? obj.common.name[this.lang] || obj.common.name.en || obj.common.name.de
                        : obj.common.name;
                this.easy[r.id] = {
                    id: r.id,
                    alias: String(c.alias || name || r.id).trim(),
                    readOnly: !!c.readOnly || obj.common.write === false,
                    writeOnly: !!c.writeOnly,
                    report: !!c.report,
                    onlyTrue: !!c.onlyTrue,
                    buttons: Math.min(Math.max(Number(c.buttons) || 0, 0), 6),
                    onCommand: String(c.onCommand || '').trim(),
                    offCommand: String(c.offCommand || '').trim(),
                    onStatus: String(c.onStatus || '').trim(),
                    offStatus: String(c.offStatus || '').trim(),
                    type: obj.common.type,
                    unit: obj.common.unit || '',
                    states: obj.common.states,
                };
            }
        } catch (e) {
            this.log.warn(`Easy-Keyboard: ${e.message}`);
        }
        for (const id of Object.keys(alt))
            if (alt[id].report && !(this.easy[id] && this.easy[id].report)) this.unsubscribeForeignStates(id);
        for (const e of Object.values(this.easy))
            if (e.report && !(alt[e.id] && alt[e.id].report)) this.subscribeForeignStates(e.id);
        this.log.debug(`Easy-Keyboard: ${Object.keys(this.easy).length} Datenpunkte`);
    }

    async onObjectChange(id, obj) {
        const hatCustom = obj && obj.common && obj.common.custom && obj.common.custom[this.namespace];
        if (hatCustom || this.easy[id]) {
            timer.clear(this._easyTimer);
            this._easyTimer = timer.timeout(() => this.easyLaden(), 1000);
        }
    }

    /** Wert lesbar machen (AN/AUS, Texte aus common.states, Einheit). */
    easyWert(e, val) {
        if (val === null || val === undefined) return '–';
        if (e.type === 'boolean' || typeof val === 'boolean')
            return val ? e.onStatus || t(this.lang, 'an') : e.offStatus || t(this.lang, 'aus');
        if (e.states && typeof e.states === 'object' && e.states[val] !== undefined) return String(e.states[val]);
        return `${val}${e.unit ? ` ${e.unit}` : ''}`;
    }

    tastaturZeilen(texte, proZeile) {
        const n = proZeile || Number(this.config.easyButtons) || 3;
        const zeilen = [];
        for (let i = 0; i < texte.length; i += n) zeilen.push(texte.slice(i, i + n).map(x => ({ text: x })));
        return zeilen;
    }

    /** Behandelt /cmds, Alias-Tasten und "Alias Wert". Gibt true zurück, wenn der Text dazu gehörte. */
    async easyBefehl(chatId, text) {
        const befehl = (this.config.keyboard || '/cmds').trim();
        const liste = Object.values(this.easy).sort((a, b) => a.alias.localeCompare(b.alias));
        if (befehl && text.toLowerCase() === befehl.toLowerCase()) {
            if (!liste.length) {
                await this.antworte(chatId, t(this.lang, 'keineDatenpunkte'));
                return true;
            }
            const zeilen = this.tastaturZeilen(liste.map(e => e.alias));
            zeilen.push([{ text: t(this.lang, 'schliessen') }]);
            await this.antworte(chatId, t(this.lang, 'tastatur'), {
                reply_markup: { keyboard: zeilen, resize_keyboard: true },
            });
            return true;
        }
        if (!liste.length) return false;
        if (text === t(this.lang, 'schliessen')) {
            await this.antworte(chatId, '👌', { reply_markup: { remove_keyboard: true } });
            return true;
        }
        const klein = text.toLowerCase();
        // ganzer Alias: Wert zeigen + passende Tasten
        let e = liste.find(x => x.alias.toLowerCase() === klein);
        if (e) {
            const st = e.writeOnly ? null : await this.getForeignStateAsync(e.id);
            const zeigen = e.writeOnly ? '' : t(this.lang, 'wert', e.alias, this.easyWert(e, st && st.val));
            if (e.readOnly) {
                await this.antworte(chatId, zeigen || t(this.lang, 'nurLesen', e.alias));
                return true;
            }
            if (e.type === 'boolean') {
                const an = e.onCommand || `${e.alias} ${t(this.lang, 'an')}`,
                    aus = e.offCommand || `${e.alias} ${t(this.lang, 'aus')}`;
                const tasten = e.onlyTrue ? [an] : [an, aus];
                const zeilen = this.tastaturZeilen(tasten, e.buttons || 2);
                zeilen.push([{ text: (this.config.keyboard || '/cmds').trim() }]);
                await this.antworte(chatId, zeigen || e.alias, {
                    reply_markup: { keyboard: zeilen, resize_keyboard: true },
                });
                return true;
            }
            if (e.states && typeof e.states === 'object') {
                const zeilen = this.tastaturZeilen(
                    Object.values(e.states).map(x => `${e.alias} ${x}`),
                    e.buttons || 2,
                );
                zeilen.push([{ text: (this.config.keyboard || '/cmds').trim() }]);
                await this.antworte(chatId, zeigen || e.alias, {
                    reply_markup: { keyboard: zeilen, resize_keyboard: true },
                });
                return true;
            }
            await this.antworte(chatId, `${zeigen ? `${zeigen}\n` : ''}${t(this.lang, 'neuerWert', e.alias)}`);
            return true;
        }
        // "Alias Wert" bzw. eigene An/Aus-Befehle
        e = liste.find(
            x =>
                (x.onCommand && x.onCommand.toLowerCase() === klein) ||
                (x.offCommand && x.offCommand.toLowerCase() === klein),
        );
        let wert;
        if (e) wert = e.onCommand && e.onCommand.toLowerCase() === klein;
        else {
            e = liste
                .filter(x => klein.startsWith(`${x.alias.toLowerCase()} `))
                .sort((a, b) => b.alias.length - a.alias.length)[0];
            if (!e) return false;
            const roh = text.slice(e.alias.length + 1).trim();
            const rk = roh.toLowerCase();
            if (e.type === 'boolean') {
                if (
                    [
                        t(this.lang, 'an').toLowerCase(),
                        'on',
                        'an',
                        'true',
                        '1',
                        (e.onStatus || '').toLowerCase(),
                    ].includes(rk)
                )
                    wert = true;
                else if (
                    [
                        t(this.lang, 'aus').toLowerCase(),
                        'off',
                        'aus',
                        'false',
                        '0',
                        (e.offStatus || '').toLowerCase(),
                    ].includes(rk)
                )
                    wert = false;
                else return false;
            } else if (e.states && typeof e.states === 'object') {
                const k = Object.keys(e.states).find(
                    k => String(e.states[k]).toLowerCase() === rk || k.toLowerCase() === rk,
                );
                if (k === undefined) return false;
                wert = e.type === 'number' ? Number(k) : k;
            } else if (e.type === 'number') {
                wert = Number(roh.replace(',', '.'));
                if (roh === '' || isNaN(wert)) return false;
            } else wert = roh;
        }
        if (e.readOnly) {
            await this.antworte(chatId, t(this.lang, 'nurLesen', e.alias));
            return true;
        }
        if (e.onlyTrue && wert === false) return false;
        try {
            await this.setForeignStateAsync(e.id, wert, false);
            await this.antworte(chatId, `${t(this.lang, 'erledigt')}: ${e.alias} = ${this.easyWert(e, wert)}`);
        } catch (x) {
            await this.antworte(chatId, `${t(this.lang, 'fehler')}: ${x.message}`);
        }
        return true;
    }

    // ---------------- Senden ----------------
    async antworte(chatId, text, extra = {}) {
        return this.client.call('sendMessage', { chat_id: chatId, text, ...extra });
    }

    async sendeSystem(text) {
        try {
            return await this.senden({ text, _system: true });
        } catch (e) {
            this.log.warn(e.message);
        }
    }

    /** Text mit <HTML>…</HTML> oder <MarkdownV2>…</MarkdownV2> auswerten. */
    parseModeAusText(obj) {
        if (typeof obj.text !== 'string') return;
        const m = obj.text.match(/^<(MarkdownV2|Markdown|HTML)>([\s\S]*)<\/\1>$/i);
        if (m) {
            obj.parse_mode = /html/i.test(m[1]) ? 'HTML' : 'Markdown';
            obj.text = m[2];
        }
    }

    /** Universelles Senden (wie sendTo('telegram', obj)). Gibt Anzahl der Empfänger zurück. */
    async senden(obj) {
        if (!this.client) throw new Error('Nicht konfiguriert');
        if (typeof obj === 'string') {
            const m = obj.match(/^@(\S+)\s+([\s\S]+)$/);
            obj = m ? { user: m[1], text: m[2] } : { text: obj };
        } else obj = { ...obj };
        if (obj.message !== undefined && obj.text === undefined) obj.text = obj.message;
        this.parseModeAusText(obj);

        // Telegram-Form: { editMessageText: {options:{chat_id,message_id,...}}, text }
        for (const k of [
            'editMessageText',
            'editMessageCaption',
            'editMessageMedia',
            'editMessageReplyMarkup',
            'deleteMessage',
        ]) {
            if (obj[k])
                return this.bearbeiten(k, {
                    ...(obj[k].options || obj[k]),
                    ...(k === 'editMessageText' && obj.text !== undefined ? { text: obj.text } : {}),
                    ...(k === 'editMessageCaption' && obj.text !== undefined ? { caption: obj.text } : {}),
                    ...(k === 'editMessageMedia' && obj[k].media ? { media: obj[k].media } : {}),
                });
        }
        if (obj.answerCallbackQuery) {
            const userId =
                obj.userId ||
                Object.values(this.users).find(u => obj.user && (u.userName === obj.user || u.firstName === obj.user))
                    ?.id ||
                Object.keys(this.letzteCallback).pop();
            const id = obj.callbackQueryId || this.letzteCallback[userId];
            if (!id) throw new Error('Kein offener Button-Klick zum Beantworten');
            await this.client.call('answerCallbackQuery', {
                callback_query_id: id,
                text: obj.answerCallbackQuery.text,
                show_alert: !!(obj.answerCallbackQuery.showAlert || obj.answerCallbackQuery.show_alert),
            });
            return 1;
        }

        const ziele = this.empfaenger(obj);
        if (!ziele.length) {
            this.log.warn(t(this.lang, 'keineEmpfaenger'));
            return 0;
        }
        const opts = {};
        for (const k of DURCHREICHEN) if (obj[k] !== undefined) opts[k] = obj[k];
        if (obj.silent || obj.responseSilent) opts.disable_notification = true;
        if (obj.threadId !== undefined) opts.message_thread_id = obj.threadId;
        if (obj.replyToMessageId !== undefined) opts.reply_to_message_id = obj.replyToMessageId;

        // Art bestimmen
        let art = obj.type;
        if (!art) {
            if (obj.chatAction) art = 'chatAction';
            else if (obj.mediaGroup || obj.media) art = 'mediaGroup';
            else if (obj.venue || (obj.title && obj.address && obj.latitude !== undefined)) art = 'venue';
            else if (obj.location || (obj.latitude !== undefined && obj.longitude !== undefined)) art = 'location';
            else if (obj.contact || obj.phone_number) art = 'contact';
            else if (obj.poll) art = 'poll';
            else art = MEDIEN.find(k => obj[k] !== undefined) || (obj.file ? 'auto' : 'message');
        }
        let datei = null;
        if (MEDIEN.includes(art) || art === 'auto') {
            const quelle = obj[art] ?? obj.file ?? obj.text;
            datei = await loadFile(this, quelle);
            if (art === 'auto') art = datei.art;
            if (obj.text !== undefined && obj.caption === undefined && obj[art] !== undefined) opts.caption = obj.text;
        }

        let anzahl = 0;
        for (const chatId of ziele) {
            const p = { chat_id: chatId, ...opts };
            let res;
            try {
                switch (art) {
                    case 'message':
                        if (obj.text === undefined || obj.text === null || obj.text === '')
                            throw new Error('Kein Text angegeben');
                        res = await this.langerText(p, String(obj.text));
                        break;
                    case 'chatAction':
                        res = await this.client.call('sendChatAction', {
                            chat_id: chatId,
                            action: obj.chatAction || obj.text || 'typing',
                        });
                        break;
                    case 'location': {
                        const l = obj.location || obj;
                        res = await this.client.call('sendLocation', {
                            ...p,
                            latitude: Number(l.latitude),
                            longitude: Number(l.longitude),
                        });
                        break;
                    }
                    case 'venue': {
                        const v = obj.venue || obj;
                        res = await this.client.call('sendVenue', {
                            ...p,
                            latitude: Number(v.latitude),
                            longitude: Number(v.longitude),
                            title: v.title,
                            address: v.address,
                        });
                        break;
                    }
                    case 'contact': {
                        const c = obj.contact || obj;
                        res = await this.client.call('sendContact', {
                            ...p,
                            phone_number: c.phone_number || c.phone,
                            first_name: c.first_name || c.name,
                            last_name: c.last_name,
                        });
                        break;
                    }
                    case 'poll':
                        res = await this.client.call('sendPoll', {
                            ...p,
                            question: obj.poll.question,
                            options: obj.poll.options,
                        });
                        break;
                    case 'mediaGroup': {
                        const liste = obj.mediaGroup || obj.media;
                        const media = [];
                        const uploads = [];
                        for (const [i, m] of liste.entries()) {
                            const d = await loadFile(this, m.media || m);
                            if (d.url) media.push({ type: m.type || d.art, media: d.url, caption: m.caption });
                            else {
                                uploads.push({ feld: `f${i}`, data: d.data, name: d.name, mime: d.mime });
                                media.push({ type: m.type || d.art, media: `attach://f${i}`, caption: m.caption });
                            }
                        }
                        res = await this.client.call(
                            'sendMediaGroup',
                            { chat_id: chatId, media, disable_notification: opts.disable_notification },
                            uploads,
                        );
                        break;
                    }
                    default:
                        if (!METHODE[art]) throw new Error(`Unbekannte Nachrichtenart "${art}"`);
                        if (datei.url) res = await this.client.call(METHODE[art], { ...p, [art]: datei.url });
                        else
                            res = await this.client.call(METHODE[art], p, {
                                feld: art,
                                data: datei.data,
                                name: datei.name,
                                mime: datei.mime,
                            });
                }
                anzahl++;
                const letzte = Array.isArray(res) ? res[res.length - 1] : res;
                if (letzte && letzte.message_id) {
                    this.letzteNachricht[chatId] = letzte.message_id;
                    await this.setStateAsync('communicate.botSendChatId', String(chatId), true);
                    await this.setStateAsync('communicate.botSendMessageId', Number(letzte.message_id), true);
                    if (this.config.storeRawRequest !== false)
                        await this.setStateAsync('communicate.botSendRaw', JSON.stringify(letzte), true);
                }
                if (obj._antworten) obj._antworten.push(letzte);
            } catch (e) {
                this.log.error(`Senden an ${chatId} fehlgeschlagen: ${e.message}`);
                if (ziele.length === 1) throw e;
            }
        }
        return anzahl;
    }

    /** Lange Texte (über 8000 Zeichen) in mehrere Nachrichten teilen. */
    async langerText(p, text) {
        const max = 8000;
        let res;
        for (let i = 0; i < text.length; i += max) {
            const letzteTeil = i + max >= text.length;
            res = await this.client.call('sendMessage', {
                ...p,
                text: text.slice(i, i + max),
                reply_markup: letzteTeil ? p.reply_markup : undefined,
            });
        }
        return res;
    }

    async bearbeiten(methode, p) {
        const chatId = p.chat_id ?? p.chatId;
        let messageId = p.message_id ?? p.messageId;
        if (messageId === 'last' || messageId === undefined) messageId = this.letzteNachricht[chatId];
        if (chatId === undefined || !messageId) throw new Error(`${methode}: chat_id und message_id nötig`);
        const params = { ...p, chat_id: chatId, message_id: messageId };
        delete params.chatId;
        delete params.messageId;
        let upload = null;
        if (
            methode === 'editMessageMedia' &&
            params.media &&
            typeof params.media.media === 'string' &&
            !/^https?:/i.test(params.media.media)
        ) {
            const d = await loadFile(this, params.media.media);
            if (d.url) params.media = { ...params.media, type: params.media.type || d.art, media: d.url };
            else {
                upload = { feld: 'f0', data: d.data, name: d.name, mime: d.mime };
                params.media = { ...params.media, type: params.media.type || d.art, media: 'attach://f0' };
            }
        }
        await this.client.call(methode, params, upload);
        return 1;
    }

    // ---------------- Datenpunkte ----------------
    async onStateChange(id, state) {
        if (state && this.easy[id] && this.easy[id].report && this.client) {
            if (!state.ack || this._easyLetzt?.[id] === state.val) return;
            (this._easyLetzt ||= {})[id] = state.val;
            const e = this.easy[id];
            if (!e.onlyTrue || state.val === true)
                await this.sendeSystem(t(this.lang, 'geaendert', e.alias, this.easyWert(e, state.val)));
            return;
        }
        if (!state || state.ack || !this.client) return;
        const kurz = id.substring(this.namespace.length + 1);
        try {
            if (kurz === 'communicate.response' || kurz === 'communicate.responseSilent') {
                let obj = String(state.val ?? '');
                if (obj.trim().startsWith('{')) obj = JSON.parse(obj);
                if (typeof obj === 'string') {
                    const m = obj.match(/^@(\S+)\s+([\s\S]+)$/);
                    obj = m ? { user: m[1], text: m[2] } : { text: obj };
                }
                if (kurz === 'communicate.responseSilent') obj.disable_notification = true;
                await this.senden(obj);
            } else if (kurz === 'communicate.responseJson') {
                await this.senden(JSON.parse(String(state.val)));
            }
            await this.setStateAsync(kurz, state.val, true);
        } catch (e) {
            this.log.error(`${kurz}: ${e.message}`);
        }
    }

    // ---------------- Meldungen aus dem eigenen Chat-Server (App Store, Gordon 27.12.2026) ----------------
    async meldungErhalten(m) {
        await this.setStateAsync('meldungen.offen', Number(m.offen) || 0, true);
        await this.setStateAsync(
            'meldungen.letzte',
            JSON.stringify({ von: m.von, ziel: m.ziel, grund: m.grund, text: m.text, datum: m.datum, id: m.id }),
            true,
        );
        if ((this.config.mailWeg || 'smtp') === 'aus') return;
        const z = k => t(this.lang, k);
        const wer = x => `${x.name}${x.kennung ? ` (@${x.kennung})` : ''}`;
        const zeit = new Date((m.datum || 0) * 1000).toLocaleString(this.lang === 'de' ? 'de-DE' : 'en-GB');
        const text = [
            z('mailMeldungKopf'),
            '',
            `${z('mailVon')}: ${wer(m.von)}`,
            `${z('mailZiel')}: ${wer(m.ziel)}`,
            `${z('mailGrund')}: ${m.grund}`,
            m.text ? `${z('mailNachricht')}: „${m.text}“` : '',
            `${z('mailZeit')}: ${zeit}`,
            '',
            `${z('mailWas')} ${String(this.config.chatLink || '').replace(/\/+$/, '')}/#meldungen`,
            '',
            '© GLX Tools · glx-tools.de',
        ]
            .filter(x => x !== '')
            .join('\n');
        try {
            await this.mailSenden(`GLX Chat: ${z('mailBetreff')} ${wer(m.ziel)}`, text, this.config);
        } catch (e) {
            this.log.warn(`${z('mailFehler')}: ${e.message}`);
        }
    }

    /** Verwalter-Adresse: Einstellung oder E-Mail des ersten Chat-Verwalters */
    mailEmpfaenger(cfg) {
        const an = String(cfg.mailAn || '').trim();
        if (an) return an;
        try {
            return (
                this.chatServer?.db?.feld(
                    "SELECT email FROM benutzer WHERE rolle='verwalter' AND aktiv=1 AND email<>'' ORDER BY id LIMIT 1",
                ) || ''
            );
        } catch {
            return '';
        }
    }

    async mailSenden(betreff, text, cfg) {
        const an = this.mailEmpfaenger(cfg);
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(an)) throw new Error(t(this.lang, 'mailKeinEmpfaenger'));
        const weg = cfg.mailWeg || 'smtp';
        if (weg === 'email') {
            const inst = String(cfg.mailInstanz || 'email.0').replace(/^system\.adapter\./, '');
            const r = await this.sendToAsync(
                inst,
                'send',
                { to: an, subject: betreff, text, ...(cfg.mailVon ? { from: cfg.mailVon } : {}) },
                { timeout: 20000 },
            );
            if (r && r.error) throw new Error(String(r.error));
            return an;
        }
        if (weg !== 'smtp') throw new Error(t(this.lang, 'mailAus'));
        if (!cfg.smtpHost) throw new Error(t(this.lang, 'mailKeinServer'));
        const nodemailer = require('nodemailer');
        const port = Number(cfg.smtpPort) || (cfg.smtpSicher ? 465 : 587);
        const tr = nodemailer.createTransport({
            host: String(cfg.smtpHost).trim(),
            port,
            secure: !!cfg.smtpSicher || port === 465,
            auth: cfg.smtpBenutzer
                ? { user: String(cfg.smtpBenutzer), pass: String(cfg.smtpPasswort || '') }
                : undefined,
            connectionTimeout: 15000,
            greetingTimeout: 15000,
            socketTimeout: 20000,
        });
        await tr.sendMail({ from: cfg.mailVon || cfg.smtpBenutzer || an, to: an, subject: betreff, text });
        return an;
    }

    // ---------------- sendTo ----------------
    async onMessage(msg) {
        if (!msg || !msg.command) return;
        const antwort = r => msg.callback && this.sendTo(msg.from, msg.command, r, msg.callback);
        const p = msg.message || {};
        try {
            switch (msg.command) {
                case 'help':
                    return antwort(HELP);
                case 'test': {
                    const c = new GlxBotClient({ url: p.url || this.config.url, key: p.botKey || this.config.botKey });
                    const me = await c.call('getMe');
                    return antwort({ result: `${t(this.lang, 'verbindungOk')}: ${me.first_name} (@${me.username})` });
                }
                // ----- Bot einrichten über das GLX-Chat-Konto (ohne Schlüssel kopieren)
                case 'kontoAnmelden': {
                    if (!this.konto) this.konto = new GlxKonto({ log: this.log, name: this.namespace });
                    let ziel = p.url || this.config.url;
                    if (this.chatServer && (!ziel || /^https?:\/\/(127\.0\.0\.1|localhost)/i.test(ziel)))
                        ziel =
                            String(this.config.externeAdresse || '').trim() ||
                            this.lanAdresse(Number(this.config.serverPort) || 8096);
                    const r = await this.konto.starten(ziel);
                    return antwort({
                        openUrl: r.login,
                        window: '_blank',
                        native: { url: r.basis, kontoStand: String(Date.now()) },
                    });
                }
                case 'kontoBots': {
                    const k = this.konto;
                    if (!k || (!k.konto && !k.flow)) return antwort([{ value: '', label: t(this.lang, 'kontoErst') }]);
                    // wartet, bis die Anmeldung im Browser bestätigt ist (höchstens 3 Minuten)
                    for (let i = 0; i < 180 && !k.konto && k.flow; i++) await new Promise(r => timer.timeout(r, 1000));
                    if (!k.konto) return antwort([{ value: '', label: t(this.lang, 'kontoErst') }]);
                    const bots = await k.bots();
                    return antwort([
                        { value: 'neu', label: `➕ ${t(this.lang, 'kontoNeu')}` },
                        ...bots.map(b => ({ value: String(b.id), label: `🤖 ${b.name} (@${b.username})` })),
                    ]);
                }
                case 'kontoUebernehmen': {
                    if (!this.konto?.konto) return antwort({ error: t(this.lang, 'kontoErst') });
                    if (!p.wahl) return antwort({ error: t(this.lang, 'kontoWahl') });
                    const r = await this.konto.uebernehmen(p.wahl, p.name);
                    return antwort({
                        native: {
                            url: r.basis,
                            botKey: r.key,
                            botWahl: '',
                            botInfo: `✅ ${r.bot.name} (@${r.bot.username}) – ${t(this.lang, 'kontoSpeichern')}${r.neuerSchluessel ? ` ⚠️ ${t(this.lang, 'kontoNeuerKey')}` : ''}`,
                            kontoStand: String(Date.now()),
                        },
                    });
                }
                case 'mailTest': {
                    const cfg = { ...this.config, ...p, smtpSicher: p.smtpSicher === true || p.smtpSicher === 'true' };
                    const an = await this.mailSenden(
                        'GLX Chat – Test',
                        `${t(this.lang, 'mailTestText')}\n\n© GLX Tools · glx-tools.de`,
                        cfg,
                    );
                    return antwort({ result: `${t(this.lang, 'mailTestOk')}: ${an}` });
                }
                case 'serverPruefen':
                    return antwort(await this.serverPruefen(p.adresse));
                case 'getUsers':
                    return antwort(
                        Object.values(this.users).map(u => ({
                            value: String(u.id),
                            label: `${u.firstName}${u.userName ? ` (@${u.userName})` : ''}`,
                            ...u,
                        })),
                    );
                case 'getChats':
                    return antwort(Object.values(this.chats));
                case 'deleteUser':
                    delete this.users[p.id ?? p];
                    await this.speichereBenutzer();
                    return antwort({ result: true });
                case 'ask':
                    return this.frage(msg, p);
                case 'call':
                    return antwort({ error: 'Anrufe gibt es in der GLX Cloud nicht.' });
                case 'editMessageText':
                case 'editMessageCaption':
                case 'editMessageMedia':
                case 'editMessageReplyMarkup':
                case 'deleteMessage':
                case 'pinChatMessage':
                case 'unpinChatMessage':
                    if (msg.command.startsWith('pin') || msg.command.startsWith('unpin')) {
                        await this.client.call(msg.command, {
                            chat_id: p.chatId ?? p.chat_id,
                            message_id: p.messageId ?? p.message_id,
                        });
                        return antwort({ result: 1 });
                    }
                    return antwort(await this.bearbeiten(msg.command, p));
                case 'answerCallbackQuery':
                    return antwort(await this.senden({ ...p, answerCallbackQuery: p.answerCallbackQuery || p }));
                case 'setChatMenu':
                case 'deleteChatMenu':
                case 'getChatMenu':
                case 'openChatMenu':
                case 'setMenuValues':
                case 'answerMenuAction':
                    return antwort({ result: await this.menue(msg.command, p) });
                default: {
                    const anzahl = await this.senden(
                        p && typeof p === 'object' && Object.keys(p).length ? p : msg.message,
                    );
                    return antwort(anzahl);
                }
            }
        } catch (e) {
            this.log.error(`sendTo ${msg.command}: ${e.message}`);
            antwort({ error: e.message });
        }
    }

    /** Menü-Befehle für GLX Chat Menü: Benutzer werden in Chat-IDs übersetzt. */
    async menue(befehl, p) {
        if (!this.client) throw new Error('Nicht verbunden');
        const q = { ...p };
        if (p.user || p.users) {
            // Bekannte Benutzer -> Chat-ID; Namen, die dem Bot noch nie geschrieben haben, löst die Cloud selbst auf (Anmeldename/E-Mail)
            const namen = []
                .concat(p.users || [], p.user || [])
                .flatMap(x => String(x).split(','))
                .map(s => s.trim().replace(/^@/, ''))
                .filter(Boolean);
            const bekannt = Object.values(this.users).filter(u => u.chatId);
            q.chat_ids = [];
            const fremd = [];
            for (const n of namen) {
                const k = n.toLowerCase();
                const u = bekannt.find(
                    x =>
                        String(x.userName).toLowerCase() === k ||
                        String(x.firstName).toLowerCase() === k ||
                        String(x.id) === n,
                );
                if (u) q.chat_ids.push(String(u.chatId));
                else fremd.push(n);
            }
            if (fremd.length) q.usernames = fremd;
            delete q.user;
            delete q.users;
            if (!q.chat_ids.length && !fremd.length) return befehl === 'getChatMenu' ? null : 0;
            if (!q.chat_ids.length) delete q.chat_ids;
        }
        if (befehl === 'openChatMenu' && (q.chat_ids || q.usernames)) {
            const ziele = [...(q.chat_ids || []), ...(q.usernames || [])];
            for (const id of ziele)
                await this.client.call('openChatMenu', {
                    ...q,
                    chat_ids: undefined,
                    usernames: undefined,
                    chat_id: id,
                });
            return ziele.length;
        }
        return this.client.call(befehl, q);
    }

    async frage(msg, p) {
        const antworten = [];
        const anzahl = await this.senden({ ...p, _antworten: antworten });
        if (!anzahl) return msg.callback && this.sendTo(msg.from, msg.command, '__timeout__', msg.callback);
        const ziele = this.empfaenger(p);
        const sek = Number(p.timeout) || Number(this.config.answerTimeoutSec) || 60;
        const f = {
            chatIds: ziele.map(String),
            messageIds: antworten.filter(Boolean).map(a => Number(a.message_id)),
            text: !(p.reply_markup && p.reply_markup.inline_keyboard),
            cb: r => msg.callback && this.sendTo(msg.from, msg.command, r, msg.callback),
        };
        f.timer = timer.timeout(() => {
            this.fragen = this.fragen.filter(x => x !== f);
            f.cb('__timeout__');
        }, sek * 1000);
        this.fragen.push(f);
    }
}

if (require.main !== module) {
    module.exports = options => new GlxChat(options);
} else {
    new GlxChat();
}
