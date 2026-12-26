// 聚合 v1.3.1 — 自建 MusicFree 插件；优先官方接口，第三方中转在描述中标注。
// 生成时间：2026-12-26T10:23:29.296Z；源文件：musicfree-re/own/src/aggregate.js
// 聚合插件：把搜索/取链/歌词转给 sidecar。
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

function songItem(r) {
  return {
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
  };
}

function albumItem(r) {
  return {
    platform: PLATFORM,
    id: `${r.source}:${r.id}`,
    title: r.title,
    artist: r.artist,
    artwork: r.cover || '',
    description: r.description || '',
    raw: {
      source: r.source,
      sourceId: r.id,
      trackCount: r.trackCount || 0,
      score: r.score || 0,
    },
  };
}

function sheetItem(r) {
  return {
    platform: PLATFORM,
    id: `${r.source}:${r.id}`,
    title: r.title,
    artist: r.artist,
    artwork: r.cover || '',
    description: r.description || '',
    playCount: r.playCount || 0,
    raw: {
      source: r.source,
      sourceId: r.id,
      trackCount: r.trackCount ?? r.track_count ?? 0,
      playCount: r.playCount ?? r.play_count ?? 0,
      score: r.score || 0,
    },
  };
}

function artistItem(r) {
  return {
    platform: PLATFORM,
    id: r.name,
    name: r.name,
    title: r.name,
    avatar: r.cover || '',
    worksNum: r.worksNum || 0,
    raw: { name: r.name, sources: r.sources || [] },
  };
}

