// 喜马拉雅 v1.0.1 — 自建 MusicFree 插件；优先官方接口，第三方中转在描述中标注。
// 生成时间：2026-12-26T10:23:29.290Z；源文件：musicfree-re/own/src/ximalaya.js
// 喜马拉雅音乐 —— 仅使用 www.ximalaya.com 公开接口，无第三方中转。
const axios = require('axios');

const PLATFORM = 'ximalaya';
const BASE = 'https://www.ximalaya.com';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const HEADERS = {
  'User-Agent': UA,
  'Referer': 'https://www.ximalaya.com/',
  'Accept': 'application/json, text/plain, */*',
};
const PAGE_SIZE = 30;

function text(v) {
  return v === undefined || v === null ? '' : String(v);
}

function absUrl(v) {
  const s = text(v);
  return s.startsWith('//') ? `https:${s}` : s;
}

function trim(v) {
  return text(v).trim();
}

function trackItem(doc) {
  const id = doc.id !== undefined ? doc.id : doc.trackId;
  return {
    platform: PLATFORM,
    id: text(id),
    title: trim(doc.title),
    artist: trim(doc.nickname || doc.artist || doc.uid || ''),
    album: trim(doc.album_title || doc.albumName || ''),
    artwork: absUrl(doc.cover_path || doc.album_cover_path),
    duration: Number(doc.duration) || 0,
    raw: {
      id: text(id),
      albumId: text(doc.album_id || doc.albumId || ''),
      playPaths: {
        low: text(doc.play_path_32),
        standard: text(doc.play_path_64),
        high: text(doc.play_path_aacv164),
        super: text(doc.play_path_aacv224),
      },
      isPaid: !!doc.is_paid,
      isNoCopyright: !!doc.isNoCopyright,
    },
  };
}

function albumItem(doc) {
  return {
    platform: PLATFORM,
    id: text(doc.id),
    title: trim(doc.title),
    artist: trim(doc.nickname || ''),
    artwork: absUrl(doc.cover_path),
    description: trim(doc.intro || ''),
    worksNum: Number(doc.tracks) || 0,
    raw: { id: text(doc.id) },
  };
}

async function search(query, page = 1, type = 'music') {
  const core = type === 'album' ? 'album' : 'track';
  const res = await axios.get(`${BASE}/revision/search`, {
    params: { core, kw: query, page },
    headers: HEADERS,
    timeout: 20000,
  });
  const docs = res.data?.data?.result?.response?.docs || [];
  const data = (core === 'album' ? docs.map(albumItem) : docs.map(trackItem)).filter(
    (it) => it.id && it.title,
  );
  return { isEnd: data.length < PAGE_SIZE, data };
}

function pickPath(raw, quality) {
  const paths = raw?.playPaths || {};
  const order = quality === 'low'
    ? ['low', 'standard', 'high', 'super']
    : quality === 'high'
      ? ['high', 'super', 'standard', 'low']
      : quality === 'super'
        ? ['super', 'high', 'standard', 'low']
        : ['standard', 'high', 'low', 'super'];
  for (const key of order) {
    if (paths[key]) return paths[key];
  }
  return '';
}

async function getMediaSource(item, quality = 'standard') {
  const raw = item?.raw || {};
  let url = pickPath(raw, quality);
  if (!url) {
    const res = await axios.get(`${BASE}/revision/play/tracks`, {
      params: { trackIds: raw.id || item.id },
      headers: HEADERS,
      timeout: 20000,
    });
    const track = res.data?.data?.tracksForAudioPlay?.[0];
    if (!track?.canPlay || !track?.src) {
      throw new Error('该曲目暂不可播放（可能需要登录或已下架）');
    }
    url = track.src;
  }
  if (!url) throw new Error('未获取到播放地址');
  return {
    url,
    quality,
    headers: {
      'User-Agent': UA,
      'Referer': 'https://www.ximalaya.com/',
    },
  };
}

async function getAlbumInfo(albumItem, page = 1) {
  // 专辑页的曲目接口需要 webtk（未登录返回 407），改用专辑名搜索再按 album_id 过滤。
  const id = text(albumItem?.id);
  const musicList = [];
  let isEnd = true;
  for (let p = 1; p <= 3; p++) {
    try {
      const res = await search(albumItem?.title || '', p, 'music');
      const matched = res.data.filter((it) => it.raw?.albumId === id);
      musicList.push(...matched);
      if (res.isEnd || !matched.length) {
        isEnd = p >= 3 || res.isEnd;
        break;
      }
    } catch {
      break;
    }
  }
  return {
    albumItem: {
      platform: PLATFORM,
      id,
      title: trim(albumItem?.title),
      artist: trim(albumItem?.artist),
      artwork: absUrl(albumItem?.artwork),
      description: trim(albumItem?.description),
      worksNum: Number(albumItem?.worksNum) || 0,
    },
    isEnd,
    musicList,
  };
}

function importMusicItem(rawItem) {
  const id = trim(rawItem?.id || '');
  if (!id) throw new Error('无效的喜马拉雅曲目');
  return {
    platform: PLATFORM,
    id,
    title: trim(rawItem?.title),
    artist: trim(rawItem?.artist),
    album: trim(rawItem?.album),
    artwork: text(rawItem?.artwork),
    duration: Number(rawItem?.duration) || 0,
    raw: { id, playPaths: {} },
  };
}

function importMusicSheet(rawItem) {
  const id = trim(rawItem?.id || '');
  if (!id) throw new Error('无效的喜马拉雅专辑');
  return {
    platform: PLATFORM,
    id,
    title: trim(rawItem?.title),
    artist: trim(rawItem?.artist),
    artwork: text(rawItem?.artwork),
    description: trim(rawItem?.description),
    worksNum: Number(rawItem?.worksNum) || 0,
  };
}

module.exports = {
  platform: PLATFORM,
  version: '1.0.0',
  name: '喜马拉雅',
  description: '喜马拉雅音乐/专辑搜索，播放走 xmcdn 官方 CDN，无第三方中转。',
  supportedSearchType: ['music', 'album'],
  defaultSearchType: 'music',
  primaryKey: 'id',
  source: PLATFORM,
  search,
  getMediaSource,
  getAlbumInfo,
  importMusicItem,
  importMusicSheet,
  getLyric: async () => null,
};

if (typeof module !== 'undefined' && module.exports && (typeof module.exports === 'object' || typeof module.exports === 'function')) { module.exports.version = "1.0.1"; module.exports.author = '平西散人'; }
