// One policy for the form preview, the shared sky and the Worker.
// Loaded as a classic script on Pages and a side-effect import in the Worker.
globalThis.blessingPolicy = (() => {
  'use strict';

  const MAX_WISH = 40;
  // Bound pathological combining sequences separately from the visible count.
  const MAX_UNITS = 240;
  let splitter;
  try {
    if (typeof Intl.Segmenter === 'function') splitter = new Intl.Segmenter('zh', { granularity: 'grapheme' });
  } catch {}
  function splitGraphemes(text) {
    if (!/[^\x20-\x7E\u3000-\u9FFF]/.test(text)) return text.split('');
    if (splitter) return Array.from(splitter.segment(text), part => part.segment);
    // Older WebViews: preserve combining marks, flags, skin tones and joined emoji.
    const parts = [];
    for (const ch of text) {
      const i = parts.length - 1;
      if (i >= 0 && (/[\p{M}\p{Emoji_Modifier}\u200D]/u.test(ch) || parts[i].endsWith('\u200D') ||
          (/^\p{Regional_Indicator}$/u.test(parts[i]) && /\p{Regional_Indicator}/u.test(ch)))) {
        parts[i] += ch;
      } else parts.push(ch);
    }
    return parts;
  }
  const fits = text => text.length <= MAX_UNITS && splitGraphemes(text).length <= MAX_WISH;

  function cleanText(raw) {
    if (typeof raw !== 'string') return '';
    return raw.replace(/[\u0000-\u001F\u007F\u200B\u200E\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, ' ')
      .trim().replace(/\s+/g, ' ');
  }

  const normalize = text => text.normalize('NFKC').toLowerCase().replace(/[\uFE0E\uFE0F]/g, '');
  // Emoji, accents and non-Latin letters can change the meaning of a wish.
  function wishKey(text) {
    return normalize(text).replace(/\s+/g, '').replace(/[!。,.，、]+$/u, '');
  }

  function issueText(item) {
    if (!item || item.pull_request || typeof item.title !== 'string') return '';
    const title = item.title.trim();
    const labeled = Array.isArray(item.labels) && item.labels.some(label => label?.name === 'blessing');
    if (!/^\[祝福\]/.test(title) && !labeled) return '';
    const text = cleanText(title.replace(/^\[祝福\]\s*/, ''));
    return fits(text) ? text : '';
  }

  const digits = {
    零:'0', 〇:'0', 一:'1', 二:'2', 三:'3', 四:'4', 五:'5', 六:'6', 七:'7', 八:'8', 九:'9',
    壹:'1', 贰:'2', 貳:'2', 叁:'3', 參:'3', 肆:'4', 伍:'5', 陆:'6', 陸:'6', 柒:'7', 捌:'8', 玖:'9'
  };
  const numeral = /[零〇一二三四五六七八九壹贰貳叁參肆伍陆陸柒捌玖]/g;
  // Separators inside one number count. Words between dates, amounts and idioms
  // end the number, so "2027新年快乐，2028再一起" isn't a contact ID.
  const longNumber = /\d(?:[^\p{L}\p{N}]*\d){8}/u;
  const social = /(?:微信号|微信號|qq号|qq號|抖音号|抖音號|小红书号|小紅書號|快手号|快手號|微信|威信|微芯|扣扣|wechat|telegram|vx|wx|v信|qq|电话|電話|手机|手機|联系方式|联系我|加我)[\s:号號@._-]*[a-z0-9][a-z0-9_.-]{3,}/i;
  const solicitation = /(?:加我?(?:微信|威信|微芯|wechat|v信|vx|wx|qq|扣扣|电报|電報|telegram)|加[微vq](?:$|[a-z0-9]|好友|私聊|领|群)|(?:微信|qq|扣扣)群(?:号|號|聊福利|招人|加群|[a-z0-9]{4})|(?:微信|威信|电报|電報|telegram)(?:私聊|联系|聯繫|加我|引流)|(?:菠菜|博彩)(?:平台|投注|开户|開戶|下注|代理|网站|網站|返利|送彩金)|(?:代开|代開|包开|包開)(?:发票|發票)|(?:代理?|快速|专业|專業)(?:办证|辦證))/;
  const ad = /(?:刷单|刷單|兼职日结|兼職日結|代刷|网贷|網貸|博彩|赌博|賭博|六合彩|时时彩|時時彩|裸聊|约炮|約炮|招嫖|色情|黄网|黃網|毛片|成人网|成人網|私服开服|私服開服|外围女|外圍女|开房服务|開房服務)/;
  const url = /(?:https?:\/\/|www\.|t\.me\/|bit\.ly\/|[a-z0-9-]+(?:\.|\[\.\]|\(\.\)|点)(?:com|cn|net|org|io|me|cc|tv|xyz|top|vip|app|dev|site|shop|icu|link|gg)(?:$|[^a-z]))/;
  const markup = /<\s*\/?\s*[a-z]|javascript:|data:|vbscript:|on\w+\s*=|!\[[^\]]*\]\(/;
  const abuseZh = /(?:操你|草泥马|草泥馬|肏|傻逼|傻屄|煞笔|煞筆|沙比|妈逼|媽逼|尼玛|尼瑪|你妈死|你媽死|全家死|死全家|去死|狗娘|贱人|賤人|婊子|脑残|腦殘|智障|畜生|王八蛋|杂种|雜種|废物|廢物|自杀|自殺|跳楼|跳樓)/;
  const abuseEn = /(?:^|[^a-z])(fuck|f[*_@u]+ck|shit|sh[*_1!]+t|bitch|b[*_1!]+tch|asshole|dick|pussy|cunt|whore|slut|nigger|faggot|retard|kys|cnm|nmsl|tmd|rnmd|wcnm|sb)(?:$|[^a-z])/;

  function festiveNumber(value) {
    if (/^(?:([1689])\1{5,7}|5201314|1314520|520520|20272027)$/.test(value)) return true;
    if (!/^20\d{6}$/.test(value)) return false;
    const year = Number(value.slice(0, 4)), month = Number(value.slice(4, 6)), day = Number(value.slice(6));
    return month >= 1 && month <= 12 && day > 0 && day <= new Date(Date.UTC(year, month, 0)).getUTCDate();
  }

  function contactText(norm) {
    // A calendar date with a clock is common in countdown wishes.
    return norm.replace(/(^|\D)(20\d\d)[./-](\d{1,2})[./-](\d{1,2})\s+([01]?\d|2[0-3]):[0-5]\d(?!\d)/g,
      (match, before, y, m, d) => festiveNumber(y + m.padStart(2, '0') + d.padStart(2, '0')) ? before + '日期' : match)
      .replace(/(微信|手机|手機)\s*20\d\d(?=年|[个個]红包|個紅包)/g, '年份')
      .replace(numeral, ch => digits[ch]);
  }

  function rejection(text) {
    if (!text) return 'empty';
    if (/[\u0300-\u036F\u0483-\u0489\u1AB0-\u1AFF\u1DC0-\u1DFF]{3,}/.test(text)) return 'unsafe_unicode';
    const norm = normalize(text).replace(/[\u200C\u200D\u20E3]/g, '');
    if (!/[\p{L}\p{N}\p{Extended_Pictographic}\p{Regional_Indicator}]/u.test(norm)) return 'meaningless';
    if (markup.test(norm)) return 'unsafe_markup';
    if (url.test(norm)) return 'link_not_allowed';
    const compact = norm.replace(/[^\p{Script=Han}a-z0-9]/gu, '');
    const numbers = contactText(norm);
    if (longNumber.test(numbers) || social.test(numbers) || /[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}/.test(norm)) {
      return 'contact_not_allowed';
    }
    if (ad.test(compact) || solicitation.test(compact)) return 'ad_or_spam';
    if (abuseZh.test(compact) || abuseEn.test(norm)) return 'inappropriate_content';

    // Exceptions only affect repetition. They never override a contact or ad.
    if (/^\d{6,}$/.test(compact) && !/\p{L}/u.test(numbers)) {
      return festiveNumber(compact) ? '' : 'numeric_only';
    }
    const repeats = norm.replace(/([1689])\1{7}/g, '$1');
    if (/(.)\1{7,}/u.test(repeats) || /(..)\1{4,}/u.test(compact)) return 'spam_repeat';
    return '';
  }

  function moderateBlessing(text) {
    const reason = rejection(text);
    return reason ? {ok:false, reason} : {ok:true};
  }

  return Object.freeze({MAX_WISH, MAX_UNITS, splitGraphemes, fits, cleanText, wishKey, issueText, moderateBlessing});
})();
