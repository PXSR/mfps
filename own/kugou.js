// 酷狗音乐（自建） v1.2.6 — 自建 MusicFree 插件；优先官方接口，第三方中转在描述中标注。
// 生成时间：2026-12-25T08:04:13.061Z；源文件：musicfree-re/own/src/kugou.js
// 酷狗音乐（自建）：官方 gateway.kugou.com，Android 签名 + /v5/url 取链。
const axios = require('axios');
const CryptoJS = require('crypto-js');

const PLATFORM = 'kugou';
const SOURCE = 'kugou-own';
const BASE = 'https://gateway.kugou.com';
const SALT = 'OIlwieks28dk2k092lksi2UIkp';
const KW_SEARCH = 'https://www.kuwo.cn/search/searchMusicBykeyWord';
const KW_PLAY = 'https://nmobi.kuwo.cn/mobi.s';
const KW_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const KW_HEADERS = { 'User-Agent': KW_UA, Referer: 'https://www.kuwo.cn/', Accept: 'application/json, text/plain, */*' };
const APPID = 1005;
const CLIENTVER = 20489;
const GUID = '550e8400-e29b-41d4-a716-446655440000';
const MID = BigInt(`0x${CryptoJS.MD5(GUID).toString()}`).toString();
const HEADERS = {
  'User-Agent': 'Android15-1070-11083-46-0-DiscoveryDRADProtocol-wifi',
  dfid: '-',
  mid: MID,
  'kg-rc': '1',
  'kg-thash': '5d816a0',
  'kg-rec': 1,
  'kg-rf': 'B9EDA08A64250DEFFBCADDEE00F8F25F',
};

function text(v) {
  return v === undefined || v === null ? '' : String(v);
}

function trim(v) {
  return text(v).replace(/<[^>]*>/g, '').trim();
}

function num(v) {
  return Number(v) || 0;
}

function sign(params) {
  const body = Object.keys(params)
    .sort()
    .map((k) => `${k}=${typeof params[k] === 'object' ? JSON.stringify(params[k]) : params[k]}`)
    .join('');
  return CryptoJS.MD5(`${SALT}${body}${SALT}`).toString();
}

function baseParams() {
  return {
    dfid: '-',
    mid: MID,
    uuid: '-',
    appid: APPID,
    clientver: CLIENTVER,
    clienttime: Math.floor(Date.now() / 1000),
  };
}

function urlKey(hash) {
  return CryptoJS.MD5(
    `${text(hash).toLowerCase()}57ae12eb6890223e355ccfcb74edf70d${APPID}${MID}0`
  ).toString();
}

async function search(keyword, page = 1, type = 'music') {
  if (type !== 'music') {
    return { isEnd: true, data: [] };
  }
  const params = {
    ...baseParams(),
    keyword: trim(keyword),
    page: Math.max(1, page),
    pagesize: 20,
    platform: 'AndroidFilter',
    iscorrection: 1,
    privilegefilter: 0,
    area_code: 1,
    dopicfull: 1,
  };
  params.signature = sign(params);
  const res = await axios.get(`${BASE}/v2/search/song`, {
    params,
    headers: { ...HEADERS, 'x-router': 'complexsearch.kugou.com', clienttime: params.clienttime },
    timeout: 20000,
  });
  const list = res.data?.data?.lists || [];
  return {
    isEnd: list.length < 20,
    data: list.map((x) => ({
      platform: PLATFORM,
      id: text(x.FileHash || x.MixSongID || x.SongID),
      title: trim(x.SongName || x.OriSongName || x.FileName),
      artist: trim(x.SingerName),
      album: trim(x.AlbumName),
      artwork: text(x.AlbumImage),
      duration: Number(x.Duration) || 0,
      raw: {
        FileHash: text(x.FileHash),
        HQFileHash: text(x.HQFileHash),
        SQFileHash: text(x.SQFileHash),
        FileSize: num(x.FileSize),
        HQFileSize: num(x.HQFileSize),
        SQFileSize: num(x.SQFileSize),
        AlbumID: Number(x.AlbumID) || 0,
        ExtName: text(x.ExtName),
      },
    })),
  };
}

