'use strict';
// The starting configuration. After first run everything lives in data/site.json and is edited from /admin/.

const opt = (id, label, extra) => Object.assign({ id, label }, extra);

const strings = {
  searchPlaceholder: 'What do you need? Use your own words',
  search: 'Search',
  browseAll: 'Browse everything',
  settings: 'Settings',
  filters: 'Filters',
  filterHint: 'Click once for “only these”, again for “not these”, a third time to clear.',
  category: 'Category',
  allCategories: 'All categories',
  sort: 'Sort',
  sortBest: 'Best match',
  sortName: 'Name',
  sortNew: 'Newest first',
  sortChecked: 'Recently checked',
  results: 'results',
  result: 'result',
  smartLabel: 'Search by meaning',
  smartHelp: 'Understands ordinary questions, also in עברית and Yiddish. A small AI on our own server does this, so it gets to see what you search for. We don’t save it or pass it on. Off means searching stays on your device. Copies without it just use the normal search.',
  scrollCue: 'See how it works',
  tourLeft: 'left on the list',
  tourAll: 'Browse everything',
  tourResults: 'See all the results',
  tourSee: 'See them',
  tourExplore: 'Go exploring',
  tourSettings: 'All the settings',
  tourNoScript: 'Settings need JavaScript, which is turned off here.',
  tourColors: 'Colors',
  tourSize: 'Text size',
  tourLanguages: 'Only show me things in',
  closest: 'No exact match. These are the closest.',
  noResults: 'Nothing matches. Remove a filter or try a different word.',
  noResultsBuild: 'If you searched properly and nothing came up, you may be the first one to need it.',
  paidHidden: 'paid hidden',
  sourceHidden: 'hidden because of who made them',
  sourceTitle: 'Hidden because of who made them',
  sourceIntro: 'These are left out of lists until you allow them in Settings.',
  sourceSettings: 'Who it comes from',
  sourceHelp: 'Untick what you do not want to see. Most entries have no mark and always show. Searches still tell you how many were hidden.',
  oddsHidden: 'in “Odds and ends” hidden',
  languageHidden: 'hidden because of the languages you picked',
  bestHidden: 'The best match is hidden.',
  goneOne: 'There is a match, but it is hidden',
  goneMany: 'There are {n} matches, but they are hidden',
  personalHidden: 'hidden by your settings',
  show: 'Show',
  clear: 'Clear all',
  copyLink: 'Copy link to this search',
  copied: 'Link copied',
  saveSearch: 'Save this search',
  savedSearches: 'Saved searches',
  openSite: 'Open the site',
  details: 'Details',
  forumOpen: 'Discuss on JTech Forums',
  forumAsk: 'Is there a JTech Forums topic about this?',
  forumTell: 'Send us the link',
  forumPaste: 'Paste the link to the topic here',
  forumReason: 'There is a JTech Forums topic about it',
  tipForum: 'Opens JTech Forums, an independent website. We are not affiliated with JTech Forums in any way and are not responsible for its content.',
  forumLeave: 'You are leaving this site',
  forumLeaveText: 'JTech Forums is an independent website. We are not affiliated with it in any way and are not responsible for its content. Do you want to go there?',
  forumGo: 'Go to JTech Forums',
  forumStay: 'Stay here',
  heldAsked: 'Times we asked before opening JTech Forums',
  tipForumTell: 'Opens our form, so you can paste the link to the topic. The link is sent to us only. We are not affiliated with JTech Forums.',
  filterStatus: 'Does it work with your filter?',
  filterStatusNote: 'If you have one of these, please press yes or no. Filter plans differ, so it may not be the same for you.',
  fewAnswers: 'Not known yet',
  notSaved: 'That didn’t go through. Try again in a minute.',
  tipSay: 'Tell everyone whether it works with this filter. Press it again to take your answer back.',
  alternatives: 'Alternatives',
  andMore: 'and {n} more',
  related: 'More in this category',
  lastChecked: 'Link last checked',
  notChecked: 'Not checked yet',
  added: 'Added',
  star: 'Like',
  starred: 'Liked',
  surpriseMe: 'Show me something random',
  more: 'Show me more',
  worthALook: 'Worth a look',
  seenAll: 'You have seen everything. Know something that is missing?',
  seeAllIdeas: 'See all ideas',
  paid: 'Paid',
  yes: 'Yes',
  no: 'No',
  any: 'Any',
  works: 'Works',
  partly: 'Sometimes works',
  blocked: 'Doesn’t work',
  untested: 'Untested',
  notBlocked: 'Not known to be blocked',
  paidTitle: 'Paid tools',
  catHidden: 'hidden, from:',
  oddsTitle: 'Odds and ends',
  oddsIntro: 'Outdated, replaced or narrowly useful things. Kept because someone will need them.',
  ownNotes: 'Written by this site, not by the project. If something is wrong or missing, tell us with the button at the top.',
  aboutTitle: 'From their website',
  aboutNote: 'Copied from the website’s own page, with pictures turned into links.',
  usedWithPermission: 'Used with permission.',
  docsTitle: 'More docs',
  docsNote: 'The project’s own documents, kept on this site so you can read them without leaving it.',
  docNote: 'This page is the project’s own document, copied with links adjusted and pictures turned into links.',
  backTo: 'Back to',
  moreBy: 'More by {maker}',
  readmeTitle: 'README',
  readmeDocsTitle: 'README and docs',
  readmeNote: 'The project’s own README, copied with links adjusted and pictures turned into links.',
  readmeUpdated: 'Copied on',
  readmeLink: 'Read the project’s own README',
  original: 'Original',
  license: 'License',
  report: 'Fix or add something',
  reportReason: 'What is it about?',
  reportText: 'What should we fix or add?',
  reportContact: 'How to reach you (optional)',
  reportSend: 'Send it',
  reportThanks: 'Thank you, we got it. This site gets better because of people like you.',
  contextNote: 'Sent with it: which page and button you used, and what you searched for there. Nothing about you.',
  privateNote: 'Please leave out names, phone numbers and anything else private, yours or anybody else’s.',
  noReply: 'We read everything but can’t write back.',
  contactUse: 'If you tell us how to reach you, we use it only to answer you.',
  privacyLink: 'Your privacy',
  privacyEmail: 'You can also email us:',
  betaTag: 'Beta',
  offlineLabel: 'Works without internet',
  offlineAsk: 'Use this site without internet too? Uses about {mb} MB.',
  heldOffline: 'A copy of the site, for using it without internet',
  heldBarClosed: 'That you closed the offline bar, so it doesn’t come back',
  heldNoCount: 'That you don’t want your visits counted',
  countTitle: 'Counting visits',
  countYes: 'Visits from this browser are counted, with nothing that says who you are (see “Counting visits” below).',
  countNo: 'Visits from this browser are not counted, because you said so.',
  countBrowserNo: 'Visits from this browser are not counted, because your browser asks websites not to track it.',
  countStop: 'Don’t count my visits',
  countStart: 'Count my visits again',
  tipCountStop: 'Stops counting your visits on this browser. Your browser remembers that you said no.',
  heldWaiting: 'Likes, answers or messages waiting to be sent',
  offlineMore: 'How it works',
  offlineNo: 'No thanks, don’t ask again',
  offlineHelp: 'Keeps a copy of the whole site on this device, about {mb} MB, and updates it whenever you’re back online.',
  offlineSaving: 'Saving pages on this device: {n} of {t}',
  offlineDone: 'Done. The site now works without internet on this device.',
  offlineRemoved: 'Turned off. The copy on this device is deleted.',
  offlineFailed: 'That didn’t work. Check your connection and try again.',
  offlineHeld: 'Saved. It will be sent when you’re back online.',
  betaTip: 'The site is new and still being tested. Tell us what goes wrong.',
  askEach: 'I have a way to do this',
  wayTitle: 'You have a way to do this',
  wayIntro: 'Thank you! Below is the part you said you can help with. Tell us how you would do it. It has to be fully legal, here in the UK too.',
  wayText: 'How would you do it?',
  waySend: 'Send it',
  wayContact: 'Your email address (optional)',
  wayBadEmail: 'That email address doesn’t look right. Check it, or leave the box empty.',
  wayPrivate: 'Leave anything private out of your message. Your email address is optional, and we use it only to answer you about this.',
  wayThanks: 'Got it, thank you. We read every one and will look into it properly.',
  keepTitle: 'Remember this on your device?',
  keepAsk: 'Your settings and likes stay in this browser and nowhere else. If you say no the site still works, but they are lost when you refresh or go to another page.',
  keepYes: 'Yes, remember',
  keepNo: 'No, don’t',
  deviceTitle: 'What this device remembers',
  deviceHolds: 'This browser is keeping:',
  deviceYes: 'What you choose is remembered in this browser.',
  deviceNo: 'Nothing is being kept. What you choose is lost when you refresh or go to another page.',
  forgetAll: 'Forget everything',
  tipForget: 'Deletes everything this site keeps in this browser, straight away.',
  saveMine: 'Give me a copy',
  heldLikes: 'Things you liked',
  heldVotes: 'Ideas you voted for',
  heldAnswers: 'Filter answers',
  heldSearches: 'Searches you saved',
  heldSeen: 'Pages you opened',
  heldSettings: 'Settings you changed',
  tipHome: 'Back to the home page.',
  tipSuggest: 'Ask for a program, a website or a change to this site, and vote on other people’s ideas.',
  tipSettings: 'Choose what you see, your filter, your devices and how the site looks. Saved only on this device.',
  tipSearch: 'Type a word, or just ask, like “how do I get a file past my filter”. It looks in names, descriptions and the problems each thing solves. Small spelling mistakes are fine.',
  tipSurpriseMe: 'Opens a random entry, starting with ones you have not opened yet.',
  tipSurprise: 'Swaps this for another one.',
  tipMore: 'Adds more to the end of this list.',
  tipStar: 'Shows others that this is good. No account needed. Press again to undo.',
  tipVote: 'Says that you want this too. The most wanted ideas get looked at first. Press again to undo.',
  tipOpen: 'Leaves this site and goes to the official website. Your filter may block it.',
  tipFix: 'Tell us about a mistake, something missing, or a tip of your own. The form opens right here, and you do not need an account.',
  tipSend: 'Sends your message to whoever runs this site.',
  tipFilters: 'Narrow the list by what it works on, price, language and more.',
  tipFilter: 'Click once for only these, again to leave these out, and a third time to clear.',
  tipPill: 'Removes this filter.',
  tipClear: 'Removes your search and all filters.',
  tipCopyLink: 'Copies an address that opens exactly this search, so you can send it to someone.',
  tipSaveSearch: 'Keeps this search on this device, under a name you choose.',
  tipShow: 'Shows them in this search only. To always see them, go to Settings.',
  tipAllIdeas: 'Everything people asked for, with votes.',
  tipAsk: 'Tell us what you were looking for, so somebody can find it or build it.',
  tipPaid: 'Tools that cost money. They are kept out of the normal lists.',
  tipSort: 'Changes the order of the list.',
  tipRemoveSaved: 'Forgets this saved search.',
  tipSaveFile: 'Puts your settings, likes and saved searches in a file, to move them to another computer.',
  tipLoadFile: 'Brings back settings from a file you saved before.',
  tipReset: 'Puts everything back to how it was on your first visit, and forgets your likes.',
  tipHideCat: 'Untick to keep this category out of your lists.',
  tipHideHome: 'Untick to hide this part of the page.',
  languageSettings: 'Your languages',
  flipTheme: 'Light or dark',
  langsMenu: 'Show things in',
  langsAll: 'Nothing ticked shows everything.',
  languageHelp: 'Tick the languages you want and everything else is hidden. Tick nothing to see everything.',
  languageOnly: 'Hide things that are only partly in my languages',
  languageOnlyHelp: 'For example, with only English ticked, this also hides things that are in both English and עברית.',
  tipLanguage: 'Tick this if you want to see things in this language.',
  tipDevice: 'Tick this if you have it. Things that do not work on your devices are then hidden.',
  tipWebFilter: 'Show only things known to work with this filter, or leave out what it blocks.',
  reportFailed: 'This copy of the site cannot send messages. Copy the text below and send it to us instead.',
  reportCopy: 'Copy the text',
  suggest: 'Suggest',
  suggestTitle: 'This is your website.',
  suggestIntro: 'You decide what goes on it and how it works. No account needed.',
  suggestReason: 'What is it?',
  suggestIdea: 'What should we add or change?',
  suggestLink: 'Link, if there is one',
  suggestText: 'Anything else we should know? (optional)',
  suggestSend: 'Send it',
  suggestThanks: 'Got it, thank you. Once we have read it, it goes on the board below, in our own words.',
  ownWords: 'Nearly every idea goes up on the board. We write it in our own words rather than yours, for legal reasons.',
  ownWordsWhy: 'Here’s why',
  loveFeedback: 'We love feedback, and we mean any feedback: good or bad, big or tiny, even half an idea.',
  contactTitle: 'Talk to us',
  contactIntro: 'Write whatever you want. A question, a complaint, a thank you, something that confused you, or just what you think of the site. It doesn’t have to be a suggestion, and nothing is too small.',
  contactText: 'Your message',
  contactSend: 'Send it',
  contactThanks: 'Got it, thank you. We read every message.',
  contactLink: 'Send us a message',
  suggestDuplicate: 'We may already have this:',
  board: 'What people are asking for',
  boardIntro: 'The ones with the most votes get looked at first.',
  vote: 'Vote',
  voted: 'Voted',
  open: 'Open for votes',
  planned: 'Planned',
  done: 'Done',
  declined: 'Not doing',
  ourReply: 'Our reply',
  seeIt: 'See it',
  noIdeas: 'Nothing here yet. Yours could be the first.',
  askForIt: 'Ask us to find it',
  askTitle: 'Can’t find it?',
  askHelp: 'Tell us what you need. We’ll look for it, and if nothing like it exists yet, we may put it on the ideas board so someone can make it.',
  askIdea: 'What do you need?',
  askMore: 'Anything that would help us (you don’t have to)',
  askThanks: 'Got it, thank you. We’ll look for it. If it doesn’t exist yet, it may go on the ideas board, in our own words.',
  missing: 'Know something that belongs here?',
  addIt: 'Tell us about it',
  notFound: 'That page does not exist.',
  backHome: 'Go to the home page'
};

