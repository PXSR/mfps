// 汽水 v1.0.1 — 自建 MusicFree 插件；优先官方接口，第三方中转在描述中标注。
// 生成时间：2026-12-26T10:23:29.296Z；源文件：musicfree-re/own/src/qishui.js
// 汽水音乐（自建）：官方匿名车机搜索 + molan 明文解析；不经过 api.vsaa.cn 签名服务。
const axios = require('axios');

const PLATFORM = 'qishui';
const SOURCE = 'qishui-own';
const SEARCH_URL = 'https://open.douyin.com/api/luna/v1/platform/search/';
const RESOLVE_URL = 'http://molan.guoyue2010.cn/qishui2.php';
const CHART_URL = 'https://api.qishui.com/luna/pc/charts';
const CHART_FALLBACK_URL = 'https://api5-lf.qishui.com/luna/charts';
const DISCOVER_URL = 'https://api.qishui.com/luna/pc/discover/mix';
const PLAYLIST_URL = 'https://api.qishui.com/luna/pc/playlist/detail';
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

const CHARTS = [
  {
    id: '7036274230471712007',
    title: '热歌榜',
    description: '汽水音乐内每周热度最高的50首歌，每周四更新',
    cover: 'https://p3-luna.douyinpic.com/img/tos-cn-i-b829550vbb/d0d8d48461a62748e84689cdf049b19a.png~tplv-b829550vbb-resize:960:960.png',
  },
  {
    id: '7060812597884869927',
    title: '新歌榜',
    description: '近期发行的热度最高的50首新歌，每周四更新',
    cover: 'https://p3-luna.douyinpic.com/img/tos-cn-i-b829550vbb/f12f7eb5b54d0899c7c724df009668a8.png~tplv-b829550vbb-resize:960:960.png',
  },
  {
    id: '7061475546400005410',
    title: '欧美榜',
    description: '汽水音乐内每周热度最高的50首外文歌曲，每周四更新',
    cover: 'https://p3-luna.douyinpic.com/img/tos-cn-i-b829550vbb/33747550ed5499b58feda42a21748637.png~tplv-b829550vbb-resize:960:960.png',
  },
  {
    id: '7415959718721494311',
    title: '音乐人歌曲榜',
    description: '抖音音乐人开放平台上传歌曲，综合每周站内热度进行排序展示',
    cover: 'https://p3-luna.douyinpic.com/img/tos-cn-v-2774c002/o8FQKiQQBxHWa2hzsBNAgYOX6iEHEAibADAbfB~tplv-b829550vbb-resize:960:960.png',
  },
];