async function getKuGouMediaSource(musicItem, quality = 'standard') {
  let raw = musicItem?.raw || musicItem?._src?.kugou || {};
  if (!text(raw.FileHash)) {
    // 移动端导入的备份可能不带 _src/raw；先按歌名+歌手找回酷狗 FileHash。
    try {
      const found = await search(`${trim(musicItem?.title)} ${trim(musicItem?.artist)}`.trim(), 1, 'music');
      const t = trim(musicItem?.title).toLowerCase();
      const a = trim(musicItem?.artist).toLowerCase();
      const hit =
        found.data?.find((x) => trim(x.title).toLowerCase() === t && trim(x.artist).toLowerCase() === a) ||
        found.data?.find((x) => trim(x.title).toLowerCase() === t);
      if (hit?.raw?.FileHash) {
        raw = hit.raw;
      }
    } catch (e) {
      // 继续用空 raw，后续走酷我回退
    }
  }
  const isHigh = quality === 'high';
  const isSuper = quality === 'super';
  const hasHigh = Boolean(raw.HQFileHash);
  const hash = isSuper
    ? raw.SQFileHash || raw.FileHash
    : isHigh
      ? raw.HQFileHash || raw.FileHash
      : raw.FileHash;
  if (!hash) {
    return null;
  }
  const q = isSuper ? '9' : isHigh && hasHigh ? '320' : '128';
  const params = {
    ...baseParams(),
    album_id: Number(raw.AlbumID) || 0,
    area_code: 1,
    hash: text(hash).toLowerCase(),
    ssa_flag: 'is_fromtrack',
    version: 11430,
    page_id: 151369488,
    quality: q,
    album_audio_id: 0,
    behavior: 'play',
    pid: 2,
    cmd: 26,
    pidversion: 3001,
    IsFreePart: 0,
    ppage_id: '463467626,350369493,788954147',
    cdnBackup: 1,
    module: '',
    clientver: 11430,
  };
  params.key = urlKey(hash);
  params.signature = sign(params);
  const res = await axios.get(`${BASE}/v5/url`, {
    params,
    headers: { ...HEADERS, 'x-router': 'trackercdn.kugou.com', clienttime: params.clienttime },
    timeout: 20000,
  });
  const urls = res.data?.url || res.data?.backupUrl || [];
  const url = Array.isArray(urls) ? urls[0] : urls;
  if (!url) {
    return null;
  }
  const rawBitrate = Number(res.data?.bitRate) || 0;
  const bitrate = rawBitrate >= 1000 ? rawBitrate / 1000 : rawBitrate;
  const ext = text(res.data?.extName).toLowerCase();
  const actualQuality = ext === 'flac' ? 'super' : bitrate >= 320 ? 'high' : bitrate >= 128 ? 'standard' : 'low';
  const urlQuality = text(url).match(/(?:^|[_/])qu(\d+)(?:[_.]|$)/);
  const resolvedQuality = actualQuality !== 'low'
    ? actualQuality
    : urlQuality
      ? (Number(urlQuality[1]) >= 320 ? 'high' : Number(urlQuality[1]) >= 128 ? 'standard' : 'low')
      : actualQuality;
  return {
    url,
    quality: resolvedQuality,
    format: text(res.data?.extName) || 'mp3',
    headers: { 'User-Agent': KW_UA, Referer: 'https://www.kugou.com/' },
  };
}