const statuses = ['works', 'partly', 'blocked', 'untested'];

// Where something comes from. An option marked “hide” stays out of lists until the visitor allows it.
const sourceField = { id: 'from', label: 'Comes from', tip: 'Who is behind it, where some people would want to know.', type: 'multi', filter: true, card: true, page: true, help: 'Only marked where some people would want to know.', options: [
  opt('lubavitch', 'Lubavitch', { tip: 'Made by Lubavitchers, or mainly for them.' }), opt('yu', 'YU and Modern Orthodox', { tip: 'From Yeshiva University or the Modern Orthodox world.', hide: true }), opt('mixed', 'Not only Orthodox (may include Reform)', { tip: 'Made by or for people who are not all Orthodox, so it may include Reform or other content.', hide: true })] };

const fields = [
  { id: 'platforms', label: 'Works on', tip: 'Which devices it runs on.', type: 'multi', filter: true, card: true, page: true, options: [
    opt('web', 'Any browser', { tip: 'Opens in a web browser on any device.', universal: true }), opt('any', 'Any system', { tip: 'Works on any system.', universal: true }),
    opt('windows', 'Windows', { tip: 'Runs on Windows computers.' }), opt('mac', 'Mac', { tip: 'Runs on Apple computers.' }), opt('linux', 'Linux', { tip: 'Runs on Linux computers.' }),
    opt('android', 'Android', { tip: 'Runs on Android phones and tablets.' }), opt('iphone', 'iPhone', { tip: 'Runs on iPhones.' }), opt('keypad', 'Keypad / kosher phone', { tip: 'Works on a phone with buttons, without a touchscreen.' })] },
  { id: 'kind', label: 'Type', tip: 'What sort of thing it is.', type: 'choice', filter: true, card: true, page: true, options: [
    opt('program', 'Program or app', { tip: 'Something you install or open and use.' }), opt('website', 'Website', { tip: 'Something you use in the browser, with nothing to install.' }), opt('library', 'Code library', { tip: 'Ready-made code that programmers put inside their own programs. You cannot open it and use it by itself.' }),
    opt('api', 'API', { tip: 'An address that other programs ask for information. For programmers.' }), opt('data', 'Data or texts', { tip: 'Files such as texts, fonts or lists, for using in something else.' }), opt('rom', 'ROM or firmware', { tip: 'A complete system that replaces the one on a phone.' }), opt('guide', 'Guide', { tip: 'Instructions to read.' }), opt('community', 'Community or list', { tip: 'A forum, or a list of other things.' })] },
  { id: 'price', label: 'Price', tip: 'Whether you have to pay.', type: 'choice', filter: true, card: false, page: true, options: [
    opt('free', 'Free', { tip: 'Costs nothing.' }), opt('freemium', 'Free with paid extras', { tip: 'The main part is free, and some extras cost money.' }), opt('paid', 'Paid', { tip: 'Costs money.', paid: true })] },
  { id: 'price-note', label: 'Price details', tip: 'What it costs.', type: 'text', filter: false, card: false, page: true },
  { id: 'bochur', label: 'היימיש געמאכט', tip: 'Made by someone heimish.', type: 'bool', filter: true, card: true, page: true },
  { id: 'jewish', label: 'Made for Yidden', tip: 'Built especially for Yidden, and not a general tool.', type: 'bool', filter: true, card: false, page: true, help: 'No means it is a general tool.' },
  { id: 'offline', label: 'Works offline', tip: 'Works without internet once you have it.', type: 'bool', filter: true, card: false, page: true },
  { id: 'open', label: 'Open source', tip: 'Anyone may read the code, check it and build on it.', type: 'bool', filter: true, card: false, page: true },
  { id: 'account', label: 'Needs an account', tip: 'You have to sign up before you can use it.', type: 'bool', filter: true, card: false, page: true },
  sourceField,
  { id: 'languages', label: 'Language', tip: 'Languages you can use it in.', type: 'multi', filter: true, card: false, page: true, options: [
    opt('english', 'English'), opt('hebrew', 'עברית'), opt('yiddish', 'Yiddish')] },
  { id: 'code', label: 'Programming language', tip: 'What it is written in. Useful if you want to change it or build with it.', type: 'tags', filter: true, card: false, page: true },
  { id: 'webfilters', label: 'Web filter', tip: 'Whether it works behind each filter.', type: 'matrix', filter: true, card: false, page: true, options: [
    opt('netfree', 'Netfree'), opt('techloq', 'Techloq'), opt('gentech', 'Gentech')] },
  { id: 'maker', label: 'Made by', tip: 'The maker’s public name, for “More by”. Leave empty to take it from the code link.', type: 'text', filter: false, card: false, page: false },
  { id: 'license', label: 'License', tip: 'The rules for copying and changing it.', type: 'text', filter: false, card: false, page: true },
  { id: 'source', label: 'Source code', tip: 'Where the code itself is kept.', type: 'url', filter: false, card: false, page: true },
  { id: 'jtech', label: 'JTech Forums topic', tip: 'Where people talk about it on JTech Forums.', type: 'url', filter: false, card: false, page: false, help: 'Paste the link to the topic. The page then gets a “Discuss on JTech Forums” button. Leave it empty and the page asks people if they know one. Hide this detail to take both away.' },
  { id: 'alternatives', label: 'Alternatives', tip: 'Other things that do a similar job.', type: 'entries', filter: false, card: false, page: true }
];

