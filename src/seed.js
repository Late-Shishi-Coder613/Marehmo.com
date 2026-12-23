'use strict';
const D = '2026-12-17';
// e(id, name, url, categories, summary, body, values, extra)
const e = (id, name, url, cats, summary, body, values, extra) => Object.assign({
  id, name, url, cats: cats.split(' '), summary, body: body.trim(), keywords: '', status: 'published', lane: 'main',
  featured: false, added: D, checked: D, values: values || {} }, extra);
const Y = 'yes', N = 'no';
const gh = p => 'https://github.com/' + p;

module.exports = [
e('kosherjava', 'KosherJava Zmanim', 'https://kosherjava.com/', 'zmanim coding', 'The Java library behind a huge share of zmanim apps, with many shitos for each zman.', `
The place to start if your program needs zmanim. It calculates astronomical times and zmanim from a location, and handles Hebrew dates.

## Good to know
- It has been ported to many other languages. Look for a port before translating it yourself.
- The same site is home to the Zmanim Map, which shows zmanim for any spot you click.`,
{ platforms: ['any'], kind: 'library', price: 'free', jewish: Y, offline: Y, open: Y, account: N, languages: ['english'], code: ['Java'], license: 'LGPL-2.1', source: gh('KosherJava/zmanim'), alternatives: ['hebcal-core', 'kosher-zmanim-js', 'python-zmanim'] }, { featured: true }),
e('kosher-zmanim-js', 'KosherZmanim (JavaScript)', gh('BehindTheMath/KosherZmanim'), 'zmanim coding', 'KosherJava ported to TypeScript and JavaScript.', `
Use this when you want KosherJava’s calculations in a website or Node program.

\`\`\`
npm install kosher-zmanim
\`\`\`

## Good to know
The project describes itself as alpha and says not every method has been tested for accuracy. Pin the version you use and compare its output with a luach.`,
{ platforms: ['any'], kind: 'library', price: 'free', jewish: Y, offline: Y, open: Y, account: N, languages: ['english'], code: ['TypeScript', 'JavaScript'], license: 'LGPL-2.1', source: gh('BehindTheMath/KosherZmanim'), alternatives: ['hebcal-core', 'kosherjava'] }),
e('python-zmanim', 'python-zmanim', gh('pinnymz/python-zmanim'), 'zmanim coding', 'KosherJava ported to Python.', `
Calculates zmanim and Hebrew dates in Python, with a more Python-like interface than a straight translation.

## Good to know
The last code change was in November 2023.`,
{ platforms: ['any'], kind: 'library', price: 'free', jewish: Y, offline: Y, account: N, languages: ['english'], code: ['Python'], source: gh('pinnymz/python-zmanim'), alternatives: ['pyluach', 'kosherjava'] }),
e('kosherswift', 'KosherSwift', gh('Elyahu41/KosherSwift'), 'zmanim coding', 'KosherJava ported to Swift, for iPhone and Mac apps.', `
Calculates zmanim and Hebrew dates natively in Swift.`,
{ platforms: ['iphone', 'mac'], kind: 'library', price: 'free', jewish: Y, offline: Y, open: Y, account: N, languages: ['english'], code: ['Swift'], license: 'LGPL-2.1', source: gh('Elyahu41/KosherSwift'), alternatives: ['kosherjava'] }),
e('phpzmanim', 'PhpZmanim', gh('zachweix/PhpZmanim'), 'zmanim coding', 'KosherJava ported to PHP, for shul sites and WordPress plugins.', `
Useful when the site you are building already runs on PHP and you do not want to call an outside service.`,
{ platforms: ['any'], kind: 'library', price: 'free', jewish: Y, offline: Y, account: N, languages: ['english'], code: ['PHP'], source: gh('zachweix/PhpZmanim'), alternatives: ['kosherjava', 'hebcal-api'] }),
e('libzmanim', 'libzmanim', gh('yparitcher/libzmanim'), 'zmanim coding', 'Zmanim and Hebrew calendar in plain C, for small devices and e-readers.', `
A C library, which makes it a good fit for hardware projects and devices where Java or Python is too heavy.`,
{ platforms: ['any'], kind: 'library', price: 'free', jewish: Y, offline: Y, account: N, languages: ['english'], code: ['C'], source: gh('yparitcher/libzmanim'), alternatives: ['kosherjava'] }, { keywords: 'arduino esp32 embedded' }),
e('hebcal-api', 'Hebcal web APIs', 'https://www.hebcal.com/home/developer-apis', 'zmanim coding', 'Free web APIs for zmanim, Yomim Tovim, parsha, candle lighting and Hebrew dates. No key needed.', `
Ask a web address for a date and place and get the answer as JSON. There are also ready-made snippets for putting Shabbos times on a website.

## Good to know
- No registration and no API key.
- More than 90 requests in 10 seconds can get you a “Too Many Requests” error.
- Content is CC BY 4.0: you may use it, even commercially, if you credit Hebcal.com.
- Building in JavaScript? Hebcal itself suggests its library instead, which works offline.

## Useful pages
- [Jewish calendar API](https://www.hebcal.com/home/195/jewish-calendar-rest-api)
- [Zmanim API](https://www.hebcal.com/home/1663/zmanim-halachic-times-api)`,
{ platforms: ['any'], kind: 'api', price: 'free', jewish: Y, offline: N, account: N, languages: ['english', 'hebrew'], license: 'Content: CC BY 4.0', alternatives: ['hebcal-core', 'myzmanim-api', 'torahcalc'] }, { featured: true, keywords: 'rest json shabbos times' }),
e('hebcal-core', 'Hebcal JavaScript library', gh('hebcal/hebcal-es6'), 'zmanim coding', 'A complete Jewish calendar for JavaScript: Yomim Tovim, candle lighting, leining and more.', `
The same engine Hebcal uses, running inside your own program with no internet needed.

\`\`\`
npm install @hebcal/core
\`\`\`

## Good to know
The license is GPL-2.0, which puts conditions on programs you distribute with it.`,
{ platforms: ['any'], kind: 'library', price: 'free', jewish: Y, offline: Y, open: Y, account: N, languages: ['english', 'hebrew'], code: ['TypeScript', 'JavaScript'], license: 'GPL-2.0', source: gh('hebcal/hebcal-es6'), alternatives: ['kosher-zmanim-js', 'hebcal-api'] }),
e('myzmanim-api', 'MyZmanim API', 'https://www.myzmanim.com/apidemo.aspx', 'zmanim coding', 'Paid zmanim service for developers, covering millions of locations, with a 30-day trial.', `
Returns zmanim, Yom Tov, parsha, omer, fast days and Daf Yomi for a city, postal code or airport.

## Good to know
You pay by the number of locations used each month. Keep your key on a server, never in code that runs in the visitor’s browser.`,
{ platforms: ['any'], kind: 'api', price: 'paid', 'price-note': 'From $15 a month for 10 locations, or $40 for 100 (seen December 2026)', jewish: Y, offline: N, open: N, account: Y, languages: ['english'], alternatives: ['hebcal-api', 'kosherjava'] }),
e('torahcalc', 'TorahCalc', 'https://www.torahcalc.com/', 'zmanim seforim coding', 'Converts shiurim and middos, calculates gematria, and answers calendar and zmanim questions.', `
A calculator for learning: biblical and Talmudic units, gematria, Hebrew dates, zmanim and more.

## Good to know
There is a free [API](https://torahcalc.com/api) if you want the same answers inside your own program.`,
{ platforms: ['web'], kind: 'website', price: 'free', jewish: Y, offline: N, open: Y, account: N, languages: ['english'], license: 'GPL-3.0', source: gh('torahcalc/torahcalc') }, { keywords: 'gematria amah tefach kezayis units' }),
e('pyluach', 'pyluach', gh('simlist/pyluach'), 'zmanim coding', 'Python package for Hebrew dates and converting to and from the English date.', `
A focused choice when you need Hebrew dates but not zmanim.

\`\`\`
pip install pyluach
\`\`\``,
{ platforms: ['any'], kind: 'library', price: 'free', jewish: Y, offline: Y, account: N, languages: ['english', 'hebrew'], code: ['Python'], source: gh('simlist/pyluach'), alternatives: ['python-zmanim'] }),
e('my-hebrew-dates', 'My Hebrew Dates', gh('abe-101/myHebrewDates'), 'zmanim', 'Puts yahrzeits, birthdays and anniversaries by their Hebrew date into your normal calendar.', `
Your calendar app repeats events by the English date. This keeps the Hebrew date and syncs the right day each year.

## Good to know
The link goes to the project’s code and its setup instructions.`,
{ platforms: ['web'], kind: 'website', price: 'free', jewish: Y, offline: N, open: Y, languages: ['english'], code: ['Python'], license: 'GPL-3.0', source: gh('abe-101/myHebrewDates') }, { keywords: 'yahrtzeit yahrzeit birthday google calendar' }),

e('otzaria', 'Otzaria', 'https://otzaria.org/', 'seforim', 'Free Torah library for the computer, with thousands of seforim, fast search and offline use.', `
Read and search Gemara, meforshim and thousands of other seforim, with meforshim beside the text.

## Good to know
- Runs on Windows, Mac, Linux, Android and iPhone.
- A separate tool updates a computer that has no internet, using a USB stick.
- The code is public, but the license is for personal use rather than standard open source.`,
{ platforms: ['windows', 'mac', 'linux', 'android', 'iphone'], kind: 'program', price: 'free', jewish: Y, offline: Y, account: N, languages: ['hebrew'], license: 'Personal Use License', source: gh('Otzaria/otzaria'), alternatives: ['zayit', 'sefaria', 'orayta', 'otzar-hachochma'] }, { featured: true, keywords: 'אוצריא otzarya shas gemara library' }),
e('zayit', 'Zayit', 'https://zayitapp.com/', 'seforim', 'Free desktop program for learning, with commentaries side by side and a modern layout.', `
Opens seforim in tabs like a browser. Commentaries, targumim and sources open beside the text, and every panel can be moved or hidden.

## Good to know
The developers say it will stay free and non-commercial.`,
{ kind: 'program', price: 'free', jewish: Y, languages: ['hebrew'], source: gh('kdroidFilter/Zayit'), alternatives: ['otzaria', 'sefaria'] }, { keywords: 'זית gemara library' }),
e('sefaria', 'Sefaria', 'https://www.sefaria.org/', 'seforim', 'Large free online library of Torah texts with links between sources and many translations.', `
Click any line to see what quotes it and who explains it.

## Good to know
It includes translations and material from many kinds of contributors, so check who wrote what you are reading.`,
{ from: ['mixed'], platforms: ['web', 'android', 'iphone'], kind: 'website', price: 'free', jewish: Y, open: Y, languages: ['english', 'hebrew'], license: 'GPL-3.0', source: gh('Sefaria/Sefaria-Project'), alternatives: ['otzaria', 'zayit', 'alhatorah'] }),
e('sefaria-api', 'Sefaria API and data', 'https://developers.sefaria.org/', 'seforim coding', 'Torah texts and the links between them, ready to use in your own program.', `
Ask for any source by name and get the text back, or download the whole database.

## Good to know
- Sefaria says access will soon need a free API key.
- The [full export](https://github.com/Sefaria/Sefaria-Export) is about 26 GB across 85,000 files.`,
{ from: ['mixed'], platforms: ['any'], kind: 'api', price: 'free', jewish: Y, offline: N, languages: ['english', 'hebrew'], source: gh('Sefaria/Sefaria-Export') }, { keywords: 'rest json dataset texts' }),
e('hebrewbooks', 'HebrewBooks', 'https://hebrewbooks.org/', 'seforim', 'Scanned seforim to read online or download as PDF.', `
The first place to look for an old or out-of-print sefer.`,
{ platforms: ['web'], kind: 'website', price: 'free', jewish: Y, account: N, languages: ['english', 'hebrew'], alternatives: ['otzar-hachochma'] }, { keywords: 'pdf scans hebrew books', checked: '' }),
e('alhatorah', 'AlHaTorah', 'https://alhatorah.org/', 'seforim', 'Online Mikraos Gedolos and study tools for Tanach and Shas.', `
Choose which meforshim sit around the text and compare them.`,
{ platforms: ['web'], kind: 'website', price: 'free', jewish: Y, languages: ['english', 'hebrew'], alternatives: ['sefaria'] }, { keywords: 'mikraos gedolos chumash rashi' }),
e('otzar-hachochma', 'Otzar HaChochma', 'https://www.otzar.org/', 'seforim', 'The big paid library: about 156,000 scanned and searchable seforim.', `
Sold as a hard drive for your own computer or as an online subscription.

## Good to know
Many yeshivos and libraries already have it, so ask before you buy.`,
{ kind: 'program', price: 'paid', 'price-note': 'See the official price list', jewish: Y, open: N, languages: ['hebrew'], alternatives: ['otzaria', 'hebrewbooks'] }, { keywords: 'אוצר החכמה otzar hachochmah' }),
e('orayta', 'Orayta', gh('moshewagner/orayta-qt'), 'seforim', 'Older open-source seforim reader based on the Toras Emes library.', `
Light, and has packages for Ubuntu and Debian. For most people Otzaria is the newer choice.`,
{ platforms: ['linux', 'windows'], kind: 'program', price: 'free', jewish: Y, offline: Y, open: Y, account: N, languages: ['hebrew', 'english'], license: 'GPL-2.0', source: gh('moshewagner/orayta-qt'), alternatives: ['otzaria'] }, { lane: 'odds' }),

e('qin-kaveet', 'Field Notes: Qin F21 Pro', 'https://kaveet.github.io/dumbphones/qin-f21-pro/introduction.html', 'phones', 'Clear English guide to the Qin F21 Pro: software versions, flashing and US bands.', `
The friendliest starting point if you have just bought one.

## Before you start
This guide is for phones with the MT6761 (Helio A22) chip only. Phones with the MT8766 chip are different, and following the wrong steps can ruin them.`,
{ platforms: ['keypad'], kind: 'guide', price: 'free', jewish: N, account: N, languages: ['english'], alternatives: ['qin-notes', 'qin-doov-hacking'] }, { featured: true, keywords: 'f21 pro duoqin bands root' }),
e('qin-roms-ashivered', 'Android custom ROMs by AshiVered', gh('AshiVered/Android-custom-ROMs'), 'phones', 'Collection of Qin ROMs, including LineageOS 18.1 and a multilingual F21 Pro build.', `
Each ROM comes with a download and, for most, steps for building it yourself.

## Before you start
- The author says everything is at your own risk.
- Make a full backup first. Flashing can erase the phone or stop it from starting.
- The downloads are on Yandex Disk, which your filter may block.`,
{ platforms: ['keypad'], kind: 'rom', price: 'free', account: N, languages: ['english'], source: gh('AshiVered/Android-custom-ROMs'), alternatives: ['jhub', 'qin-doov-hacking'] }, { featured: true, keywords: 'qin f21 pro 1s lineageos google rom collection' }),
e('jhub', 'JHub (KosherHub)', gh('QinFrance/KosherHub'), 'phones lists', 'Catalog of kosher phones, Android apps and ROMs, with checked downloads.', `
Covers the phone side in depth: devices, apps, ROMs and guides. Anyone can propose an addition on GitHub.

## Good to know
Its website needs a recent browser.`,
{ platforms: ['web'], kind: 'community', price: 'free', jewish: Y, account: N, languages: ['english', 'hebrew'], code: ['Kotlin'], source: gh('QinFrance/KosherHub') }, { keywords: 'qin roms apk collection' }),
e('qin-notes', 'Notes on the Qin F21 Pro', gh('AlikornSause/Notes-on-QIN-F21-PRO'), 'phones', 'Long, detailed notes on versions, backups, rooting, debloating and ROMs.', `
Explains the different hardware and ROM versions, then walks through backing up and changing the phone.

## Good to know
The author saw the standard ROMs contacting servers in China. The author also says some of the notes may be wrong, so double-check before flashing.`,
{ platforms: ['keypad'], kind: 'guide', price: 'free', jewish: N, languages: ['english'], alternatives: ['qin-kaveet', 'qin-doov-hacking'] }, { keywords: 'duoqin root magisk brom' }),
e('qin-doov-hacking', 'Qin/Doov Hacking', gh('xsmh/qin-doov-hacking'), 'phones', 'Guide and tools for backing up, unlocking and changing Qin and Doov phones.', `
Covers more models than the F21 Pro guides and uses a ready-made Linux USB stick, so the tools do not need to be set up on your own computer.`,
{ platforms: ['keypad'], kind: 'guide', price: 'free', jewish: N, languages: ['english'], alternatives: ['qin-kaveet'] }, { keywords: 'r77 f22 bootloader' }),
e('duo-bands', 'duo-bands', gh('flipphoneguy/duo-bands'), 'phones', 'One modem firmware with both EU and US LTE bands for the Qin F21 Pro and Tiq M5.', `
Lets one phone work properly in both places with nothing to switch.

## Before you start
Not for the F21 Pro v3. The developer warns that the older band tool ruins the modem on a v3, which has a red charging port and a serial number starting F21PMQC25.`,
{ platforms: ['keypad'], kind: 'rom', price: 'free', account: N, languages: ['english'], source: gh('flipphoneguy/duo-bands') }, { keywords: 'signal t-mobile volte chutz laaretz' }),
e('bands-swap', 'Bands Swap', gh('flipphoneguy/f21_bands_swap'), 'phones', 'Older app for switching a rooted Qin F21 Pro between US and original bands.', `
The developer now says to use duo-bands instead, because it carries both sets of bands at once.`,
{ platforms: ['keypad'], kind: 'program', price: 'free', languages: ['english'], source: gh('flipphoneguy/f21_bands_swap'), alternatives: ['duo-bands'] }, { lane: 'odds' }),
e('dumberkit-phone', 'DumberKit Phone', gh('lbockaj/DumberKit-Phone'), 'phones', 'Phone app made for keypads: dial, answer and call back without touching the screen.', `
Built on Fossify Phone and laid out for a 480×640 screen. Touch is switched off inside the app, so it cannot dial from your pocket.

## See also
The same developer makes [Messages](https://github.com/lbockaj/DumberKit-Messages) and [Calculator](https://github.com/lbockaj/DumberKit-Calculator).`,
{ platforms: ['keypad', 'android'], kind: 'program', price: 'free', jewish: N, offline: Y, account: N, languages: ['english'], source: gh('lbockaj/DumberKit-Phone') }, { keywords: 't9 dialer qin doov' }),
e('kosher-sms-converter', 'Kosher Phone SMS Converter', 'https://pythonivelt.github.io/kosher-sms-converter/', 'phones', 'Moves your texts and pictures between kosher phones that save backups differently.', `
Choose the backup from your old phone and get a file the new one can read. It runs in your browser and the messages stay on your device.

## Works with
Fig, Wonder, Pom, TAK, Keyphone and the SMS Backup & Restore app. It can also read backups from Buggy Backup, but not make them.

A computer is best for large backups.`,
{ platforms: ['web'], kind: 'website', price: 'free', jewish: Y, account: N, languages: ['english'], source: gh('pythonivelt/kosher-sms-converter') }, { featured: true, keywords: 'messages mms switch phone' }),
e('smart-kosher-phone', 'Smart Kosher Phone', gh('Ani-yakhol/Smart-Kosher-Phone'), 'phones', 'Makes a Windows computer act as a Bluetooth headset for your phone, even a kosher one.', `
The phone thinks it is connected to a hands-free kit, so you can handle calls from the computer.

## Good to know
The instructions are in Hebrew and expect you to run or build it yourself with Python.`,
{ platforms: ['windows'], kind: 'program', price: 'free', jewish: Y, languages: ['hebrew'], code: ['Python'], source: gh('Ani-yakhol/Smart-Kosher-Phone') }, { keywords: 'bluetooth calls dialer' }),
e('siddur-single-file', 'Siddur in one file', gh('lowi-kr/Siddur'), 'phones seforim', 'Weekday siddur and Tehillim as one 3.7 MB file that opens on many kosher phones.', `
Copy the file to the phone and open it. There is nothing to install, because it is one HTML page made for small screens.`,
{ platforms: ['web', 'keypad'], kind: 'program', price: 'free', jewish: Y, offline: Y, account: N, languages: ['english', 'hebrew'], source: gh('lowi-kr/Siddur') }, { keywords: 'mindphone davening tehillim html' }),

e('ca-netfree', 'Filter certificates for rooted Android', gh('Sivan22/ca-netfree'), 'filters phones', 'Magisk module that makes apps trust the Netfree, Rimon, NetSpark or Hadran certificate.', `
Fixes the “no connection” errors that apps show behind a filter because they do not recognise its certificate. It does not remove or get around the filter.

## Good to know
Needs a rooted phone with Magisk and Android 13 or older. There is a [separate version](https://github.com/Sivan22/ca-netfree-android14) for Android 14 and 15.`,
{ platforms: ['android'], kind: 'program', price: 'free', jewish: Y, account: N, languages: ['english'], source: gh('Sivan22/ca-netfree') }, { keywords: 'ssl certificate root' }),
e('abloq', 'A Bloq (SecureGuard MDM)', gh('sesese1234/SecureGuardMDM'), 'filters phones', 'Locks down an Android phone: choose which apps are allowed and block changes.', `
Sets rules the phone itself enforces, such as no factory reset and no installing apps, and can replace the home screen with approved apps only.

## Before you start
Read the instructions fully first. It is meant to be hard to undo.`,
{ platforms: ['android'], kind: 'program', price: 'free', jewish: Y, languages: ['english', 'hebrew'], source: gh('sesese1234/SecureGuardMDM') }, { keywords: 'kosher phone lockdown mdm' }),
e('kosher-code', 'Kosher Code', 'https://koshercode.netlify.app/', 'filters coding lists', 'Programming resources that Netfree has already reviewed.', `
Saves searching for a tutorial only to find that half of it is blocked.`,
{ platforms: ['web'], kind: 'community', price: 'free', jewish: Y, account: N, languages: ['hebrew'], open: Y, license: 'MIT', source: gh('shayaulman/kosher-code') }, { keywords: 'learn programming tutorials' }),

e('dicta-nakdan', 'Dicta Nakdan', 'https://nakdan.dicta.org.il/', 'hebrew', 'Adds nikud to Hebrew text automatically.', `
Paste text, get it back with nikud, then correct any word it guessed wrong. Always proofread before printing.`,
{ platforms: ['web'], kind: 'website', price: 'free', jewish: Y, offline: N, languages: ['hebrew'] }, { featured: true, keywords: 'nekudos vowels ניקוד' }),
e('dicta', 'Dicta', 'https://dicta.org.il/', 'hebrew seforim', 'Free tools for analysing and searching Hebrew and Torah texts.', `
The group behind the Nakdan. Its site links to all of its tools.`,
{ platforms: ['web'], kind: 'website', price: 'free', jewish: Y, offline: N, languages: ['english', 'hebrew'] }),
e('culmus', 'Culmus fonts', 'https://culmus.sourceforge.io/', 'hebrew', 'Free Hebrew fonts in fifteen families, several with full nikud support.', `
Includes Frank Ruehl, Nachlieli, Miriam Mono and others in OpenType format. Made first for Linux.`,
{ platforms: ['any'], kind: 'data', price: 'free', jewish: Y, offline: Y, account: N, languages: ['hebrew'] }, { keywords: 'font typing kuntres chaburah' }),
e('tesseract', 'Tesseract OCR', gh('tesseract-ocr/tesseract'), 'hebrew coding', 'Turns pictures of text into text you can edit. Reads Hebrew and Yiddish.', `
A CLI tool that many other programs use underneath. Clean, printed letters work best.

## Good to know
Install the Hebrew (heb) or Yiddish (yid) language data as well as the program.`,
{ platforms: ['windows', 'mac', 'linux'], kind: 'program', price: 'free', jewish: N, offline: Y, open: Y, account: N, license: 'Apache-2.0', code: ['C++'], source: gh('tesseract-ocr/tesseract') }, { keywords: 'scan pdf text recognition' }),

e('localsend', 'LocalSend', 'https://localsend.org/', 'files', 'Sends files between phones and computers on the same network, without internet.', `
Like AirDrop, but for every system. Open it on both devices and choose who receives.`,
{ platforms: ['windows', 'mac', 'linux', 'android', 'iphone'], kind: 'program', price: 'free', jewish: N, offline: Y, open: Y, account: N, source: gh('localsend/localsend'), alternatives: [] }, { keywords: 'airdrop transfer wifi' }),

e('scrcpy', 'scrcpy', gh('Genymobile/scrcpy'), 'phones computer', 'Shows an Android phone on your computer and lets you control it by mouse and keyboard.', `
Good for phones with tiny screens or awkward keypads. Works by USB or over the network after USB debugging is turned on.`,
{ platforms: ['windows', 'mac', 'linux'], kind: 'program', price: 'free', jewish: N, offline: Y, open: Y, account: N, languages: ['english'], license: 'Apache-2.0', source: gh('Genymobile/scrcpy') }, { keywords: 'mirror screen android qin' }),
e('mtkclient', 'mtkclient', gh('bkerler/mtkclient'), 'phones computer', 'Backs up, unlocks and flashes phones with MediaTek chips, including the Qin F21 Pro.', `
The tool most of the Qin guides rely on.

## Before you start
Make a full backup before you write anything. A wrong write can permanently ruin a phone.`,
{ platforms: ['windows', 'mac', 'linux'], kind: 'program', price: 'free', jewish: N, offline: Y, account: N, languages: ['english'], code: ['Python'], source: gh('bkerler/mtkclient') }, { keywords: 'mediatek bootloader dump flash brom' }),
e('sevenzip', '7-Zip', 'https://www.7-zip.org/', 'computer', 'Opens and makes ZIP, 7z, RAR and most other archive files.', `
Opens nearly any compressed file. RAR files can be opened but not created.`,
{ platforms: ['windows'], kind: 'program', price: 'free', jewish: N, offline: Y, open: Y, account: N }, { keywords: '7zip unzip rar extract compress' }),
e('sumatrapdf', 'Sumatra PDF', 'https://www.sumatrapdfreader.org/', 'computer', 'Tiny, fast PDF and e-book reader for Windows.', `
Opens large scanned seforim quickly on old computers. There is a portable version that runs from a USB stick.`,
{ platforms: ['windows'], kind: 'program', price: 'free', jewish: N, offline: Y, open: Y, account: N }, { keywords: 'pdf reader portable' }),
e('libreoffice', 'LibreOffice', 'https://www.libreoffice.org/', 'computer hebrew', 'Free replacement for Word, Excel and PowerPoint, with right-to-left support.', `
Opens and saves Microsoft Office files. Turn on support for right-to-left languages in its language settings to type Hebrew comfortably.`,
{ platforms: ['windows', 'mac', 'linux'], kind: 'program', price: 'free', jewish: N, offline: Y, open: Y, account: N, languages: ['english', 'hebrew'] }, { keywords: 'word docx excel office chaburah' }),

e('jtech-forums', 'JTech Forums', 'https://jtechforums.org/', 'lists phones filters', 'The main English forum for kosher phones, filters and frum tech.', `
Search here when a phone or filter question is too specific for anywhere else.`,
{ platforms: ['web'], kind: 'community', price: 'free', jewish: Y, languages: ['english'], alternatives: ['mitmachim-top'] }, { featured: true, checked: '', keywords: 'jtechforums forum' }),
e('mitmachim-top', 'Mitmachim Top', 'https://mitmachim.top/', 'lists phones filters', 'Large Hebrew tech forum, home to many kosher phone ROMs and programs.', `
Many projects are announced here first. It asks visitors to verify themselves before entering.`,
{ platforms: ['web'], kind: 'community', price: 'free', jewish: Y, languages: ['hebrew'], alternatives: ['jtech-forums'] }, { keywords: 'מתמחים טופ forum' }),
e('fmhy', 'FMHY', 'https://fmhy.net/', 'lists', 'Huge general list of free software and websites.', `
The model for how a big list can stay fast to scan. It is made for the general public, so it is not filtered for a frum reader, and it includes piracy.`,
{ platforms: ['web'], kind: 'community', price: 'free', jewish: N, account: N, languages: ['english'] }, { status: 'draft', keywords: 'freemediaheckyeah' })
];
