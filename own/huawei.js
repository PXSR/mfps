// 华为 v1.0.1 — 自建 MusicFree 插件；优先官方接口，第三方中转在描述中标注。
// 生成时间：2026-12-26T10:23:29.294Z；源文件：musicfree-re/own/src/huawei.js
// 华为音乐（自建）：华为官方搜索 + 酷我官方取链。
// 华为自身不暴露可直连的音频 URL，因此播放仍走酷我 CDN；搜索与元数据走华为。
const axios = require('axios');
const PLATFORM = 'huawei';
const SOURCE = 'huawei-own';
const UA = 'Mozilla/5.0 (Linux; Android 10; HarmonyOS) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36';
const HW_SEARCH = 'https://api-drcn.music.dbankcloud.cn/music-search-service/v10/service/fuzzysearch';
const KW_SEARCH = 'https://www.kuwo.cn/search/searchMusicBykeyWord';
const KW_PLAY = 'https://nmobi.kuwo.cn/mobi.s';

function text(v) {
  return v === undefined || v === null ? '' : String(v);
}

function trim(v) {
  return text(v).replace(/<[^>]*>/g, '').trim();
}

function norm(s) {
  return trim(s).toLowerCase().replace(/[\s\-_·,，.。!！?？'"()（）\[\]【】]/g, '');
}

async function hwSearch(keyword, page = 1) {
  const body = {
    contentType: '1',
    correct: '1',
    limit: '20',
    queryWord: trim(keyword),
    start: String((Math.max(1, page) - 1) * 20),
  };
  const res = await axios.post(HW_SEARCH, body, {
    headers: { 'User-Agent': UA, 'Content-Type': 'application/json' },
    timeout: 20000,
  });
  return (res.data?.songSimpleInfos || []).map((x) => ({
    platform: PLATFORM,
    id: text(x.contentID),
    title: trim(x.contentName),
    artist: trim(x.artistName),
    album: trim(x.albumName),
    artwork: text(x.picture?.bigImgURL || x.picture?.middleImgURL || x.picture?.smallImgURL),
    duration: 0,
    raw: { contentID: text(x.contentID), subTitle: trim(x.subTitle) },
  }));
}

async function search(keyword, page = 1, type = 'music') {
  if (type !== 'music') {
    return { isEnd: true, data: [] };
  }
  const data = await hwSearch(keyword, page);
  return { isEnd: data.length < 20, data };
}

function kwParams(br, rid) {
  return {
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
  };
}

async function kuwoMatch(title, artist) {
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
    headers: { 'User-Agent': UA, Referer: 'https://www.kuwo.cn/' },
    timeout: 20000,
  });
  const list = res.data?.abslist || [];
  const t = norm(title);
  const a = norm(artist);
  return (
    list.find((x) => norm(x.NAME) === t && norm(x.ARTIST) === a) ||
    list.find((x) => norm(x.NAME) === t && norm(x.ARTIST).includes(a)) ||
    list.find((x) => norm(x.NAME) === t) ||
    null
  );
}

async function getMediaSource(musicItem, quality = 'standard') {
  const kw = await kuwoMatch(musicItem.title, musicItem.artist);
  if (!kw) {
    return null;
  }
  const rid = text(kw.DC_TARGETID || text(kw.MUSICRID).replace(/^MUSIC_/, ''));
  if (!rid) {
    return null;
  }
  const br = quality === 'super' ? 'flac' : quality === 'high' ? '320kmp3' : '128kmp3';
  const res = await axios.get(KW_PLAY, {
    params: kwParams(br, rid),
    headers: { 'User-Agent': UA, Referer: 'https://www.kuwo.cn/' },
    timeout: 20000,
  });
  const url = res.data?.data?.url;
  if (!url) {
    return null;
  }
  return {
    url,
    quality: quality === 'super' ? 'super' : quality,
    format: text(res.data?.data?.format) || 'mp3',
  };
}

async function getLyric() {
  return null;
}

async function importMusicItem(musicItem) {
  return musicItem;
}

module.exports = {
  platform: PLATFORM,
  appSrc: SOURCE,
  order: 9,
  supportedSearchType: ['music'],
  supportedQualities: {
    low: { quality: 'low', description: '128k mp3' },
    standard: { quality: 'standard', description: '128k mp3' },
    high: { quality: 'high', description: '320k mp3' },
    super: { quality: 'super', description: 'FLAC' },
  },
  search,
  getMediaSource,
  getLyric,
  importMusicItem,
};

if (typeof module !== 'undefined' && module.exports && (typeof module.exports === 'object' || typeof module.exports === 'function')) { module.exports.version = "1.0.1"; module.exports.author = '平西散人'; }