const categories = [
  { id: 'zmanim', name: 'Zmanim and calendar', desc: 'Zmanim, Hebrew dates and luchos, for using or for building with.', icon: 'clock' },
  { id: 'seforim', name: 'Seforim and learning', desc: 'Libraries, texts and learning tools.', icon: 'book' },
  { id: 'phones', name: 'Kosher and keypad phones', desc: 'ROMs, guides and apps for the Qin and friends.', icon: 'phone' },
  { id: 'filters', name: 'Living with a filter', desc: 'Certificates, filter tools and things that behave behind one.', icon: 'shield' },
  { id: 'coding', name: 'For programmers', desc: 'Libraries, APIs and data so you do not start from zero.', icon: 'code' },
  { id: 'hebrew', name: 'עברית and Yiddish text', desc: 'Nikud, fonts, typing and reading scans.', icon: 'pen' },
  { id: 'files', name: 'Moving files', desc: 'Between computers, phones and places that block everything.', icon: 'swap' },
  { id: 'computer', name: 'Computer basics', desc: 'General programs worth having.', icon: 'wrench' },
  { id: 'geek-basics', name: 'Geek basics', desc: 'Well-known programs you probably have already. Handy when you are new to this or setting up a new computer.', icon: 'box', off: true },
  { id: 'lists', name: 'Lists and communities', desc: 'Where else to look and whom to ask.', icon: 'grid' }
];

