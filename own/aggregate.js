// 聚合（自建） v1.0.0 — 自建 MusicFree 插件；优先官方接口，第三方中转在描述中标注。
// 生成时间：2026-12-26T07:50:17.476Z；源文件：musicfree-re/own/src/aggregate.js
// 聚合插件（自建）：把搜索/取链/歌词转给局域网 sidecar。
// sidecar 复用 github.com/guohuiyuan/music-lib 的 5 个默认源。
const axios = require('axios');

const PLATFORM = 'aggregate';
const SOURCE = 'aggregate-own';
const DEFAULT_SIDECAR = 'http://192.168.2.32:18080';

function userVars() {
  try {
    return (env && env.getUserVariables && env.getUserVariables()) || {};
  } catch (e) {
    return {};
  }
}

function sidecarBase() {
  const v = userVars();
  return String(v.sidecarUrl || DEFAULT_SIDECAR).replace(/\/+$/, '');
}

function authHeaders() {
  const v = userVars();
  const token = String(v.token || '').trim();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function apiError(e, fallback) {
  const data = e && e.response && e.response.data;
  const msg = data && data.error ? data.error : (e && e.message) || fallback;
  return new Error(`聚合服务不可用：${msg}`);
}

async function search(keyword, page = 1, type = 'music') {
  if (type !== 'music') {
    return { isEnd: true, data: [] };
  }
  if (page > 1) {
    return { isEnd: true, data: [] };
  }
  let res;
  try {
    res = await axios.get(`${sidecarBase()}/api/search`, {
      params: { q: keyword, per_source: 5, limit: 50 },
      headers: authHeaders(),
      timeout: 25000,
    });
  } catch (e) {
    throw apiError(e, '搜索失败');
  }
  const results = (res.data && res.data.results) || [];
  return {
    isEnd: true,
    data: results.map((r) => ({
      platform: PLATFORM,
      id: `${r.source}:${r.id}`,
      title: r.title,
      artist: r.artist,
      album: r.album,
      duration: r.duration || 0,
      artwork: r.cover || '',
      raw: {
        source: r.source,
        sourceId: r.id,
        score: r.score || 0,
        bitrate: r.bitrate || 0,
        vip: !!r.vip,
      },
    })),
  };
}

function toMusicFreeQuality(q, fallback) {
  switch (String(q || '').toLowerCase()) {
    case 'lossless':
    case 'hires':
    case 'master':
    case 'super':
      return 'super';
    case 'high':
      return 'high';
    case 'standard':
    case 'low':
      return 'standard';
    default:
      return fallback;
  }
}

async function getMediaSource(item, quality = 'standard') {
  const raw = item.raw || {};
  if (!raw.source || !raw.sourceId) {
    throw new Error('聚合曲目缺少 source/sourceId');
  }
  let res;
  try {
    res = await axios.post(`${sidecarBase()}/api/url`, {
      source: raw.source,
      id: raw.sourceId,
      quality,
      title: item.title,
      artist: item.artist,
      album: item.album,
      duration: item.duration || 0,
      race: true,
    }, {
      headers: authHeaders(),
      timeout: 30000,
    });
  } catch (e) {
    throw apiError(e, '取链失败');
  }
  const data = res.data || {};
  if (!data.url) {
    throw new Error('聚合服务没有返回可播放地址');
  }
  return {
    url: data.url,
    quality: toMusicFreeQuality(data.quality, quality),
    format: data.format || undefined,
  };
}

async function getLyric(item) {
  const raw = item.raw || {};
  if (!raw.source || !raw.sourceId) {
    return null;
  }
  let res;
  try {
    res = await axios.get(`${sidecarBase()}/api/lyric`, {
      params: {
        source: raw.source,
        id: raw.sourceId,
        title: item.title || '',
        artist: item.artist || '',
      },
      headers: authHeaders(),
      timeout: 20000,
    });
  } catch (e) {
    return null;
  }
  const lrc = res.data && res.data.rawLrc;
  return lrc ? { rawLrc: lrc } : null;
}

function importMusicItem(item) {
  return item;
}

module.exports = {
  platform: PLATFORM,
  appSrc: SOURCE,
  order: 100,
  cacheControl: 'no-store',
  supportedSearchType: ['music'],
  supportedQualities: {
    low: { quality: 'low', description: '标准音质' },
    standard: { quality: 'standard', description: '标准/高品' },
    high: { quality: 'high', description: '高品质' },
    super: { quality: 'super', description: '无损/Hi-Res（有版权时）' },
  },
  userVariables: [
    {
      key: 'sidecarUrl',
      name: 'Sidecar 地址',
      hint: `默认 ${DEFAULT_SIDECAR}；手机和电脑需在同一局域网`,
    },
    {
      key: 'token',
      name: 'Sidecar Token',
      hint: 'sidecar 未设置 SIDECAR_TOKEN 时留空',
    },
  ],
  hints: {
    search: ['搜索会并发 5 个源，首次可能需要 2-4 秒。'],
  },
  search,
  getMediaSource,
  getLyric,
  importMusicItem,
};