async function search(keyword, page = 1, type = 'music') {
  if (page > 1) {
    return { isEnd: true, data: [] };
  }
  let res;
  try {
    res = await axios.get(`${sidecarBase()}/api/search`, {
      params: { q: keyword, type, per_source: 5, limit: 50 },
      headers: authHeaders(),
      timeout: 25000,
    });
  } catch (e) {
    throw apiError(e, '搜索失败');
  }
  const results = (res.data && res.data.results) || [];
  let data;
  if (type === 'album') data = results.map(albumItem);
  else if (type === 'sheet') data = results.map(sheetItem);
  else if (type === 'artist') data = results.map(artistItem);
  else data = results.map(songItem);
  return { isEnd: results.length < 50, data };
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

async function getAlbumInfo(album) {
  const raw = album.raw || {};
  if (!raw.source || !raw.sourceId) return null;
  let res;
  try {
    res = await axios.get(`${sidecarBase()}/api/album`, {
      params: { source: raw.source, id: raw.sourceId },
      headers: authHeaders(),
      timeout: 25000,
    });
  } catch (e) {
    throw apiError(e, '专辑详情失败');
  }
  const list = (res.data && res.data.musicList) || [];
  return {
    albumItem: {
      id: album.id,
      title: album.title,
      artist: album.artist,
      artwork: album.artwork,
      description: album.description || '',
    },
    musicList: list.map(songItem),
  };
}

async function getMusicSheetInfo(sheet, page = 1) {
  const raw = sheet.raw || {};
  if (!raw.source || !raw.sourceId) return null;
  let res;
  try {
    res = await axios.get(`${sidecarBase()}/api/sheet`, {
      params: { source: raw.source, id: raw.sourceId, page },
      headers: authHeaders(),
      timeout: 25000,
    });
  } catch (e) {
    throw apiError(e, '歌单详情失败');
  }
  const list = (res.data && res.data.musicList) || [];
  return { isEnd: true, musicList: list.map(songItem) };
}

async function getArtistWorks(artist, page = 1, type = 'music') {
  if (type !== 'music') {
    return { isEnd: true, data: [] };
  }
  const name = (artist.raw && artist.raw.name) || artist.name || artist.title;
  if (!name) return { isEnd: true, data: [] };
  let res;
  try {
    res = await axios.get(`${sidecarBase()}/api/artist`, {
      params: { name, page, limit: 30 },
      headers: authHeaders(),
      timeout: 25000,
    });
  } catch (e) {
    throw apiError(e, '歌手作品失败');
  }
  const list = (res.data && res.data.data) || [];
  return { isEnd: res.data ? res.data.isEnd !== false : true, data: list.map(songItem) };
}

function topListItem(t) {
  return {
    platform: PLATFORM,
    id: `${t.source}:${t.id}`,
    title: t.title || t.name || t.id,
    artwork: t.cover || '',
    description: t.description || '',
    worksNum: t.track_count || 0,
    playCount: t.play_count || 0,
    raw: {
      source: t.source,
      sourceId: t.id,
      updateFrequency: t.update_frequency || '',
    },
  };
}

function splitId(id) {
  const s = String(id || '');
  const i = s.indexOf(':');
  if (i < 0) return null;
  return { source: s.slice(0, i), sourceId: s.slice(i + 1) };
}

async function getTopLists() {
  let res;
  try {
    res = await axios.get(`${sidecarBase()}/api/toplists`, {
      headers: authHeaders(),
      timeout: 30000,
    });
  } catch (e) {
    throw apiError(e, '榜单列表失败');
  }
  const groups = (res.data && res.data.groups) || [];
  return groups.map((g) => ({
    title: g.title || sourceTitle(g.source),
    data: (g.items || []).map(topListItem),
  }));
}

function sourceTitle(source) {
  return (
    {
      netease: '网易云音乐',
      qq: 'QQ音乐',
      kugou: '酷狗音乐',
      kuwo: '酷我音乐',
      migu: '咪咕音乐',
    }[source] || source
  );
}

async function getTopListDetail(item, page = 1) {
  if (page > 1) return { isEnd: true, musicList: [] };
  const raw = item.raw || splitId(item.id) || {};
  if (!raw.source || !raw.sourceId) {
    throw new Error('榜单条目缺少 source/sourceId');
  }
  let res;
  try {
    res = await axios.get(`${sidecarBase()}/api/toplist`, {
      params: { source: raw.source, id: raw.sourceId, title: item.title || '' },
      headers: authHeaders(),
      timeout: 30000,
    });
  } catch (e) {
    throw apiError(e, '榜单详情失败');
  }
  const list = (res.data && res.data.musicList) || [];
  return {
    isEnd: true,
    topListItem: {
      id: item.id,
      title: item.title,
      artwork: item.artwork,
      description: item.description || '',
      worksNum: item.worksNum || list.length,
    },
    musicList: list.map(songItem),
  };
}

let categoryCache = { at: 0, tags: null };

function tagId(source, category) {
  return `${source}:${category || ''}`;
}

function splitTagId(id) {
  const s = String(id || '');
  const i = s.indexOf(':');
  if (i < 0) return { source: s, category: '' };
  return { source: s.slice(0, i), category: s.slice(i + 1) };
}

async function buildCategoryTags() {
  const res = await axios.get(`${sidecarBase()}/api/categories`, {
    headers: authHeaders(),
    timeout: 30000,
  });
  const all = (res.data && res.data.categories) || [];
  const groups = new Map();
  for (const c of all) {
    const groupTitle = `${sourceTitle(c.source)} · ${c.group || '其他'}`;
    if (!groups.has(groupTitle)) groups.set(groupTitle, []);
    groups.get(groupTitle).push({
      id: tagId(c.source, c.id),
      title: c.name,
      source: c.source,
      category: c.id,
      count: c.count || 0,
      hot: !!c.hot,
    });
  }
  const hot = all
    .filter((c) => c.hot && c.source === 'netease')
    .slice(0, 12)
    .map((c) => ({
      id: tagId(c.source, c.id),
      title: c.name,
      source: c.source,
      category: c.id,
    }));
  return {
    pinned: [{ id: 'all', title: '热门推荐' }, ...hot],
    data: Array.from(groups, ([title, data]) => ({ title, data })),
  };
}

async function getRecommendSheetTags() {
  const now = Date.now();
  if (categoryCache.tags && now - categoryCache.at < 10 * 60 * 1000) {
    return categoryCache.tags;
  }
  try {
    const tags = await buildCategoryTags();
    categoryCache = { at: now, tags };
    return tags;
  } catch (e) {
    // 分类接口失败时退回最简单的推荐入口，避免整个推荐页不可用。
    return {
      pinned: [{ id: 'all', title: '热门推荐' }],
      data: [],
    };
  }
}

async function getRecommendSheetsByTag(tag, page = 1) {
  const tagIdValue = String((tag && tag.id) || 'all');
  if (tagIdValue === 'all') {
    let res;
    try {
      res = await axios.get(`${sidecarBase()}/api/recommend`, {
        headers: authHeaders(),
        timeout: 30000,
      });
    } catch (e) {
      throw apiError(e, '推荐歌单失败');
    }
    const all = ((res.data && res.data.results) || []).map(sheetItem);
    const pageSize = 30;
    const start = (Math.max(1, page) - 1) * pageSize;
    const data = all.slice(start, start + pageSize);
    return { isEnd: start + pageSize >= all.length, data };
  }

  const t = tag || {};
  const parsed = splitTagId(tagIdValue);
  const source = t.source || parsed.source;
  const category = t.category !== undefined ? String(t.category) : parsed.category;
  if (!source) {
    throw new Error('推荐标签缺少 source');
  }
  let res;
  try {
    res = await axios.get(`${sidecarBase()}/api/category`, {
      params: { source, id: category, page, limit: 30 },
      headers: authHeaders(),
      timeout: 30000,
    });
  } catch (e) {
    throw apiError(e, '分类歌单失败');
  }
  const data = ((res.data && res.data.results) || []).map(sheetItem);
  return { isEnd: !res.data || res.data.isEnd !== false, data };
}

function importMusicItem(item) {
  return item;
}

module.exports = {
  platform: PLATFORM,
  appSrc: SOURCE,
  order: 100,
  cacheControl: 'no-store',
  supportedSearchType: ['music', 'album', 'sheet', 'artist'],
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
      hint: `默认 ${DEFAULT_SIDECAR}；填 sidecar 的实际访问地址`,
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
  getAlbumInfo,
  getMusicSheetInfo,
  getArtistWorks,
  getTopLists,
  getTopListDetail,
  getRecommendSheetTags,
  getRecommendSheetsByTag,
  getMediaSource,
  getLyric,
  importMusicItem,
};

if (typeof module !== 'undefined' && module.exports && (typeof module.exports === 'object' || typeof module.exports === 'function')) { module.exports.version = "1.3.1"; module.exports.author = '平西散人'; }