const home = [
  { id: 'hero', type: 'search', title: 'Someone already made that.', text: 'Software and websites for bochurim, found by bochurim.' },
  { id: 'teaser', type: 'teaser', title: 'Try', terms: 'zmanim on a keypad phone\nsend a file without email\ntyped in the wrong language\nnikud\nblock apps on android\nsiddur offline\nphoto of a sefer to text\ndownload shiurim\nkosher phone ROM' },
  { id: 'tour', type: 'tour', title: 'How the site works', parts: [
    { show: 'search', title: 'Ask it like you’d ask a friend.', text: 'You don’t have to know what the program is called. Say what you’re trying to do, in English, עברית or Yiddish.', questions: 'I typed a whole page in the wrong language\nhow do I get a file onto a computer with a filter\nturn a photo of a sefer into words I can edit' },
    { show: 'filters', title: 'Only see what will work for you.', text: 'Click a filter once for “only these” and again for “not these”. The number drops as you go.', picks: [{ field: 'platforms', option: 'android' }, { field: 'offline', option: 'yes' }, { field: 'account', option: 'yes', not: true }, { field: 'open', option: 'yes' }] },
    { show: 'explore', title: 'Not looking for anything? Look around.', text: 'Explore is for when you’re bored, or want to know what’s out there.' } ] },
  { id: 'yours', type: 'invite', title: 'This is your website.', text: 'Tell us what belongs on it',
    intro: 'Nobody can find all of this alone. What goes on the list and how the site works is decided by the people who use it, and that includes you. You don’t need an account.',
    items: 'Add something | A program, an app or a website that helped you. Especially one you made yourself.\nFix something | If anything is wrong, missing or out of date, every program’s page has a button for it.\nChange the site | Ask for a feature, or vote for the ones other people asked for.\nAsk for something | Looked for it and it isn’t here? Say so. Someone may know of one, or want to build it.' }
];

