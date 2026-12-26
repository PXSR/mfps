// 酷我音乐（自建） v1.0.1 — 自建 MusicFree 插件；优先官方接口，第三方中转在描述中标注。
// 生成时间：2026-12-26T09:18:02.335Z；源文件：musicfree-re/own/src/kuwo.js
// 酷我音乐 —— 官方 www.kuwo.cn 搜索 + nmobi.kuwo.cn 取链，无第三方中转。
const axios = require('axios');

const PLATFORM = 'kuwo';
const SEARCH_URL = 'https://www.kuwo.cn/search/searchMusicBykeyWord';
const PLAY_URL = 'https://nmobi.kuwo.cn/mobi.s';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const HEADERS = {
  'User-Agent': UA,
  'Referer': 'https://www.kuwo.cn/',
  'Accept': 'application/json, text/plain, */*',
};
const PAGE_SIZE = 20;

function text(v) {
  return v === undefined || v === null ? '' : String(v);
}

function trim(v) {
  return text(v).trim();
}

function cover(path) {
  const p = trim(path);
  if (!p) return '';
  if (/^https?:\/\//i.test(p)) return p;
  return `https://img1.kuwo.cn/star/albumcover/${p}`;
}

function normalize(doc) {
  const rid = trim(doc.DC_TARGETID || doc.MUSICRID || '').replace(/^MUSIC_/, '');
  return {
    platform: PLATFORM,
    id: rid,
    title: trim(doc.NAME || doc.SONGNAME),
    artist: trim(doc.ARTIST || doc.AARTIST || doc.FARTIST),
    album: trim(doc.ALBUM),
    artwork: cover(doc.web_albumpic_short || doc.MVPIC),
    duration: Number(doc.DURATION) || 0,
    raw: {
      rid,
      pay: text(doc.PAY),
      alias: trim(doc.ALIAS || doc.SUBTITLE),
      minfo: text(doc.MINFO || doc.N_MINFO),
    },
  };
}

async function search(query, page = 1, type = 'music') {
  if (type === 'album' || type === 'artist' || type === 'playlist') {
    return { isEnd: true, data: [] };
  }
  const res = await axios.get(SEARCH_URL, {
    params: {
      all: query,
      pn: Math.max(0, page - 1),
      rn: PAGE_SIZE,
      ft: 'music',
      client: 'kt',
      encoding: 'utf8',
      rformat: 'json',
      mobi: 1,
      vipver: 1,
      cluster: 0,
      strategy: 2012,
      issubtitle: 1,
      show_copyright_off: 1,
      correct: 1,
      spPrivilege: 0,
      newver: 2,
      p2p: 1,
      notrace: 0,
      searchapi: 2,
      vermerge: 1,
    },
    headers: HEADERS,
    timeout: 20000,
  });
  const docs = res.data?.abslist || [];
  const data = docs.map(normalize).filter((it) => it.id && it.title);
  return { isEnd: data.length < PAGE_SIZE, data };
}

function bitrateFor(quality) {
  if (quality === 'low') return '48kaac';
  if (quality === 'high') return '320kmp3';
  if (quality === 'super') return 'flac';
  return '128kmp3';
}

async function getMediaSource(item, quality = 'standard') {
  const rid = item?.raw?.rid || item?.id;
  if (!rid) throw new Error('酷我曲目缺少 rid');
  let br = bitrateFor(quality);
  let res = await axios.get(PLAY_URL, {
    params: {
      f: 'web',
      type: 'convert_url_with_sign',
      br,
      rid,
      user: 0,
      android_id: 0,
      prod: 'kwplayerhd_ar_4.3.0.8',
      corp: 'kuwo',
      vipver: '4.3.0.8',
      source: 'kwplayerhd_ar_4.3.0.8_tianbao_T1A_qirui.apk',
      notrace: 0,
      sig: 0,
      priority: 'bitrate',
      loginUid: 0,
      network: 'WIFI',
      loginSid: 0,
    },
    headers: HEADERS,
    timeout: 20000,
  });
  let url = res.data?.data?.url || '';
  if (!url && br !== '128kmp3') {
    res = await axios.get(PLAY_URL, {
      params: {
        f: 'web',
        type: 'convert_url_with_sign',
        br: '128kmp3',
        rid,
        user: 0,
        android_id: 0,
        prod: 'kwplayerhd_ar_4.3.0.8',
        corp: 'kuwo',
        vipver: '4.3.0.8',
        source: 'kwplayerhd_ar_4.3.0.8_tianbao_T1A_qirui.apk',
        notrace: 0,
        sig: 0,
        priority: 'bitrate',
        loginUid: 0,
        network: 'WIFI',
        loginSid: 0,
      },
      headers: HEADERS,
      timeout: 20000,
    });
    url = res.data?.data?.url || '';
  }
  if (!url) throw new Error('酷我未返回播放地址（该曲目可能需要 VIP）');
  return {
    url,
    quality,
    headers: { 'User-Agent': UA, 'Referer': 'https://www.kuwo.cn/' },
  };
}

function importMusicItem(rawItem) {
  const rid = text(rawItem?.raw?.rid || rawItem?.id).replace(/^MUSIC_/, '');
  if (!rid) throw new Error('无效的酷我曲目');
  return {
    platform: PLATFORM,
    id: rid,
    title: trim(rawItem?.title),
    artist: trim(rawItem?.artist),
    album: trim(rawItem?.album),
    artwork: text(rawItem?.artwork),
    duration: Number(rawItem?.duration) || 0,
    raw: { rid, pay: text(rawItem?.raw?.pay) },
  };
}

module.exports = {
  platform: PLATFORM,
  version: '1.0.0',
  name: '酷我音乐',
  description: '酷我官方搜索与取链；标准 128k、high 320k、super FLAC，VIP 曲目可能受限。',
  supportedSearchType: ['music'],
  defaultSearchType: 'music',
  primaryKey: 'id',
  source: PLATFORM,
  search,
  getMediaSource,
  importMusicItem,
  getLyric: async () => null,
};

if (typeof module !== 'undefined' && module.exports && (typeof module.exports === 'object' || typeof module.exports === 'function')) { module.exports.version = "1.0.1"; }
