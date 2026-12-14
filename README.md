# وصلة — Wasla

**Making communication easier for everyone.** A bilingual (Arabic-first, RTL / English LTR) accessibility communication web app. Plain HTML, CSS and JavaScript modules — no build step, no server code, no account.

## Live

https://profamrjamal.github.io/wasla/ (GitHub Pages; every push to `main` republishes it).

## Run it

Camera and microphone only work on `https://` or `http://localhost`, so don't open `index.html` as a file.

- **Mac:** double-click `start.command`, or run `python3 -m http.server 8080` in this folder and open http://localhost:8080
- **iPhone / iPad:** host the folder on any HTTPS static host (Netlify, GitHub Pages, Cloudflare Pages…), open it in Safari, then Share → *Add to Home Screen*.

## Pages

| Page | What it does | Technology |
|---|---|---|
| Welcome | Logo, tagline, Start, Settings, language switch | — |
| Home | Four large buttons + Sign Library + Emergency card | — |
| Sign Language → Speech | Live camera; recognised signs become Arabic text; read aloud | MediaPipe Hand Landmarker + k-NN classifier |
| Speech → Sign Language | Arabic/English speech or typed text → avatar performs recorded signs | Web Speech API + 2D canvas avatar |
| Speech → Text | Live transcription, 4 text sizes, copy, read aloud | Web Speech API + speechSynthesis |
| Settings | Profile + photo, language, sign language, voice/speed/test, large text, high contrast, simple mode, permission status, health info, save/restore/reset | localStorage |
| Sign Library | Add, train, preview, delete signs; export/import the library | — |

## How sign recognition works — and what it does not do

- **Hand tracking (AI model):** Google's MediaPipe Hand Landmarker, a neural network that finds 21 points on each hand, running in the browser (WebAssembly/WebGL). The first load needs the internet (`cdn.jsdelivr.net`, `storage.googleapis.com`, about 10 MB); after that the browser caches it. **Video never leaves the device and is never recorded.**
- **Sign classification:** a k-nearest-neighbours classifier over normalised hand shape + position, trained on samples recorded in the Sign Library. Each sign learns its own "close enough" threshold. Anything below it is reported as **"not recognized"**; nothing is ever guessed.
- **No ready-made Arabic Sign Language model ships.** No reliable, openly licensed ArSL model runs in the browser. The app starts with a 14-word starter vocabulary (مرحبا، شكرا، نعم، لا، من فضلك، مساعدة، ماء، طعام، ألم، طبيب، حمام، أحبك، أنا، أنت). Each word has to be recorded (3 × 2 seconds) before it can be recognised. Ideally a qualified ArSL signer records them once, uses **Export library**, and everyone else uses **Import library**.
- **Strengths and limits:** recognition works best on signs with a clear, held handshape. Signs that depend on long movement, facial expression or body contact are not modelled. To add more vocabulary, add a sign and train it. Letters (e.g. "ب") can be trained too, and the avatar then fingerspells words that have no sign of their own.
- **Avatar:** it replays the real recorded hand motion of each sign on a drawn character. Words with no recorded sign are shown dashed, and the avatar does not pretend to sign them.

## Speech

- Speech recognition uses the browser's Web Speech API: Chrome, Edge and Safari (iOS 14.5+). Firefox does not support it, and the app says so. Chrome sends audio to Google's speech service to transcribe it. This is explained in the app, and Wasla itself stores no audio.
- Text-to-speech uses the voices installed on the device. Arabic voices depend on the OS.

## Privacy

Everything (settings, profile photo, health info, sign library) is stored only in this browser's `localStorage`. Health information is shown only when the user opens the Emergency card and confirms. The app explains why it needs the camera or microphone before the browser asks for permission.

## Structure

```
index.html, manifest.webmanifest, assets/logo.svg, css/styles.css
js/app.js            router, back stack, page lifecycle
js/i18n.js           Arabic + English strings
js/store.js          settings persistence
js/ui.js             icons, toasts, dialogs, top bar, permission helpers
js/speech.js         TTS + speech-recognition wrapper
js/signs/hands.js    MediaPipe loader, features, camera
js/signs/classifier.js  k-NN with rejection
js/signs/library.js  vocabulary storage, import/export, text→sign matching
js/signs/avatar.js   2D signing avatar
js/pages/*.js        one file per page
```