const explore = [
  { id: 'spotlight', type: 'spotlight', title: 'Have you seen this one?' },
  { id: 'categories', type: 'categories', title: 'By category' },
  { id: 'popular', type: 'popular', title: 'Liked by others', limit: 6 },
  { id: 'for-you', type: 'foryou', title: 'Because of what you liked', limit: 3 },
  { id: 'hidden-problems', type: 'collection', title: 'Problems you didn’t know were solved', text: '', entries: ['kosher-sms-converter', 'my-hebrew-dates', 'siddur-single-file', 'smart-kosher-phone'] },
  { id: 'ideas', type: 'ideas', title: 'What people are asking for', text: 'Vote for the ones you want, or add your own.', limit: 3 },
  { id: 'new-qin', type: 'collection', title: 'Just bought a Qin?', text: '', entries: ['qin-kaveet', 'mtkclient', 'duo-bands', 'dumberkit-phone', 'scrcpy'] },
  { id: 'newest', type: 'newest', title: 'Just added', limit: 3 },
  { id: 'chaburah', type: 'collection', title: 'Writing up a chaburah', text: '', entries: ['dicta-nakdan', 'culmus', 'libreoffice', 'otzaria', 'tesseract'] },
  { id: 'zmanim-app', type: 'collection', title: 'Building something with zmanim', text: '', entries: ['kosherjava', 'hebcal-api', 'hebcal-core', 'python-zmanim', 'torahcalc'] },
  { id: 'starred', type: 'starred', title: 'Things you liked' },
  { id: 'stream', type: 'stream', title: 'Keep looking', limit: 6 }
];

