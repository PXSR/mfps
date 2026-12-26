// 酷我 v1.0.1 — 自建 MusicFree 插件；优先官方接口，第三方中转在描述中标注。
// 生成时间：2026-12-26T10:23:29.294Z；源文件：musicfree-re/own/src/kuwo.js
// 酷我音乐 —— 官方 www.kuwo.cn 搜索 + nmobi.kuwo.cn 取链，无第三方中转。
const axios = require('axios');

const PLATFORM = 'kuwo';
const SEARCH_URL = 'https://www.kuwo.cn/search/searchMusicBykeyWord';
const PLAY_URL = 'https://nmobi.kuwo.cn/mobi.s';
const BANG_LIST_URL = 'http://wapi.kuwo.cn/api/pc/bang/list';
const BANG_SONG_URL = 'http://kbangserver.kuwo.cn/ksong.s';
const TAG_LIST_URL = 'http://wapi.kuwo.cn/api/pc/classify/playlist/getTagList';
const TAG_PLAYLIST_URL = 'http://wapi.kuwo.cn/api/pc/classify/playlist/getTagPlayList';
const TAG_ER_URL = 'http://mobileinterfaces.kuwo.cn/er.s';
const SHEET_DETAIL_URL = 'http://nplserver.kuwo.cn/pl.svc';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const HEADERS = {
  'User-Agent': UA,
  'Referer': 'https://www.kuwo.cn/',
  'Accept': 'application/json, text/plain, */*',
};
const PAGE_SIZE = 20;

function text(v) {
  return v === undefined || v === null ? '' : String(v);
}

function trim(v) {
  return text(v).trim();
}