const CATEGORY_GROUPS = [
  {
    title: '推荐',
    data: [{ id: '0', title: '每日推荐' }],
  },
  {
    title: '曲风',
    data: [
      { id: '14', title: '流行' },
      { id: '8', title: '华语' },
      { id: '9', title: '欧美' },
      { id: '20', title: '国风' },
      { id: '18', title: '民谣' },
      { id: '15', title: '摇滚' },
      { id: '38', title: '说唱' },
      { id: '16', title: '电子' },
      { id: '19', title: 'R&B' },
    ],
  },
  {
    title: '场景',
    data: [
      { id: '69', title: '治愈' },
      { id: '45', title: '睡前' },
      { id: '40', title: '学习' },
    ],
  },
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

function imageUrl(image, suffix = '') {
  if (!image?.uri) return '';
  const base = image.urls?.[0] || 'https://p3-luna.douyinpic.com/img/';
  return `${base}${image.uri}${suffix}`;
}

function pcParams() {
  const now = Date.now();
  return {
    aid: '386088',
    app_name: 'luna_pc',
    region: 'cn',
    geo_region: 'cn',
    os_region: 'cn',
    sim_region: '',
    device_id: String(now),
    cdid: '',
    iid: String(now + 1),
    version_name: '3.3.0',
    version_code: '30030000',
    channel: 'official',
    build_mode: 'master',
    network_carrier: '',
    ac: 'wifi',
    tz_name: 'Asia/Shanghai',
    resolution: '',
    device_platform: 'windows',
    device_type: 'Windows',
    os_version: 'Windows 11',
    fp: String(now),
  };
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

function chartSong(track) {
  const id = text(track?.id);
  const artists = (track?.artists || []).map((x) => trim(x?.name)).filter(Boolean);
  return {
    platform: PLATFORM,
    id,
    title: trim(track?.name),
    artist: artists.join('/'),
    album: trim(track?.album?.name),
    artwork: imageUrl(track?.album?.url_cover, '~c5_375x375.jpg'),
    duration: Math.round(num(track?.duration) / 1000),
    raw: { id },
  };
}

async function fetchChart(id) {
  try {
    const res = await axios.get(`${CHART_URL}/${encodeURIComponent(id)}`, {
      params: pcParams(),
      timeout: 20000,
    });
    if (res.data?.chart?.track_ranks?.length) return res.data.chart;
  } catch (e) {
    // 回退移动端接口
  }
  const res = await axios.get(`${CHART_FALLBACK_URL}/${encodeURIComponent(id)}`, {
    params: { charge: '0' },
    timeout: 20000,
  });
  return res.data?.chart || null;
}

async function getTopLists() {
  return [
    {
      title: '汽水官方榜',
      data: CHARTS.map((x) => ({
        id: x.id,
        title: x.title,
        description: x.description,
        artwork: x.cover,
      })),
    },
  ];
}

async function getTopListDetail(topListItem, page = 1) {
  const id = text(topListItem?.id);
  if (!id || page > 1) return { isEnd: true, musicList: [] };
  const chart = await fetchChart(id);
  if (!chart) return { isEnd: true, musicList: [] };
  const musicList = (chart.track_ranks || []).map((x) => chartSong(x.track)).filter((x) => x.id && x.title);
  return { isEnd: true, musicList };
}

async function getRecommendSheetTags() {
  const data = CATEGORY_GROUPS.map((g) => ({ title: g.title, data: g.data }));
  return {
    data,
    pinned: data.flatMap((g) => g.data).slice(0, 4),
  };
}

function sheetItem(item) {
  const id = text(item?.id);
  const title = trim(item?.title || item?.public_title);
  if (!id || !title) return null;
  return {
    platform: PLATFORM,
    id,
    title,
    artist: trim(item?.owner?.nickname || item?.owner?.public_name),
    artwork: imageUrl(item?.url_cover, '~c5_300x300.jpg'),
    description: trim(item?.desc),
    playCount: num(item?.stats?.count_played),
    worksNum: num(item?.count_tracks || item?.resource_cnt?.track_cnt),
  };
}

async function getRecommendSheetsByTag(tag, page = 1) {
  if (page > 1) return { isEnd: true, data: [] };
  const channel = Number(tag?.id || 0);
  const res = await axios.post(
    DISCOVER_URL,
    {
      block_type: 'discover_playlist_mix',
      feed_discover_extra: {},
      latest_douyin_liked_playlist_show_ts: 0,
      sub_channel_id: Number.isFinite(channel) ? channel : 0,
    },
    {
      params: pcParams(),
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      timeout: 20000,
    },
  );
  const seen = new Set();
  const data = [];
  for (const block of res.data?.inner_block || []) {
    for (const resource of block?.resources || []) {
      const item = sheetItem(resource?.entity?.playlist);
      if (!item || seen.has(item.id)) continue;
      seen.add(item.id);
      data.push(item);
    }
  }
  return { isEnd: true, data };
}

async function getMusicSheetInfo(sheet, page = 1) {
  const id = text(sheet?.id);
  if (!id || page > 1) return { musicList: [], isEnd: true };
  const res = await axios.get(PLAYLIST_URL, {
    params: {
      ...pcParams(),
      playlist_id: id,
      cursor: '',
      count: 100,
    },
    timeout: 20000,
  });
  const musicList = (res.data?.media_resources || [])
    .map((x) => chartSong(x?.entity?.track_wrapper?.track))
    .filter((x) => x.id && x.title);
  return { isEnd: true, musicList };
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
  getTopLists,
  getTopListDetail,
  getRecommendSheetTags,
  getRecommendSheetsByTag,
  getMusicSheetInfo,
  importMusicItem,
};

if (typeof module !== 'undefined' && module.exports && (typeof module.exports === 'object' || typeof module.exports === 'function')) { module.exports.version = "1.0.1"; module.exports.author = '平西散人'; }