const pages = [
  { id: 'about', title: 'About', body: `This is a list of software and websites that are useful to bochurim. Some of them were made by bochurim, some were made for a completely different crowd and just happen to be exactly what you need, and a lot of them are hard to find unless somebody tells you about them.

## Why it exists

A monkey’s hands are almost as skilled as ours, yet no monkey has ever built a house. Obviously there are much bigger differences between us and them: we have bechira, and we are a lot cleverer. But one of the big differences is that we pass on what we learned. When one person works something out, he tells the next one, who can start from there and get a bit further. Monkeys have to start again from the beginning every time, so they are still where they were thousands of years ago, and we have houses.

It only works if we really do pass things on, and with software we often don’t. Somebody spends weeks writing a program, and then finds out that another bochur wrote the same thing two years ago and never told anyone outside his own yeshiva. Or he decides that what he wants doesn’t exist and gives up, when it was there the whole time and he just didn’t know what to search for.

So before you build something, look here. If it already exists, you can use it, or help make it better, and put your time into something nobody has done yet. And if you are not looking for anything in particular, have a look around anyway. You might find something you didn’t know you needed.

## This is your website

The list is only as good as what people tell us. If you know of something that belongs here, if something is wrong, or if you have an idea for the site itself, please [tell us](/suggest/). Most pages also have a “Fix or add something” button, and you don’t need an account for any of it. Even something small helps, like telling us that a program works with your filter, because it saves the next person from having to find out for himself.

We love feedback, and we really mean any feedback. It doesn’t have to be a suggestion, and it doesn’t have to be worked out or well written. Tell us what you like, what annoys you, what confused you, a spelling mistake, half an idea, or just that you were here and found what you needed. Nothing is too small, and you won’t insult us by telling us that something is no good. That is how it gets better. If it doesn’t fit anywhere else, just [send us a message](/contact/).

## How entries work

Every program and website on the list has its own page here. At the top is a short explanation that we wrote ourselves: what it does, who it is good for, and anything you should know before you start, such as that it only works on certain phones or that nobody has updated it in years.

Under that, where we are allowed to copy it, is the project’s own README. That is the page where the person who made it explains how to install it and use it. If the README links to more guides, we try to keep copies of those here too. For websites that don’t have a README, we put their About page there instead, when we can.

We do this because many of us have filters, and this might be the only site you can open. You can read about a tool properly and decide whether you want it, even when its own site is blocked for you, and then you know exactly what to ask your filter to open.

Next to all that is a box with the details: what it runs on, what it costs, whether it works offline, whether you need an account, and whether it works with the different filters. You can search and filter the whole list by these.

The “Open the site” button always goes to the official site. We don’t host the programs themselves, so you always get the real and newest version from the people who made it. We do our best to check things, but we didn’t make them, so use your own judgement before you install anything.

## Things that are hidden at first

Some things are left out of the normal lists so that they don’t get in your way: paid tools, well-known programs that you probably have already, things that are outdated or only useful to a few people, and some things that not everyone would want because of who made them. Nothing is hidden secretly. When you search, it tells you how many results were left out and why, and you can show them with one click. If you always want to see them, turn them on in [Settings](/settings/).

## Things we can’t do yet
A few things we would like to do aren’t allowed the way we would want them. They are on [Help us find a way](/p/find-a-way/), in case you know a legal way to do them.

## Using it without internet

Turn on “Works without internet”, in the bar at the top or on the Settings page. Your browser then keeps a copy of the whole site on this device, about 3 MB. When there’s no internet, or it’s very slow, pages open from that copy and search still works (only the AI part of search needs the internet). Every time you’re back online it quietly fetches whatever changed, so the copy stays up to date.

Likes, filter answers and messages you send while offline wait on the device and go out as soon as you’re back online.

To stop, turn it off on the Settings page and the copy is deleted. On an iPhone, Safari deletes the copy by itself if you don’t open the site for about a week.

## Helping with the costs

I’m not asking or begging for your money. But if you appreciate the site and want to help cover its costs, I’d appreciate it if you could [buy me a beer](https://buymeacoffee.com/late.shishi.coder613).` },
  { id: 'privacy', title: 'Your privacy', body: `We don’t want to know who you are. There are no accounts, no adverts and nothing that follows you around.

## What stays on your device

Your settings, the things you liked, your filter answers, the searches you saved, which pages you opened and how many times we asked you before opening JTech Forums. They are kept in your browser, only if you said yes, and they are never sent to us as a list. The button above deletes them.

If you say no, the site remembers only that you said no, until you close the browser, so that it doesn’t keep asking.

If you close the bar that offers “Works without internet”, your browser remembers that you closed it, so it doesn’t come back. You asked for that, so it happens without the question above.

If you press “Don’t count my visits” at the top of this page, your browser remembers that, so your visits aren’t counted. You asked for that, so it happens without the question above. “Count my visits again” undoes it.

If you turn on “Works without internet”, your browser also keeps a copy of the site’s pages, plus any likes, filter answers or messages you made while offline until they have been sent. You asked for that, so it happens without the question above. Turn it off on the Settings page and all of it is deleted.

## What we keep

- **Likes, votes and filter answers** are only totals, like “12 people liked this”. We don’t keep anything about who pressed the button, so we can’t tell which one was yours.
- **Messages you send us** are kept so that we can read them and fix or add things. With a message we get the page you were on, the button you pressed and what you had searched for. Messages are deleted 30 days after we have dealt with them, and after 180 days at the latest. They are also emailed to us, and deleted from there on the same schedule.
- **Your email address**, only if you give it on a “Help us find a way” page. It is optional. We use it only to answer you about your idea, and it is deleted together with your message. Our answer goes through our email provider, Zoho.

Apart from that optional box, please don’t put names, phone numbers or anything else private in a message, yours or anybody else’s.

## What we don’t keep

- Your IP address. We never save it. Only the visit counter looks at it, to work out roughly where a visit came from (see below), and it doesn’t keep it either.
- What you search for. Searches are worked out in your browser and on our own computer, and then they are gone.
- Anything that links your visits together. We can see that a page was opened, never that the same person opened it, or came back.

## Counting visits

We count visits, so we know which pages and entries are useful and which aren’t. The counting runs on our own computer, with [Rybbit](https://github.com/rybbit-io/rybbit), and nobody else gets the numbers.

Each time you open a page here, or follow a link from here to another website, your browser tells our counter:

- the page, and the link you followed, if any
- the website that sent you here, if any
- your browser, system, screen size and language
- roughly where you are (country, region and city), worked out from your IP address. The address itself isn’t saved.

Search words are never sent. Each page you open gets a new random number, so even we can’t tell which visits came from the same person, or whether you came back. All we see are totals, like “this page was opened 40 times from London this week”. We keep the totals for as long as the site runs.

Don’t want to be counted? Press “Don’t count my visits” at the top of this page. If your browser sends Global Privacy Control or Do Not Track, you aren’t counted at all.

UK law (PECR, as changed in 2025) allows counting like this without asking first, because it is only for statistics to make the site better, and you can say no at any time.

## Cloudflare

The site reaches you through Cloudflare, which protects it from attacks. Like any company that carries internet traffic, it sees your IP address and what you open, and it may handle that outside the UK. You can read [Cloudflare’s privacy policy](https://www.cloudflare.com/privacypolicy/).

When you follow a link to another website, that website has its own rules.

## Your rights

This site is run from the UK and follows UK data protection law, including the UK GDPR. We use messages and visit counts because we have a fair reason to: running the site and making it better. The law calls this “legitimate interests”.

You can ask to see what we have about you, to have it corrected or deleted, or tell us to stop using it. Use the [contact page](/contact/) and say roughly when you wrote and what about, because that is the only way we can find it.

If you aren’t happy with how we handled something, you can complain to the [Information Commissioner’s Office](https://ico.org.uk/make-a-complaint/).` },
  { id: 'find-a-way', title: 'Help us find a way', askEach: true, body: `There are a few things we would love this site to do, but the law doesn’t let us do them the way we would want. We keep to the law completely, here in the UK too, so these are on hold. If you know a way to do any of them that is fully legal, please tell us.

## Forums and comments

A place next to each entry to ask questions, share tips and help each other. To run one, we would have to keep what people write and who wrote it. Data protection law then needs a named person or organisation to be responsible for it, and that doesn’t fit with keeping this site anonymous. Until then, an entry can link to a topic on JTech Forums.

## Accounts

Your likes, favourites and settings, the same on every device. An account means keeping details about you, and we would rather not keep any. For now you can move your settings with a file, from the Settings page.

## READMEs without a license

Under our own write-up we show the project’s README, its own description of itself. We can only copy it when the project has a license that allows that. Otherwise we link to it instead. If you made one of these projects, you can give us permission, or add a license to it.

## Collections that also share what they may not

Some very useful collections, such as packs of programs for computers with no internet, also pass on things whose owners don’t allow it. Linking to them when we know that can break copyright law, so they are not on the site. If you know of one that only shares what it is allowed to, or a way to point people to the allowed parts, tell us.` }
];

