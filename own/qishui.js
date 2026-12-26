// 汽水音乐（自建） v1.0.1 — 自建 MusicFree 插件；优先官方接口，第三方中转在描述中标注。
// 生成时间：2026-12-26T09:18:02.336Z；源文件：musicfree-re/own/src/qishui.js
// 汽水音乐（自建）：官方匿名车机搜索 + molan 明文解析；不经过 api.vsaa.cn 签名服务。
const axios = require('axios');

const PLATFORM = 'qishui';
const SOURCE = 'qishui-own';
const SEARCH_URL = 'https://open.douyin.com/api/luna/v1/platform/search/';
const RESOLVE_URL = 'http://molan.guoyue2010.cn/qishui2.php';
const UA = 'com.luna.music.car/1.1.28';

const SEARCH_PARAMS = {
  aid: '765213',
  app_id: '765213',
  app_name: 'luna_music_car',
  version_code: '101027',
  version_name: '1.1.27',
  channel: 'BYD',
  sdk_aid: '753999',
  caller_name: 'luna_open_sdk',
  device_id: 'D6FFLGFXOSYIPTWPCPQ572RYSWCGYTOHC6MSH7ZZK442ORVODB2Q01',
  device_platform: 'android',
  device_type: 'M2103K19C',
  os_version: '13',
  iid: '1738743626087440',
};

const SEARCH_HEADERS = {
  'access-token': 'clt.luna.is.number.one',
  'user-agent': UA,
  'Content-Type': 'application/json',
};

const PLANS = [
  { quality: 'super', code: 'Q02' },
  { quality: 'high', code: 'Q06' },
  { quality: 'standard', code: 'Q08' },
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

function planIndex(quality) {
  if (quality === 'super') return 0;
  if (quality === 'high') return 1;
  return 2;
}

function coverUrl(track) {
  const c = track?.display_info?.cover_url;
  if (!c?.uri) return '';
  const base = c.urls?.[0] || 'https://p3-luna.douyinpic.com/img/';
  return `${base}${c.uri}~noop.image`;
}

function trackArtist(track) {
  const links = track?.related_info?.artist_links || [];
  const names = links.map((x) => trim(x?.name)).filter(Boolean);
  if (names.length) return names.join('/');
  const team = track?.base_info?.song_maker_team || {};
  return (team.composers || []).map((x) => trim(x?.name)).filter(Boolean).join('/');
}

async function search(keyword, page = 1, type = 'music') {
  if (type !== 'music') {
    return { isEnd: true, data: [] };
  }
  const res = await axios.post(
    SEARCH_URL,
    {
      q: trim(keyword),
      search_type: 'track',
      cursor: String(Math.max(0, page - 1) * 20),
      search_method: 'input',
      search_scene: 'main',
    },
    { params: SEARCH_PARAMS, headers: SEARCH_HEADERS, timeout: 20000 },
  );
  const groups = res.data?.data?.result_groups || [];
  const seen = new Set();
  const data = [];
  for (const group of groups) {
    for (const row of group?.data || []) {
      const track = row?.entity?.track;
      if (!track?.base_info?.id) continue;
      const id = text(track.base_info.id);
      if (seen.has(id)) continue;
      seen.add(id);
      data.push({
        platform: PLATFORM,
        id,
        title: trim(track.base_info.name),
        artist: trackArtist(track),
        album: trim(track.related_info?.album_link?.name),
        artwork: coverUrl(track),
        duration: Math.round(num(track.base_info.duration_ms) / 1000),
        raw: { id },
      });
    }
  }
  return { isEnd: data.length < 20, data };
}

async function resolve(id, code) {
  const res = await axios.get(RESOLVE_URL, {
    params: { id, quality: code },
    headers: { key: 'molan' },
    timeout: 20000,
  });
  const data = res.data?.data || {};
  return {
    url: text(data.url),
    playable: data.playable === true,
    quality: text(data.actual_quality),
    code: text(data.actual_code),
    bitrate: num(data.bitrate),
    format: text(data.vtype),
    duration: num(data.duration),
    lyric: text(data.lyric?.lrc),
  };
}

function normalizeQuality(actual, bitrate) {
  if (actual === 'lossless') return 'super';
  if (actual === 'highest') return 'high';
  if (actual === 'higher') return 'standard';
  if (actual === 'medium') return 'standard';
  if (bitrate >= 250000) return 'high';
  if (bitrate >= 120000) return 'standard';
  return 'low';
}

async function getMediaSource(musicItem, quality = 'standard') {
  const id = text(musicItem?.raw?.id || musicItem?.id);
  if (!id) return null;
  const start = planIndex(quality);
  for (let i = start; i < PLANS.length; i += 1) {
    try {
      const r = await resolve(id, PLANS[i].code);
      if (!r.playable || !r.url) continue;
      return {
        url: r.url,
        quality: normalizeQuality(r.quality, r.bitrate),
        format: r.format || 'm4a',
        duration: r.duration || undefined,
      };
    } catch (e) {
      // 继续尝试更低档
    }
  }
  return null;
}

async function getLyric(musicItem) {
  const id = text(musicItem?.raw?.id || musicItem?.id);
  if (!id) return null;
  try {
    const r = await resolve(id, 'Q08');
    return r.lyric ? { rawLrc: r.lyric } : null;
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
  order: 6,
  supportedSearchType: ['music'],
  supportedQualities: {
    low: { quality: 'low', description: '128k m4a' },
    standard: { quality: 'standard', description: '128k m4a' },
    high: { quality: 'high', description: '256k m4a' },
    super: { quality: 'super', description: '无损（有版权时）' },
  },
  search,
  getMediaSource,
  getLyric,
  importMusicItem,
};

if (typeof module !== 'undefined' && module.exports && (typeof module.exports === 'object' || typeof module.exports === 'function')) { module.exports.version = "1.0.1"; }
