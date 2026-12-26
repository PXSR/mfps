// QQ音乐（自建） v1.0.1 — 自建 MusicFree 插件；优先官方接口，第三方中转在描述中标注。
// 生成时间：2026-12-26T09:18:02.334Z；源文件：musicfree-re/own/src/qq.js
// QQ音乐（自建）：官方搜索 + CgiGetVkey 取链；免费曲可播，VIP 返回 null。
const axios = require('axios');
const CryptoJS = require('crypto-js');

const PLATFORM = 'qq';
const SOURCE = 'qq-own';
const SEARCH_URL = 'https://c.y.qq.com/soso/fcgi-bin/client_search_cp';
const API_URL = 'https://u.y.qq.com/cgi-bin/musicu.fcg';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36';

const PLANS = [
  { quality: 'super', prefix: 'F000', ext: 'flac', sizeKey: 'sizeflac', bit: 930 },
  { quality: 'high', prefix: 'M800', ext: 'mp3', sizeKey: 'size320', bit: 320 },
  { quality: 'standard', prefix: 'M500', ext: 'mp3', sizeKey: 'size128', bit: 128 },
];

function text(v) {
  return v === undefined || v === null ? '' : String(v);
}

function trim(v) {
  return text(v).replace(/<[^>]*>/g, '').trim();
}

function num(v) {
  return Number(v) || 0;
}

function artwork(mid) {
  return mid ? `https://y.qq.com/music/photo_new/T002R300x300M000${mid}.jpg` : '';
}

function planIndex(quality) {
  if (quality === 'super') return 0;
  if (quality === 'high') return 1;
  return 2;
}

async function search(keyword, page = 1, type = 'music') {
  if (type !== 'music') {
    return { isEnd: true, data: [] };
  }
  const res = await axios.get(SEARCH_URL, {
    params: {
      w: trim(keyword),
      format: 'json',
      p: Math.max(1, page),
      n: 20,
      cr: 1,
      t: 0,
      aggr: 1,
      sem: 1,
      inCharset: 'utf8',
      outCharset: 'utf8',
    },
    headers: { Referer: 'https://y.qq.com/', 'User-Agent': UA },
    timeout: 20000,
  });
  const list = res.data?.data?.song?.list || [];
  return {
    isEnd: list.length < 20,
    data: list
      .filter((x) => x?.songmid)
      .map((x) => ({
        platform: PLATFORM,
        id: text(x.songmid),
        title: trim(x.songname),
        artist: (x.singer || []).map((s) => trim(s.name)).filter(Boolean).join('/'),
        album: trim(x.albumname),
        artwork: artwork(text(x.albummid)),
        duration: num(x.interval),
        raw: {
          songmid: text(x.songmid),
          songid: text(x.songid),
          media_mid: text(x.media_mid || x.strMediaMid),
          albummid: text(x.albummid),
          size128: num(x.size128),
          size320: num(x.size320),
          sizeflac: num(x.sizeflac),
          sizeape: num(x.sizeape),
          sizeogg: num(x.sizeogg),
          pay: x.pay || {},
        },
      })),
  };
}

async function fetchPurl(songmid, plan) {
  const filename = `${plan.prefix}${songmid}${songmid}.${plan.ext}`;
  const payload = {
    req_1: {
      module: 'vkey.GetVkeyServer',
      method: 'CgiGetVkey',
      param: {
        filename: [filename],
        guid: '10000',
        songmid: [songmid],
        songtype: [0],
        uin: '0',
        loginflag: 1,
        platform: '20',
      },
    },
    loginUin: '0',
    comm: { uin: '0', format: 'json', ct: 24, cv: 0 },
  };
  const res = await axios.post(API_URL, payload, {
    headers: { Referer: 'https://y.qq.com/', 'User-Agent': UA },
    timeout: 20000,
  });
  const data = res.data?.req_1?.data || {};
  const info = data.midurlinfo?.[0] || {};
  const purl = text(info.purl);
  if (!purl) {
    return null;
  }
  const sip = data.sip || [];
  const base = sip[1] || sip[0] || 'https://dl.stream.qqmusic.qq.com/';
  const url = /^https?:\/\//.test(purl) ? purl : `${base}${purl}`;
  return {
    url: url.replace(/^http:\/\//, 'https://'),
    quality: plan.quality,
    format: plan.ext,
  };
}

async function getMediaSource(musicItem, quality = 'standard') {
  const raw = musicItem?.raw || {};
  const songmid = text(raw.songmid || musicItem?.songmid || musicItem?._src?.qq?.mid || musicItem?.id);
  if (!songmid) {
    return null;
  }
  const start = planIndex(quality);
  for (let i = start; i < PLANS.length; i += 1) {
    const plan = PLANS[i];
    const size = num(raw[plan.sizeKey]);
    // 标准档没有 size 字段时仍尝试；高音质没有 size 时直接跳过，避免拿 128k 冒充。
    if (i === 2 || size > 0) {
      try {
        const result = await fetchPurl(songmid, plan);
        if (result) {
          return result;
        }
      } catch (e) {
        // 继续尝试更低档
      }
    }
  }
  return null;
}

async function getLyric(musicItem) {
  const songid = text(musicItem?.raw?.songid || musicItem?.id);
  if (!songid) {
    return null;
  }
  const payload = {
    req_1: {
      module: 'music.musichallSong.PlayLyricInfo',
      method: 'GetPlayLyricInfo',
      param: {
        trans_t: 0,
        roma_t: 0,
        crypt: 0,
        lrc_t: 0,
        interval: 208,
        trans: 1,
        ct: 6,
        singerName: '',
        type: 0,
        qrc_t: 0,
        cv: 80600,
        roma: 1,
        songID: /^\d+$/.test(songid) ? Number(songid) : songid,
        qrc: 0,
        albumName: '',
        songName: '',
      },
    },
    comm: {
      wid: '',
      tmeAppID: 'qqmusic',
      authst: '',
      uid: '',
      gray: '0',
      OpenUDID: '',
      ct: '6',
      patch: '2',
      psrf_qqopenid: '',
      sid: '',
      psrf_access_token_expiresAt: '',
      cv: '80600',
      gzip: '0',
      qq: '',
      nettype: '2',
      psrf_qqunionid: '',
      psrf_qqaccess_token: '',
      tmeLoginType: '2',
    },
  };
  const res = await axios.post(API_URL, payload, {
    headers: { Referer: 'https://y.qq.com/', 'User-Agent': UA },
    timeout: 20000,
  });
  const b64 = text(res.data?.req_1?.data?.lyric);
  if (!b64) {
    return null;
  }
  try {
    const rawLrc = CryptoJS.enc.Base64.parse(b64).toString(CryptoJS.enc.Utf8);
    return rawLrc ? { rawLrc } : null;
  } catch (e) {
    return null;
  }
}

function importMusicItem(musicItem) {
  return musicItem;
}

module.exports = {
  platform: PLATFORM,
  appSrc: SOURCE,
  order: 4,
  supportedSearchType: ['music'],
  supportedQualities: {
    low: { quality: 'low', description: '128k mp3' },
    standard: { quality: 'standard', description: '128k mp3' },
    high: { quality: 'high', description: '320k mp3（有版权时）' },
    super: { quality: 'super', description: 'FLAC（有版权时）' },
  },
  search,
  getMediaSource,
  getLyric,
  importMusicItem,
};

if (typeof module !== 'undefined' && module.exports && (typeof module.exports === 'object' || typeof module.exports === 'function')) { module.exports.version = "1.0.1"; }
