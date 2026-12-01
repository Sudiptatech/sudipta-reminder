/* Sudipta Reminder — understands spoken Bengali / English and finds the date, time and repeat.
   parseVoice("কাল বিকেল ৫টায় ব্যাঙ্কে যেতে হবে মনে করিয়ে দিও")
   → { when: Date, hasTime: true, repeat: 'once', days: [], title: 'ব্যাঙ্কে যেতে হবে' } */
(function (root) {
  const N = s => String(s).normalize('NFD');                 // one spelling for য়/ড়/ো etc.
  const BN_DIG = '০১২৩৪৫৬৭৮৯';
  const toAscii = s => s.replace(/[০-৯]/g, d => BN_DIG.indexOf(d));
  const addD = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

  // Bengali number words (longest first so এগারো wins over এক)
  const BNUM = [['এগারো', 11], ['এগার', 11], ['বারো', 12], ['বার', 12], ['দশ', 10], ['নয়', 9], ['ন', 9], ['আট', 8], ['সাত', 7],
    ['ছয়', 6], ['ছ', 6], ['পাঁচ', 5], ['চার', 4], ['তিন', 3], ['দুই', 2], ['দু', 2], ['এক', 1], ['দেড়', 1.5], ['আড়াই', 2.5]]
    .map(([w, v]) => [N(w), v]);
  const ENUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, 'forty five': 45, half: 0.5, an: 1, a: 1 };
  const bnNum = w => { if (/^\d+$/.test(w)) return +w; const f = BNUM.find(([k]) => k === w); return f ? f[1] : null; };
  const WORDS = BNUM.map(([w]) => w).sort((a, b) => b.length - a.length).join('|');

  const BDAY = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহস্পতি', 'শুক্র', 'শনি'].map(N);
  const EDAY = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const EMON = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
  const BMON = ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'].map(N);

  function parseVoice(raw, now) {
    now = now || new Date();
    let s = ' ' + toAscii(N(raw)).replace(/[,।!?]/g, ' ').replace(/\s+/g, ' ') + ' ';
    const lower = s.toLowerCase();
    let t = lower;
    const cut = re => { t = t.replace(re, ' '); };
    let day = null, h = null, m = 0, part = null, ampm = null, repeat = 'once', days = [], relMs = null;

    /* ---------- repeat ---------- */
    let mm;
    const reBnEvery = new RegExp(N('(প্রতি|প্রত্যেক)\\s*(' + BDAY.join('|') + ')বার(ে)?'));
    if ((mm = t.match(reBnEvery))) { repeat = 'weekly'; days = [BDAY.indexOf(mm[2])]; cut(mm[0]); }
    else if ((mm = t.match(new RegExp('every\\s+(' + EDAY.join('|') + ')')))) { repeat = 'weekly'; days = [EDAY.indexOf(mm[1])]; cut(mm[0]); }
    if ((mm = t.match(new RegExp(N('(প্রতিদিন|প্রত্যেকদিন|প্রতি দিন|রোজ|রোজই|দৈনিক)(ে)?'))))) { repeat = 'daily'; cut(mm[0]); }
    else if ((mm = t.match(/every\s*day|everyday|daily/))) { repeat = 'daily'; cut(mm[0]); }
    if ((mm = t.match(new RegExp(N('(প্রতি|প্রত্যেক)\\s*মাস(ে)?'))) || t.match(/every\s*month|monthly/))) { repeat = 'monthly'; cut(mm[0]); }
    if ((mm = t.match(new RegExp(N('(প্রতি|প্রত্যেক)\\s*বছর(ে)?'))) || t.match(/every\s*year|yearly|annually/))) { repeat = 'yearly'; cut(mm[0]); }
    if (repeat === 'weekly' && !days.length) days = [now.getDay()];

    /* ---------- relative: "10 মিনিট পরে", "in 2 hours" ---------- */
    const relBn = new RegExp(N('(\\d+|' + WORDS + '|আধ)\\s*(মিনিট|ঘণ্টা|ঘন্টা)\\s*(পরে|পর|বাদে)'));
    if ((mm = t.match(relBn))) {
      const v = mm[1] === N('আধ') ? 0.5 : bnNum(mm[1]);
      if (v) { relMs = v * (mm[2] === N('মিনিট') ? 60000 : 3600000); cut(mm[0]); }
    }
    if (relMs === null && (mm = t.match(/in\s+(\d+|[a-z]+(?: [a-z]+)?)\s+(minutes?|mins?|hours?|hrs?)/))) {
      const v = /^\d+$/.test(mm[1]) ? +mm[1] : ENUM[mm[1]];
      if (v) { relMs = v * (/^m/.test(mm[2]) ? 60000 : 3600000); cut(mm[0]); }
    }
    if (relMs === null && (mm = t.match(/(\d+)\s*(minutes?|mins?|hours?|hrs?)\s*later/))) { relMs = +mm[1] * (/^m/.test(mm[2]) ? 60000 : 3600000); cut(mm[0]); }

    /* ---------- day ---------- */
    if ((mm = t.match(new RegExp(N('(আগামী\\s*)?পরশু(দিন)?'))))) { day = addD(now, 2); cut(mm[0]); }
    // (not inside সকাল / বিকাল / গতকাল)
    else if ((mm = t.match(new RegExp(N('(?<![\\u0980-\\u09FF])(আগামী\\s*কাল|কাল)(কের|কে)?'))))) { day = addD(now, 1); cut(mm[0]); }
    else if ((mm = t.match(new RegExp(N('(?<![\\u0980-\\u09FF])আজ(কে|কের)?'))))) { day = addD(now, 0); cut(mm[0]); }
    if (!day) {
      if ((mm = t.match(/day after tomorrow/))) { day = addD(now, 2); cut(mm[0]); }
      else if ((mm = t.match(/tomorrow/))) { day = addD(now, 1); cut(mm[0]); }
      else if ((mm = t.match(/tonight/))) { day = addD(now, 0); part = 'night'; cut(mm[0]); }
      else if ((mm = t.match(/today/))) { day = addD(now, 0); cut(mm[0]); }
    }
    // "X দিন পরে" / "in 3 days"
    if (!day && ((mm = t.match(new RegExp(N('(\\d+|' + WORDS + ')\\s*দিন\\s*(পরে|পর|বাদে)')))) || (mm = t.match(/in\s+(\d+)\s+days?/)))) {
      const v = bnNum(mm[1]); if (v) { day = addD(now, v); cut(mm[0]); }
    }
    // weekday: "সোমবার", "on monday", "next monday"
    if (!day && repeat !== 'weekly') {
      let wd = -1;
      if ((mm = t.match(new RegExp(N('(আগামী\\s*)?(' + BDAY.join('|') + ')বার(ে|দিন)?'))))) { wd = BDAY.indexOf(mm[2]); cut(mm[0]); }
      else if ((mm = t.match(new RegExp('(?:on\\s+|next\\s+|this\\s+)?(' + EDAY.join('|') + ')')))) { wd = EDAY.indexOf(mm[1]); cut(mm[0]); }
      if (wd >= 0) { let k = (wd - now.getDay() + 7) % 7; day = addD(now, k); day._wd = true; }
    }
    // dates: "15 ডিসেম্বর", "december 15", "15th december", "১৫ তারিখে", "on the 15th"
    if (!day) {
      let dd = null, mo = null;
      if ((mm = t.match(new RegExp('(\\d{1,2})\\s*(?:th|st|nd|rd)?\\s*(?:of\\s+)?(' + EMON.join('|') + '|' + BMON.join('|') + ')')))) {
        dd = +mm[1]; mo = EMON.indexOf(mm[2]); if (mo < 0) mo = BMON.indexOf(mm[2]); cut(mm[0]);
      } else if ((mm = t.match(new RegExp('(' + EMON.join('|') + ')\\s+(\\d{1,2})(?:th|st|nd|rd)?')))) {
        mo = EMON.indexOf(mm[1]); dd = +mm[2]; cut(mm[0]);
      } else if ((mm = t.match(new RegExp(N('(\\d{1,2})\\s*(তারিখের|তারিখে|তারিখ)')))) || (mm = t.match(/on\s+the\s+(\d{1,2})(?:th|st|nd|rd)?/))) {
        dd = +mm[1]; cut(mm[0]);
      }
      if (dd && dd <= 31) {
        if (mo === null || mo < 0) { day = new Date(now.getFullYear(), now.getMonth(), dd); if (day < addD(now, 0)) day = new Date(now.getFullYear(), now.getMonth() + 1, dd); }
        else { day = new Date(now.getFullYear(), mo, dd); if (day < addD(now, 0)) day = new Date(now.getFullYear() + 1, mo, dd); }
      }
    }

    /* ---------- part of day ---------- */
    const reBnPart = new RegExp(N('(ভোর|সকাল|দুপুর|বিকেল|বিকাল|সন্ধ্যা|সন্ধে|সন্ধেবেলা|রাত)(বেলা)?(ে|ের|য়)?'));
    if ((mm = t.match(reBnPart))) {
      const p = mm[1];
      part = p === N('ভোর') || p === N('সকাল') ? 'morning' : p === N('দুপুর') ? 'noon' : p === N('রাত') ? 'night' : 'evening';
      cut(mm[0]);
    } else if ((mm = t.match(/(in the\s+)?(morning|afternoon|evening|night)/))) {
      part = mm[2] === 'afternoon' ? 'noon' : mm[2]; cut(mm[0]);
    }

    /* ---------- time ---------- */
    // Bengali: "সাড়ে ৫টায়", "৫টা ৩০ মিনিটে", "পাঁচটায়", "৫:৩০ এ"
    const reBnTime = new RegExp(N('(সাড়ে|সোয়া|পৌনে)?\\s*(?<![\\u0980-\\u09FF])(\\d{1,2}|' + WORDS + ')\\s*(?:[:.]\\s*(\\d{1,2}))?\\s*(টায়|টোয়|টাতে|টার|টা|টো|টে)(?:\\s*(?:বেজে\\s*)?(\\d{1,2})\\s*(?:মিনিট(?:ে)?)?)?'));
    if ((mm = t.match(reBnTime))) {
      const isWord = !/^\d+$/.test(mm[2]);
      const suf = mm[4];
      const strong = !isWord || suf !== N('টা') || part;      // "একটা কাজ" means "one task", not 1 o'clock
      if (strong) {
        let hv = bnNum(mm[2]);
        if (hv !== null && hv <= 24) {
          let mins = mm[3] ? +mm[3] : mm[5] ? +mm[5] : 0;
          if (hv % 1) { mins = 30; hv = Math.floor(hv); if (hv === 1 && mm[2] === N('আড়াই')) hv = 2; }
          if (mm[1] === N('সাড়ে')) mins = 30; else if (mm[1] === N('সোয়া')) mins = 15; else if (mm[1] === N('পৌনে')) { mins = 45; hv = hv - 1 || 12; }
          h = hv; m = mins; cut(mm[0]);
        }
      }
    }
    // English: "at 5:30 pm", "5 pm", "17:30", "half past 5", "quarter to 6", noon, midnight
    if (h === null && (mm = t.match(/(?:at\s+)?(\d{1,2})(?:[:.](\d{2}))?\s*(a\.?\s?m\.?|p\.?\s?m\.?)/))) { h = +mm[1]; m = mm[2] ? +mm[2] : 0; ampm = /^p/.test(mm[3]) ? 'pm' : 'am'; cut(mm[0]); }
    if (h === null && (mm = t.match(/half past (\d{1,2}|[a-z]+)/))) { h = /^\d+$/.test(mm[1]) ? +mm[1] : ENUM[mm[1]]; m = 30; cut(mm[0]); }
    if (h === null && (mm = t.match(/quarter past (\d{1,2}|[a-z]+)/))) { h = /^\d+$/.test(mm[1]) ? +mm[1] : ENUM[mm[1]]; m = 15; cut(mm[0]); }
    if (h === null && (mm = t.match(/quarter to (\d{1,2}|[a-z]+)/))) { const v = /^\d+$/.test(mm[1]) ? +mm[1] : ENUM[mm[1]]; if (v) { h = v - 1 || 12; m = 45; cut(mm[0]); } }
    if (h === null && (mm = t.match(/(\d{1,2})[:.](\d{2})/))) { h = +mm[1]; m = +mm[2]; cut(mm[0]); }
    if (h === null && (mm = t.match(/at\s+(\d{1,2})(?:\s*o'?\s*clock)?(?!\d)/))) { h = +mm[1]; cut(mm[0]); }
    if (h === null && (mm = t.match(/(\d{1,2})\s*o'?\s*clock/))) { h = +mm[1]; cut(mm[0]); }
    if (h === null && /\bnoon\b/.test(t)) { h = 12; cut(/\bnoon\b/); }
    if (h === null && /\bmidnight\b/.test(t)) { h = 0; cut(/\bmidnight\b/); }
    if (h === null && part) { h = { morning: 9, noon: 13, evening: 18, night: 21 }[part]; }   // "কাল সকালে" → 9 AM

    /* ---------- AM / PM ---------- */
    const ambiguous = h !== null && h <= 12 && !ampm && !part;
    if (h !== null && h <= 12) {
      if (ampm) { if (ampm === 'pm' && h < 12) h += 12; if (ampm === 'am' && h === 12) h = 0; }
      else if (part === 'morning') { if (h === 12) h = 0; }
      else if (part === 'noon') { if (h <= 5) h += 12; }
      else if (part === 'evening') { if (h < 12) h += 12; }
      else if (part === 'night') { if (h >= 6 && h < 12) h += 12; else if (h === 12) h = 0; }
      else if (h >= 1 && h <= 6) h += 12;                         // no AM/PM said: 1–6 means afternoon/evening
    }
    if (h !== null && (h > 23 || m > 59)) { h = null; m = 0; }

    /* ---------- put together ---------- */
    let when = null, hasTime = h !== null;
    if (relMs !== null) { when = new Date(now.getTime() + relMs); hasTime = true; }
    else if (day || hasTime || repeat !== 'once') {
      const base = day || addD(now, 0);
      when = new Date(base.getFullYear(), base.getMonth(), base.getDate(), hasTime ? h : 9, hasTime ? m : 0);
      if (ambiguous && !day && repeat === 'once' && relMs === null) {      // "at 7:30" → the next 7:30 still ahead (AM or PM)
        const am = h % 12, base0 = addD(now, 0);
        const c = [am, am + 12].map(x => new Date(base0.getFullYear(), base0.getMonth(), base0.getDate(), x, m)).find(x => x > now);
        when = c || new Date(base0.getFullYear(), base0.getMonth(), base0.getDate() + 1, am === 0 ? 12 : am, m);
      }
      if (!day && repeat === 'once' && when <= now) when = addD(when, 1), when.setHours(hasTime ? h : 9, hasTime ? m : 0);
      if (day && day._wd && when <= now) when = new Date(when.getFullYear(), when.getMonth(), when.getDate() + 7, when.getHours(), when.getMinutes());
      if (repeat === 'weekly' && days.length) { while (when.getDay() !== days[0]) when = new Date(when.getFullYear(), when.getMonth(), when.getDate() + 1, when.getHours(), when.getMinutes()); }
    }

    /* ---------- title: the spoken words minus the time words and "remind me" ---------- */
    const filler = [
      'মনে\\s*করিয়ে\\s*(দিও|দিবে|দেবে|দিস|দাও|দেবেন|দিন|দিবেন|দেওয়া|দেয়)', 'মনে\\s*করাবে', 'মনে\\s*করিও', 'মনে\\s*রাখবে',
      'রিমাইন্ড(ার)?\\s*(কর(ো|বে|ে দাও|ে দিও)|দাও|দিও|দেবে|সেট\\s*কর(ো|বে)?)', 'অ্যালার্ম\\s*(দিও|দাও|দেবে|বাজিয়ে\\s*দিও|বাজাবে)',
      'আমাকে', 'যেন', 'যাতে', 'টাইমে', 'সময়ে', '(?<![\\u0980-\\u09FF])এ(?![\\u0980-\\u09FF])'
    ].map(f => new RegExp(N(f), 'g'));
    filler.forEach(re => cut(re));
    t = t.replace(/\b(please|remind me( to)?|set a reminder( to)?|reminder( to)?|alarm|at|on|to)\b/g, w => /^(to|at|on)$/.test(w) ? w : ' ');
    let title = t.replace(/\s+/g, ' ').trim().replace(/^(to|at|on|and)\s+/i, '').replace(/\s+(to|at|on|and)$/i, '').trim();
    if (title.length < 2) title = raw.trim();
    title = title.normalize('NFC');
    // keep the user's own capital letters when the text is English
    if (/^[\x00-\x7F]+$/.test(title)) { const i = raw.toLowerCase().indexOf(title.toLowerCase()); if (i >= 0) title = raw.substr(i, title.length); title = title.charAt(0).toUpperCase() + title.slice(1); }

    return { when, hasTime, repeat, days, title, isReminder: !!when };
  }

  root.parseVoice = parseVoice;
  if (typeof module !== 'undefined') module.exports = parseVoice;
})(typeof window !== 'undefined' ? window : globalThis);
