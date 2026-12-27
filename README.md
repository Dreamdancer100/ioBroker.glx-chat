🌍 Languages: [🇺🇸 English](README.md) | [🇩🇪 Deutsch](README.de.md)

<div align="center">

<img src="icon.png" width="160" alt="GLX Chat ioBroker-Adapter">

# GLX Chat ioBroker-Adapter

### Your smart home in your own messenger

![Platform](https://img.shields.io/badge/Platform-ioBroker-3399CC) ![Languages](https://img.shields.io/badge/Languages-DE_|_EN-blue) ![made by](https://img.shields.io/badge/made_by-Dreamdancer100-ff69b4)

</div>

---

## ⬇️ Download

👉 Latest version: [Releases](../../releases/latest)  
👉 Shop and licences: [glx-tools.de](https://glx-tools.de/product/glx-chat-adapter/)

---

## 📸 Screenshots

<p align="center">
<a href="screenshots/01.png"><img src="screenshots/01.png" width="49%" alt="Smart home messages and buttons in the chat" title="Smart home messages and buttons in the chat"></a>
<a href="screenshots/02.png"><img src="screenshots/02.png" width="49%" alt="Bot and interface for ioBroker" title="Bot and interface for ioBroker"></a>
<a href="screenshots/03.png"><img src="screenshots/03.png" width="49%" alt="The built-in chat server: groups like Telegram" title="The built-in chat server: groups like Telegram"></a>
</p>

## 📖 About GLX Chat ioBroker-Adapter

The GLX Chat adapter connects your ioBroker with GLX Chat, your own messenger. Your smart home sends you messages, pictures and files in the chat, and you switch things with a message or a button. Everything the well-known Telegram adapter does, but through your own server.

### With or without GLX Cloud

If you have a GLX Cloud, the adapter connects to its Chat module. Otherwise switch on the built-in chat server: GLX Chat then runs right inside ioBroker, you open the chat page in the browser, ideally the [GLX Browser](https://github.com/Dreamdancer100/GLX-Browser-Windows), and create your account.

### Set up without copying keys

Enter the address, “Sign in with GLX Chat”, confirm in the browser, choose or create a bot, done.

### Send and receive like Telegram

Formatted text, pictures, files, locations and buttons, to everyone or to single users. With “ask” you ask a question and wait for the answer. Incoming messages land in states, also with text2command and /state commands.

### Easy keyboard

Enable GLX Chat for a state in the ioBroker admin via the cog and send /cmds to the chat: all enabled states appear as buttons.

### Reachable on the go

A built-in guide shows two ways: DynDNS or your own domain with subdomain and proxy, plus the button “Reachable from outside?”.

### Several bots, several instances

Each instance gets its own bot, for example for home, Proxmox and 3D printer. The bot chat shows live whether ioBroker is running. Settings in all 11 ioBroker languages.

---

## 🧩 System requirements

- ioBroker (Node.js 22 or newer, js-controller 6.0.11 or newer, admin 7.6.20 or newer) and a GLX Cloud server with the Chat module or the adapter’s built-in chat server

---

## 🧪 Trial & licence

Free and open source (MIT License).

---

## 🔗 More about this product

👉 [glx-tools.de](https://glx-tools.de/product/glx-chat-adapter/)  
Support: **info@glx-tools.de**

---

## 💬 The GLX Chat family

- [GLX Chat cloud module](https://github.com/Dreamdancer100/GLX-Cloud-Server/blob/main/Module/Chat/README.md) – the messenger in your GLX Cloud
- [GLX Chat Windows](https://github.com/Dreamdancer100/GLX-Chat-Windows) – own program for Windows
- [GLX Chat Android](https://github.com/Dreamdancer100/GLX-Chat-Android) – the phone app
- [GLX Chat ioBroker adapter](https://github.com/Dreamdancer100/ioBroker.glx-chat) – smart home and built-in chat server
- [GLX Chat Menu](https://github.com/Dreamdancer100/ioBroker.glx-chat-menue) – button menus with editor for ioBroker
- [GLX Chat Relay](https://github.com/Dreamdancer100/GLX-Chat-Relay) – nodes for Node-RED

🔎 [All GLX programs on GitHub](https://github.com/search?q=user%3ADreamdancer100+topic%3Aglx-tools&type=repositories)

---

## Changelog
<!--
    Placeholder for the next version (at the beginning of the line):
    ### **WORK IN PROGRESS**
-->
### 0.3.3 (2026-12-27)
- Own chat server: report a person or message with a reason. The report goes to the chat administrator (in Saved messages, by e-mail via SMTP or the email adapter, and in the state `meldungen.offen`). Block people, delete your own account, new settings tab "Reports".

### 0.3.2 (2026-12-22)
- Fixed: instance settings could not be opened in admin ("window.CryptoJS is undefined"). Bot key and password are no longer encrypted by admin (they stay protected from other adapters); existing values are converted automatically on the next start.

### 0.3.1 (2026-12-15)
- Maintenance release for the ioBroker repository: requires Node.js 22, js-controller 6.0.11 and admin 7.6.20 or newer. Timers are managed by the adapter, settings page available in all languages.

### 0.3.0 (2026-12-14)
- New: own chat server – GLX Chat runs without GLX Cloud directly in ioBroker (port 8096). Create your account in the browser, the bot for ioBroker sets itself up. Guide "Make it reachable on the go" (DynDNS or own domain) with links and a check button.

Older changes can be found in [CHANGELOG_OLD.md](CHANGELOG_OLD.md).

## License
MIT License

Copyright (c) 2026 Dreamworld GLX Tools <info@glx-tools.de>

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

---

<div align="center">Made with ❤️ by **Dreamdancer100**</div>