function cover(path) {
  const p = trim(path);
  if (!p) return '';
  if (/^https?:\/\//i.test(p)) return p;
  return `https://img1.kuwo.cn/star/albumcover/${p}`;
}

function normalize(doc) {
  const rid = trim(doc.DC_TARGETID || doc.MUSICRID || '').replace(/^MUSIC_/, '');
  return {
    platform: PLATFORM,
    id: rid,
    title: trim(doc.NAME || doc.SONGNAME),
    artist: trim(doc.ARTIST || doc.AARTIST || doc.FARTIST),
    album: trim(doc.ALBUM),
    artwork: cover(doc.web_albumpic_short || doc.MVPIC),
    duration: Number(doc.DURATION) || 0,
    raw: {
      rid,
      pay: text(doc.PAY),
      alias: trim(doc.ALIAS || doc.SUBTITLE),
      minfo: text(doc.MINFO || doc.N_MINFO),
    },
  };
}

function sheetItem(x) {
  return {
    type: '2',
    id: text(x.id),
    title: trim(x.name || x.title),
    artist: trim(x.uname || x.artist),
    artwork: trim(x.img || x.pic || x.cover),
    description: trim(x.info || x.desc),
    playCount: Number(x.listencnt || x.playnum) || 0,
    worksNum: Number(x.total || x.songnum || x.musicnum) || 0,
  };
}

function bangSong(x, artwork = '') {
  const rid = text(x.id || x.rid).replace(/^MUSIC_/, '');
  return {
    platform: PLATFORM,
    id: rid,
    title: trim(x.name || x.songname),
    artist: trim(x.artist || x.artistname),
    album: trim(x.album),
    artwork,
    duration: Number(x.duration) || 0,
    raw: { rid },
  };
}

async function search(query, page = 1, type = 'music') {
  if (type === 'album' || type === 'artist' || type === 'playlist') {
    return { isEnd: true, data: [] };
  }
  const res = await axios.get(SEARCH_URL, {
    params: {
      all: query,
      pn: Math.max(0, page - 1),
      rn: PAGE_SIZE,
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
    headers: HEADERS,
    timeout: 20000,
  });
  const docs = res.data?.abslist || [];
  const data = docs.map(normalize).filter((it) => it.id && it.title);
  return { isEnd: data.length < PAGE_SIZE, data };
}

function bitrateFor(quality) {
  if (quality === 'low') return '48kaac';
  if (quality === 'high') return '320kmp3';
  if (quality === 'super') return 'flac';
  return '128kmp3';
}

async function getMediaSource(item, quality = 'standard') {
  const rid = item?.raw?.rid || item?.id;
  if (!rid) throw new Error('酷我曲目缺少 rid');
  let br = bitrateFor(quality);
  let res = await axios.get(PLAY_URL, {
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
    headers: HEADERS,
    timeout: 20000,
  });
  let url = res.data?.data?.url || '';
  if (!url && br !== '128kmp3') {
    res = await axios.get(PLAY_URL, {
      params: {
        f: 'web',
        type: 'convert_url_with_sign',
        br: '128kmp3',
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
      headers: HEADERS,
      timeout: 20000,
    });
    url = res.data?.data?.url || '';
  }
  if (!url) throw new Error('酷我未返回播放地址（该曲目可能需要 VIP）');
  return {
    url,
    quality,
    headers: { 'User-Agent': UA, 'Referer': 'https://www.kuwo.cn/' },
  };
}

async function getTopLists() {
  const res = await axios.get(BANG_LIST_URL, {
    headers: HEADERS,
    timeout: 20000,
  });
  const groups = res.data?.child || [];
  return groups
    .map((group) => {
      const items = (group.child || [])
        .filter((x) => text(x.sourceid) && trim(x.name))
        .map((x) => ({
          type: '3',
          id: text(x.sourceid),
          title: trim(x.name),
          description: trim(x.intro),
          coverImg: trim(x.pic5 || x.pic2 || x.pic),
          artwork: trim(x.pic5 || x.pic2 || x.pic),
          worksNum: 0,
        }));
      return items.length ? { title: trim(group.disname) || '榜单', data: items } : null;
    })
    .filter(Boolean);
}

async function getTopListDetail(topListItem, page = 1) {
  const id = text(topListItem?.id);
  if (!id) throw new Error('榜单缺少 id');
  const pageSize = 80;
  const res = await axios.get(BANG_SONG_URL, {
    params: {
      from: 'pc',
      fmt: 'json',
      pn: Math.max(1, page) - 1,
      rn: pageSize,
      type: 'bang',
      data: 'content',
      id,
      show_copyright_off: 0,
      pcmp4: 1,
      isbang: 1,
      userid: 0,
      httpStatus: 1,
    },
    headers: HEADERS,
    timeout: 20000,
  });
  const artwork = text(res.data?.pic) || topListItem?.artwork || topListItem?.coverImg || '';
  const list = (res.data?.musiclist || []).map((x) => bangSong(x, artwork)).filter((x) => x.id);
  return {
    isEnd: list.length < pageSize,
    topListItem: {
      type: '3',
      id,
      title: topListItem?.title || res.data?.name || '榜单',
      description: topListItem?.description || res.data?.info || '',
      coverImg: topListItem?.coverImg || artwork,
      artwork: topListItem?.artwork || artwork,
      worksNum: topListItem?.worksNum || list.length,
    },
    musicList: list,
  };
}

async function getRecommendSheetTags() {
  const res = await axios.get(TAG_LIST_URL, {
    params: {
      cmd: 'rcm_keyword_playlist',
      user: 0,
      prod: 'kwplayer_pc_9.1.1.2',
      vipver: '9.1.1.2',
      source: 'kwplayer_pc_9.1.1.2',
      loginUid: 0,
      loginSid: 0,
      appUid: 38668888,
    },
    headers: HEADERS,
    timeout: 20000,
  });
  const groups = res.data?.data || [];
  const data = [];
  const pinned = [];
  for (const group of groups) {
    const items = (group.data || [])
      // digest 10000 是普通歌单，nplserver 能取详情；digest 43 是专区专题，详情接口返回空。
      .filter((x) => text(x.id) && trim(x.name) && text(x.digest) === '10000')
      .map((x) => ({ id: text(x.id), title: trim(x.name) }));
    if (!items.length) continue;
    data.push({ title: trim(group.name) || '分类', data: items });
    if (pinned.length < 6) pinned.push(items[0]);
  }
  return { pinned, data };
}

async function getRecommendSheetsByTag(tag, page = 1) {
  const id = text(tag?.id);
  const pageSize = 20;
  if (!id) {
    const res = await axios.get(
      'http://wapi.kuwo.cn/api/pc/classify/playlist/getRcmPlayList',
      {
        params: { loginUid: 0, loginSid: 0, appUid: 38668888, pn: Math.max(1, page) - 1, rn: pageSize, order: 'hot' },
        headers: HEADERS,
        timeout: 20000,
      }
    );
    const list = (res.data?.data?.data || []).map(sheetItem).filter((x) => x.id && x.title);
    return { isEnd: list.length < pageSize, data: list };
  }
  const res = await axios.get(TAG_PLAYLIST_URL, {
    params: {
      loginUid: 0,
      loginSid: 0,
      appUid: 38668888,
      pn: Math.max(1, page) - 1,
      rn: pageSize,
      id,
    },
    headers: HEADERS,
    timeout: 20000,
  });
  let list = (res.data?.data?.data || []).map(sheetItem).filter((x) => x.id && x.title);
  if (!list.length) {
    const fallback = await axios.get(TAG_ER_URL, {
      params: { type: 'get_pc_qz_data', f: 'web', id, prod: 'pc' },
      headers: HEADERS,
      timeout: 20000,
    });
    const blocks = Array.isArray(fallback.data) ? fallback.data : [];
    list = blocks
      .flatMap((b) => (b.list || []).map(sheetItem))
      .filter((x) => x.id && x.title)
      .slice(0, pageSize);
  }
  return { isEnd: list.length < pageSize, data: list };
}

async function getMusicSheetInfo(sheet, page = 1) {
  const id = text(sheet?.id);
  if (!id) throw new Error('歌单缺少 id');
  const pageSize = 100;
  const res = await axios.get(SHEET_DETAIL_URL, {
    params: {
      op: 'getlistinfo',
      pid: id,
      pn: Math.max(1, page) - 1,
      rn: pageSize,
      encode: 'utf8',
      keyset: 'pl2012',
      identity: 'kuwo',
      pcmp4: 1,
      vipver: 1,
      newver: 1,
    },
    headers: HEADERS,
    timeout: 20000,
  });
  const list = (res.data?.musiclist || []).map((x) => bangSong(x, '')).filter((x) => x.id);
  return {
    isEnd: list.length < pageSize,
    sheetItem: {
      type: '2',
      id,
      title: trim(res.data?.title) || sheet?.title || '歌单',
      artist: trim(res.data?.uname) || sheet?.artist || '',
      artwork: text(res.data?.pic) || sheet?.artwork || sheet?.coverImg || '',
      description: trim(res.data?.info) || sheet?.description || '',
      playCount: Number(res.data?.playnum) || 0,
      worksNum: Number(res.data?.total) || sheet?.worksNum || list.length,
    },
    musicList: list,
  };
}

function importMusicItem(rawItem) {
  const rid = text(rawItem?.raw?.rid || rawItem?.id).replace(/^MUSIC_/, '');
  if (!rid) throw new Error('无效的酷我曲目');
  return {
    platform: PLATFORM,
    id: rid,
    title: trim(rawItem?.title),
    artist: trim(rawItem?.artist),
    album: trim(rawItem?.album),
    artwork: text(rawItem?.artwork),
    duration: Number(rawItem?.duration) || 0,
    raw: { rid, pay: text(rawItem?.raw?.pay) },
  };
}

module.exports = {
  platform: PLATFORM,
  version: '1.0.0',
  name: '酷我音乐',
  description: '酷我官方搜索与取链；标准 128k、high 320k、super FLAC，VIP 曲目可能受限。',
  supportedSearchType: ['music'],
  defaultSearchType: 'music',
  primaryKey: 'id',
  source: PLATFORM,
  search,
  getMediaSource,
  getTopLists,
  getTopListDetail,
  getRecommendSheetTags,
  getRecommendSheetsByTag,
  getMusicSheetInfo,
  importMusicItem,
  getLyric: async () => null,
};

if (typeof module !== 'undefined' && module.exports && (typeof module.exports === 'object' || typeof module.exports === 'function')) { module.exports.version = "1.0.1"; module.exports.author = '平西散人'; }
