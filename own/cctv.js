// CCTV v1.0.1 — 自建 MusicFree 插件；优先官方接口，第三方中转在描述中标注。
// 生成时间：2026-12-26T10:23:29.291Z；源文件：musicfree-re/own/src/cctv.js
// CCTV 听音 —— 使用 search.cctv.com / vdn.apps.cntv.cn 官方接口，无第三方中转。
const axios = require('axios');

const PLATFORM = 'cctv';
const SEARCH_URL = 'https://search.cctv.com/ifsearch.php';
const INFO_URL = 'https://vdn.apps.cntv.cn/api/getIpadVideoInfo.do';
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1';
const HEADERS = {
  'User-Agent': UA,
  'Accept': 'application/json, text/javascript, */*; q=0.01',
  'X-Requested-With': 'XMLHttpRequest',
};
const PAGE_SIZE = 20;

function text(v) {
  return v === undefined || v === null ? '' : String(v);
}

function trim(v) {
  return text(v).trim();
}

function stripHtml(s) {
  return trim(text(s).replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' '));
}

function normalize(doc) {
  return {
    platform: PLATFORM,
    id: text(doc.urllink || doc.id || doc.url || ''),
    title: stripHtml(doc.all_title || doc.title || ''),
    artist: stripHtml(doc.channel || doc.TV || 'CCTV'),
    artwork: text(doc.imglink || doc.image || ''),
    duration: Number(doc.durations || doc.duration) || 0,
    playtime: text(doc.uploadtime || doc.playtime || ''),
  };
}

async function search(query, page = 1, type = 'music') {
  const res = await axios.get(SEARCH_URL, {
    params: { page, qtext: query, sort: 'relevance', pageSize: PAGE_SIZE, type: 'video' },
    headers: HEADERS,
    timeout: 20000,
  });
  const docs = res.data?.list || [];
  const data = docs.map(normalize).filter((it) => it.id && it.title);
  return { isEnd: data.length < PAGE_SIZE, data };
}

async function fetchPage(url) {
  const res = await axios.get(url, { headers: { 'User-Agent': UA }, timeout: 20000 });
  return text(res.data);
}

function extractGuid(html, url) {
  const patterns = [
    /var\s+guid\s*=\s*["']([0-9a-f]{32})["']/i,
    /guid\s*:\s*["']([0-9a-f]{32})["']/i,
    /["']guid["']\s*:\s*["']([0-9a-f]{32})["']/i,
  ];
  for (const re of patterns) {
    const m = html.match(re);
    if (m) return m[1];
  }
  const q = url.match(/[?&]guid=([0-9a-f]{32})/i);
  return q ? q[1] : '';
}

async function resolveGuid(item) {
  const id = text(item?.id);
  let guid = id.match(/[?&]guid=([0-9a-f]{32})/i)?.[1] || '';
  if (guid) return guid;
  if (!/^https?:\/\//i.test(id)) throw new Error('无效的 CCTV 节目地址');
  const html = await fetchPage(id);
  guid = extractGuid(html, id);
  if (guid) return guid;
  throw new Error('CCTV 页面中未找到节目 guid');
}

function parseVideoData(html) {
  const i = html.indexOf('html5VideoData');
  if (i < 0) throw new Error('CCTV 响应缺少 html5VideoData');
  const q1 = html.indexOf("'", i);
  const q2 = html.lastIndexOf("'");
  if (q1 < 0 || q2 <= q1) throw new Error('CCTV 响应格式异常');
  return JSON.parse(html.slice(q1 + 1, q2));
}

function pickVariant(m3u8Text, baseUrl, quality) {
  const lines = m3u8Text.split(/\r?\n/);
  const variants = [];
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/#EXT-X-STREAM-INF:.*BANDWIDTH=(\d+)/i);
    if (!m) continue;
    const path = lines[i + 1]?.trim();
    if (!path || path.startsWith('#')) continue;
    const url = path.startsWith('http') ? path : new URL(path, baseUrl).toString();
    variants.push({ bandwidth: Number(m[1]), url });
  }
  if (!variants.length) return baseUrl;
  const sorted = variants.sort((a, b) => a.bandwidth - b.bandwidth);
  let picked;
  if (quality === 'low') picked = sorted[0];
  else if (quality === 'standard') picked = sorted.find((v) => v.bandwidth >= 800000) || sorted[sorted.length - 1];
  else if (quality === 'high') picked = sorted.find((v) => v.bandwidth >= 1200000) || sorted[sorted.length - 1];
  else picked = sorted[sorted.length - 1];
  return picked.url;
}

async function getMediaSource(item, quality = 'standard') {
  const guid = await resolveGuid(item);
  const res = await axios.get(INFO_URL, { params: { pid: guid }, headers: HEADERS, timeout: 20000 });
  const data = parseVideoData(text(res.data));
  if (text(data.status) !== '001') throw new Error(`CCTV 节目不可播（status=${data.status}）`);
  const manifest = data.manifest || {};
  const hls = manifest.hls_audio_url || manifest.audio_mp3 || data.hls_url;
  if (!hls) throw new Error('CCTV 未返回音频 HLS 地址');
  const pl = await axios.get(hls, { headers: { 'User-Agent': UA }, timeout: 20000 });
  const url = pickVariant(text(pl.data), hls, quality);
  return {
    url,
    quality,
    headers: { 'User-Agent': UA },
  };
}

function importMusicItem(rawItem) {
  const id = text(rawItem?.id || '');
  if (!id) throw new Error('无效的 CCTV 节目');
  return {
    platform: PLATFORM,
    id,
    title: trim(rawItem?.title),
    artist: trim(rawItem?.artist || 'CCTV'),
    artwork: text(rawItem?.artwork),
    duration: Number(rawItem?.duration) || 0,
  };
}

module.exports = {
  platform: PLATFORM,
  version: '1.0.0',
  name: 'CCTV听音',
  description: 'CCTV 节目搜索与音频 HLS 播放，官方 search.cctv.com / vdn.apps.cntv.cn 接口。',
  supportedSearchType: ['music'],
  defaultSearchType: 'music',
  primaryKey: 'id',
  source: PLATFORM,
  search,
  getMediaSource,
  importMusicItem,
  getLyric: async () => null,
};

if (typeof module !== 'undefined' && module.exports && (typeof module.exports === 'object' || typeof module.exports === 'function')) { module.exports.version = "1.0.1"; module.exports.author = '平西散人'; }