function kwNorm(v) {
  return text(v)
    .toLowerCase()
    .replace(/<[^>]*>/g, '')
    .replace(/[\s\-_,，.。!！?？'"()（）\[\]【】·:：;；]/g, '');
}

async function kwSearch(title, artist) {
  const res = await axios.get(KW_SEARCH, {
    params: {
      all: `${trim(title)} ${trim(artist)}`.trim(),
      pn: 0,
      rn: 20,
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
    headers: KW_HEADERS,
    timeout: 20000,
  });
  const docs = res.data?.abslist || [];
  const t = kwNorm(title);
  const a = kwNorm(artist);
  return (
    docs.find((x) => kwNorm(x.NAME) === t && kwNorm(x.ARTIST) === a) ||
    docs.find((x) => kwNorm(x.NAME) === t && kwNorm(x.ARTIST).includes(a)) ||
    docs.find((x) => kwNorm(x.NAME) === t) ||
    null
  );
}

async function kwFetch(rid, br) {
  const res = await axios.get(KW_PLAY, {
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
    headers: KW_HEADERS,
    timeout: 20000,
  });
  return text(res.data?.data?.url);
}

async function kuwoFallback(musicItem, quality) {
  try {
    const hit = await kwSearch(musicItem?.title, musicItem?.artist);
    if (!hit) return null;
    const rid = text(hit.DC_TARGETID || hit.MUSICRID).replace(/^MUSIC_/, '');
    if (!rid) return null;
    const wanted = quality === 'super' ? 'flac' : quality === 'high' ? '320kmp3' : '128kmp3';
    let url = await kwFetch(rid, wanted);
    let actual = quality === 'super' ? 'super' : quality === 'high' ? 'high' : 'standard';
    if (!url && wanted !== '128kmp3') {
      url = await kwFetch(rid, '128kmp3');
      actual = 'standard';
    }
    if (!url) return null;
    return {
      url,
      quality: actual,
      format: actual === 'super' ? 'flac' : 'mp3',
      headers: { 'User-Agent': KW_UA, Referer: 'https://www.kuwo.cn/' },
    };
  } catch (e) {
    return null;
  }
}

async function getMediaSource(musicItem, quality = 'standard') {
  const raw = musicItem?.raw || musicItem?._src?.kugou || {};
  const hasSource = Boolean(text(raw.FileHash));
  // 备份导入的条目常丢 _src；这类条目先用酷我官方回退，避免酷狗直连在移动端失效。
  if (!hasSource) {
    const fallback = await kuwoFallback(musicItem, quality);
    if (fallback) {
      return fallback;
    }
  }
  const direct = await getKuGouMediaSource(musicItem, quality);
  if (direct) {
    return direct;
  }
  return await kuwoFallback(musicItem, quality);
}

async function getLyric(musicItem) {
  const raw = musicItem?.raw || musicItem?._src?.kugou || {};
  let hash = text(raw.FileHash);
  const title = trim(musicItem?.title);
  const artist = trim(musicItem?.artist);
  const keyword = `${title} - ${artist}`.trim();
  if (!keyword) {
    return null;
  }
  if (!hash) {
    // 移动端导入的备份可能不带 _src/raw；先用歌名+歌手找回 FileHash。
    try {
      const found = await search(`${title} ${artist}`.trim(), 1, 'music');
      const t = title.toLowerCase();
      const a = artist.toLowerCase();
      const hit =
        found.data?.find((x) => trim(x.title).toLowerCase() === t && trim(x.artist).toLowerCase() === a) ||
        found.data?.find((x) => trim(x.title).toLowerCase() === t);
      hash = text(hit?.raw?.FileHash);
    } catch (e) {
      // 继续尝试无 hash 搜索
    }
  }
  try {
    const s = await axios.get('https://lyrics.kugou.com/search', {
      params: {
        ver: 1,
        man: 'yes',
        client: 'pc',
        keyword,
        ...(hash
          ? {
              hash,
              timelength: Math.round((Number(musicItem?.duration) || 0) * 1000),
            }
          : {}),
      },
      headers: { 'User-Agent': 'Mozilla/5.0' },
      timeout: 15000,
    });
    const c = s.data?.candidates?.[0];
    if (!c) {
      return null;
    }
    const d = await axios.get('https://lyrics.kugou.com/download', {
      params: {
        ver: 1,
        client: 'pc',
        id: c.id,
        accesskey: c.accesskey,
        fmt: 'lrc',
        charset: 'utf8',
      },
      headers: { 'User-Agent': 'Mozilla/5.0' },
      timeout: 15000,
    });
    const b64 = text(d.data?.content);
    if (!b64) {
      return null;
    }
    const rawLrc = CryptoJS.enc.Base64.parse(b64).toString(CryptoJS.enc.Utf8).replace(/^\uFEFF/, '');
    return rawLrc ? { rawLrc } : null;
  } catch (e) {
    return null;
  }
}

async function importMusicItem(musicItem) {
  return musicItem;
}

module.exports = {
  platform: PLATFORM,
  appSrc: SOURCE,
  order: 3,
  supportedSearchType: ['music'],
  supportedQualities: {
    low: { quality: 'low', description: '128k mp3' },
    standard: { quality: 'standard', description: '128k mp3' },
    high: { quality: 'high', description: '320k mp3' },
    super: { quality: 'super', description: 'FLAC（有版权时）' },
  },
  search,
  getMediaSource,
  getLyric,
  importMusicItem,
};
