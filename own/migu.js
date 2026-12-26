// 咪咕 v1.0.2 — 自建 MusicFree 插件；优先官方接口，第三方中转在描述中标注。
// 生成时间：2026-12-26T10:48:04.210Z；源文件：musicfree-re/own/src/migu.js
// 咪咕音乐 —— 官方 pd/c.musicapp.migu.cn 接口；标准档无需登录。
const axios = require('axios');

const PLATFORM = '咪咕';
const SEARCH_URL = 'https://pd.musicapp.migu.cn/MIGUM2.0/v1.0/content/search_all.do';
const PLAY_URL = 'https://c.musicapp.migu.cn/MIGUM2.0/v2.0/content/listen-url';
const UA = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const SEARCH_HEADERS = {
  'User-Agent': UA,
  'Accept': 'application/json, text/plain, */*',
};
// 咪咕网页端固定 channel 标识；缺失会返回“channel不能为空”。
const PLAY_HEADERS = {
  'User-Agent': UA,
  'channel': '0146832',
  'version': '5.0.1',
  'Referer': 'https://m.music.migu.cn/',
};
const PAGE_SIZE = 20;

function text(v) {
  return v === undefined || v === null ? '' : String(v);
}

function trim(v) {
  return text(v).trim();
}

function firstImage(items) {
  const list = Array.isArray(items) ? items : [];
  const sorted = [...list].sort((a, b) => Number(b.imgSizeType) - Number(a.imgSizeType));
  return text(sorted[0]?.img || list[0]?.img || '');
}

function songItem(doc) {
  return {
    platform: PLATFORM,
    id: text(doc.contentId || doc.id),
    title: trim(doc.name || doc.songName),
    artist: (doc.singers || []).map((s) => trim(s.name)).filter(Boolean).join(' / '),
    album: trim(doc.albums?.[0]?.name || doc.albumName || ''),
    artwork: firstImage(doc.imgItems),
    duration: Number(doc.length) || 0,
    raw: {
      contentId: text(doc.contentId),
      copyrightId: text(doc.copyrightId),
      songId: text(doc.id),
      lyricUrl: text(doc.lyricUrl),
    },
  };
}

function albumItem(doc) {
  return {
    platform: PLATFORM,
    id: text(doc.id),
    title: trim(doc.name),
    artist: trim(doc.singer),
    artwork: firstImage(doc.imgItems),
    description: trim(doc.desc),
    worksNum: 0,
    raw: { id: text(doc.id) },
  };
}

async function search(query, page = 1, type = 'music') {
  const isAlbum = type === 'album';
  const searchSwitch = isAlbum
    ? { song: 0, album: 1, singer: 0, tagSong: 0, mvSong: 0, songlist: 0, bestShow: 0 }
    : { song: 1, album: 0, singer: 0, tagSong: 0, mvSong: 0, songlist: 0, bestShow: 0 };
  const res = await axios.get(SEARCH_URL, {
    params: {
      ua: 'Android_migu',
      version: '5.0.1',
      text: query,
      pageNo: page,
      pageSize: PAGE_SIZE,
      searchSwitch: JSON.stringify(searchSwitch),
    },
    headers: SEARCH_HEADERS,
    timeout: 20000,
  });
  const block = isAlbum ? res.data?.albumResultData : res.data?.songResultData;
  const docs = block?.result || [];
  const data = (isAlbum ? docs.map(albumItem) : docs.map(songItem)).filter(
    (it) => it.id && it.title,
  );
  return { isEnd: data.length < PAGE_SIZE, data };
}

function toneFor(quality) {
  if (quality === 'high') return 'HQ';
  if (quality === 'super') return 'SQ';
  return 'PQ';
}

async function fetchPlay(raw, toneFlag) {
  const res = await axios.get(PLAY_URL, {
    params: {
      netType: '01',
      resourceType: '2',
      toneFlag,
      copyrightId: raw.copyrightId,
      contentId: raw.contentId,
    },
    headers: PLAY_HEADERS,
    timeout: 20000,
  });
  const data = res.data?.data;
  return { url: text(data?.url), lrcUrl: text(data?.songItem?.lrcUrl), code: text(res.data?.code) };
}

async function resolveRaw(item) {
  const raw = item?.raw || item?._src?.migu || {};
  if (raw.contentId && raw.copyrightId) return raw;
  // 旧备份只存了 contentId/歌名，没有 raw；按 id 重新搜索一次补全版权信息。
  const query = [item?.title, item?.artist].filter(Boolean).join(' ');
  if (!query) return raw;
  const res = await search(query, 1);
  const hit = (res.data || []).find(
    (x) => String(x.id) === String(item?.id) || String(x.raw?.songId) === String(item?.id),
  );
  return hit?.raw || raw;
}

async function getMediaSource(item, quality = 'standard') {
  const raw = await resolveRaw(item);
  if (!raw.contentId || !raw.copyrightId) throw new Error('咪咕曲目缺少 contentId/copyrightId');
  const want = toneFor(quality);
  let play = await fetchPlay(raw, want);
  if (!play.url && want !== 'PQ') {
    play = await fetchPlay(raw, 'PQ');
  }
  if (!play.url) throw new Error('咪咕未返回播放地址（该曲目可能需要会员）');
  return {
    url: play.url,
    quality: want === 'PQ' ? 'standard' : quality,
    headers: { 'User-Agent': UA },
  };
}

async function getLyric(item) {
  let url = item?.raw?.lyricUrl || '';
  if (!url) {
    const raw = item?.raw || {};
    if (raw.contentId && raw.copyrightId) {
      const play = await fetchPlay(raw, 'PQ');
      url = play.lrcUrl;
    }
  }
  if (!url) return null;
  const res = await axios.get(url, { headers: { 'User-Agent': UA }, timeout: 20000 });
  const rawLrc = typeof res.data === 'string' ? res.data : text(res.data);
  return rawLrc ? { rawLrc } : null;
}

function importMusicItem(rawItem) {
  const contentId = text(rawItem?.raw?.contentId || rawItem?.contentId || rawItem?.id);
  const copyrightId = text(rawItem?.raw?.copyrightId || rawItem?.copyrightId);
  if (!contentId || !copyrightId) throw new Error('无效的咪咕曲目');
  return {
    platform: PLATFORM,
    id: contentId,
    title: trim(rawItem?.title),
    artist: trim(rawItem?.artist),
    album: trim(rawItem?.album),
    artwork: text(rawItem?.artwork),
    duration: Number(rawItem?.duration) || 0,
    raw: { contentId, copyrightId, songId: text(rawItem?.raw?.songId), lyricUrl: text(rawItem?.raw?.lyricUrl) },
  };
}

module.exports = {
  platform: PLATFORM,
  version: '1.0.0',
  name: '咪咕音乐',
  description: '咪咕官方搜索/播放/歌词；标准档 PQ 无需登录，HQ/SQ 需要会员。',
  supportedSearchType: ['music', 'album'],
  defaultSearchType: 'music',
  primaryKey: 'id',
  source: PLATFORM,
  search,
  getMediaSource,
  getLyric,
  importMusicItem,
};

if (typeof module !== 'undefined' && module.exports && (typeof module.exports === 'object' || typeof module.exports === 'function')) { module.exports.version = "1.0.2"; module.exports.author = '平西散人'; }