module.exports = { strings, statuses, fields, categories, home, explore, pages,
  settings: {
    name: 'MarehMo.com', tagline: 'Software and websites for bochurim', lang: 'en', dir: 'ltr',
    accentLight: '#0b6472', accentDark: '#63c7d4', radius: 6, font: 'system',
    footer: 'We link to official sites only. Check a program yourself before you rely on it.',
    reportReasons: 'Something is wrong or outdated\nSomething is missing\nA tip from using it\nThe link does not work\nThere is a JTech Forums topic about it\nIt could damage a device or lose data\nIt does not belong here\nSomething else', suggestReasons: 'A program or website to list\nSomething the site should do\nA filter or category\nSomething I need and can’t find\nSomething that annoys me\nSomething else', reportEmail: '',
    deviceField: 'platforms', languageField: 'languages', webFilterField: 'webfilters', sourceField: 'from', filterMin: 5, filterAgree: 80, helpColor: '#f5b83d', homeColors: '#0b6472, #17547c, #7d3f45, #2c2a54, #0f1a33', customCss: ''
  },
  visitorDefaults: { theme: 'system', density: 'comfortable', size: 'normal', view: 'list', sort: 'name', showPaid: false, showOdds: false, newTab: false, hideBlocked: false, smart: true },
  menu: [{ label: 'Explore', url: '/explore/', tip: 'Look around: picks, popular things and what is new.' }, { label: 'Browse', url: '/browse/', tip: 'The whole list, with filters.' }, { label: 'About', url: '/p/about/', tip: 'What this site is and why it exists.' }, { label: 'About', url: '/p/about/', bottom: true, tip: 'What this site is and why it exists.' }, { label: 'Your privacy', url: '/p/privacy/', bottom: true, tip: 'What we keep, what we don’t, and a button to forget it all.' }, { label: 'Help us find a way', url: '/p/find-a-way/', bottom: true, tip: 'Things the law stops us doing. Know a legal way? Tell us.' }, { label: 'Contact', url: '/contact/', bottom: true, tip: 'Send us a message about anything at all. No account needed.' }],
  synonyms: `zmanim, zemanim, times, halachic times
luach, calendar, hebrew calendar
hebrew, ivrit, ivris, loshon hakodesh
seforim, sefarim, sefer, books
copy, paste
qin, duoqin, f21
rom, firmware
nikud, nekudos, vowels
gemara, gemora, talmud, shas
send, transfer, share
phone, fone, cellphone
shabbos, shabbat, shabbes, yom tov
siddur, daven, davening, tefillah, pray, prayer, bentch
yahrzeit, yartzeit, yahrtzeit, niftar
shiur, shiurim, lecture, recording
chazarah, chazara, review, remember, memorise
learn, study, learning
mishnayos, mishnah, mishna
nach, tanach, chumash, pasuk
halachah, halacha
mekoros, sources, mareh makom
computer, pc, laptop, desktop
keypad, flip, buttons, number keys, dumbphone
picture, photo, pic, image
text, sms, texting
song, music, songs, mp3
delete, remove, uninstall, debloat, bloatware, junk, preinstalled
scan, ocr, scanner
font, lettering
combine, join, merge
directions, maps, gps, navigation
signal, reception, service, bands
backup, back up
translate, translation, mean, meaning
mistake, mistakes, spelling, proofread, typos
block, lock, restrict, prevent
internet, offline, wifi, plane, flight
spam, robocalls, telemarketers
program, code, coding, programming
money, price, cost`
};
