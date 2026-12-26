// QQ v1.0.1 — 自建 MusicFree 插件；优先官方接口，第三方中转在描述中标注。
// 生成时间：2026-12-26T10:23:29.293Z；源文件：musicfree-re/own/src/qq.js
// QQ音乐（自建）：官方搜索 + CgiGetVkey 取链；免费曲可播，VIP 返回 null。
const axios = require('axios');
const CryptoJS = require('crypto-js');

const PLATFORM = 'qq';
const SOURCE = 'qq-own';
const SEARCH_URL = 'https://c.y.qq.com/soso/fcgi-bin/client_search_cp';
const API_URL = 'https://u.y.qq.com/cgi-bin/musicu.fcg';
const TOPLIST_DETAIL_URL = 'https://c.y.qq.com/v8/fcg-bin/fcg_v8_toplist_cp.fcg';
const SHEET_TAG_URL = 'https://c.y.qq.com/splcloud/fcgi-bin/fcg_get_diss_tag_conf.fcg';
const SHEET_LIST_URL = 'https://c.y.qq.com/splcloud/fcgi-bin/fcg_get_diss_by_tag.fcg';
const SHEET_DETAIL_URL = 'https://i.y.qq.com/qzone-music/fcg-bin/fcg_ucc_getcdinfo_byids_cp.fcg';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36';

const PLANS = [
  { quality: 'super', prefix: 'F000', ext: 'flac', sizeKey: 'sizeflac', bit: 930 },
  { quality: 'high', prefix: 'M800', ext: 'mp3', sizeKey: 'size320', bit: 320 },
  { quality: 'standard', prefix: 'M500', ext: 'mp3', sizeKey: 'size128', bit: 128 },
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

function artwork(mid) {
  return mid ? `https://y.qq.com/music/photo_new/T002R300x300M000${mid}.jpg` : '';
}

function secureUrl(url) {
  return text(url).replace(/^http:\/\//, 'https://');
}

function songItem(x) {
  const d = x?.data || x || {};
  return {
    platform: PLATFORM,
    id: text(d.songmid),
    title: trim(d.songname),
    artist: (d.singer || []).map((s) => trim(s.name)).filter(Boolean).join('/'),
    album: trim(d.albumname),
    artwork: artwork(text(d.albummid)),
    duration: num(d.interval),
    raw: {
      songmid: text(d.songmid),
      songid: text(d.songid),
      media_mid: text(d.media_mid || d.strMediaMid),
      albummid: text(d.albummid),
      size128: num(d.size128),
      size320: num(d.size320),
      sizeflac: num(d.sizeflac),
      sizeape: num(d.sizeape),
      sizeogg: num(d.sizeogg),
      pay: d.pay || {},
    },
  };
}

function sheetItem(x) {
  const creator = x?.creator || {};
  return {
    type: '2',
    id: text(x.dissid || x.tid || x.id),
    title: trim(x.dissname || x.title),
    artist: trim(creator.name || x.creator_name || x.username),
    artwork: secureUrl(x.imgurl || x.img || x.coverImg),
    description: trim(x.introduction || x.intro || x.desc),
    playCount: num(x.listennum || x.listen_num || x.play_count),
    worksNum: num(x.song_count || x.song_num || x.track_count),
  };
}

function topListItem(x, groupName) {
  const cover = [x.frontPicUrl, x.mbFrontPicUrl, x.headPicUrl, x.musichallPicUrl]
    .map(secureUrl)
    .find((u) => u);
  return {
    type: '3',
    id: text(x.topId),
    title: trim(x.title),
    description: trim(x.intro || x.updateTips || x.period),
    coverImg: cover,
    artwork: cover,
    worksNum: num(x.totalNum),
    raw: { topId: text(x.topId), group: groupName || '' },
  };
}

function planIndex(quality) {
  if (quality === 'super') return 0;
  if (quality === 'high') return 1;
  return 2;
}

async function search(keyword, page = 1, type = 'music') {
  if (type !== 'music') {
    return { isEnd: true, data: [] };
  }
  const res = await axios.get(SEARCH_URL, {
    params: {
      w: trim(keyword),
      format: 'json',
      p: Math.max(1, page),
      n: 20,
      cr: 1,
      t: 0,
      aggr: 1,
      sem: 1,
      inCharset: 'utf8',
      outCharset: 'utf8',
    },
    headers: { Referer: 'https://y.qq.com/', 'User-Agent': UA },
    timeout: 20000,
  });
  const list = res.data?.data?.song?.list || [];
  return {
    isEnd: list.length < 20,
    data: list
      .filter((x) => x?.songmid)
      .map((x) => ({
        platform: PLATFORM,
        id: text(x.songmid),
        title: trim(x.songname),
        artist: (x.singer || []).map((s) => trim(s.name)).filter(Boolean).join('/'),
        album: trim(x.albumname),
        artwork: artwork(text(x.albummid)),
        duration: num(x.interval),
        raw: {
          songmid: text(x.songmid),
          songid: text(x.songid),
          media_mid: text(x.media_mid || x.strMediaMid),
          albummid: text(x.albummid),
          size128: num(x.size128),
          size320: num(x.size320),
          sizeflac: num(x.sizeflac),
          sizeape: num(x.sizeape),
          sizeogg: num(x.sizeogg),
          pay: x.pay || {},
        },
      })),
  };
}

async function fetchPurl(songmid, plan) {
  const filename = `${plan.prefix}${songmid}${songmid}.${plan.ext}`;
  const payload = {
    req_1: {
      module: 'vkey.GetVkeyServer',
      method: 'CgiGetVkey',
      param: {
        filename: [filename],
        guid: '10000',
        songmid: [songmid],
        songtype: [0],
        uin: '0',
        loginflag: 1,
        platform: '20',
      },
    },
    loginUin: '0',
    comm: { uin: '0', format: 'json', ct: 24, cv: 0 },
  };
  const res = await axios.post(API_URL, payload, {
    headers: { Referer: 'https://y.qq.com/', 'User-Agent': UA },
    timeout: 20000,
  });
  const data = res.data?.req_1?.data || {};
  const info = data.midurlinfo?.[0] || {};
  const purl = text(info.purl);
  if (!purl) {
    return null;
  }
  const sip = data.sip || [];
  const base = sip[1] || sip[0] || 'https://dl.stream.qqmusic.qq.com/';
  const url = /^https?:\/\//.test(purl) ? purl : `${base}${purl}`;
  return {
    url: url.replace(/^http:\/\//, 'https://'),
    quality: plan.quality,
    format: plan.ext,
  };
}

async function getMediaSource(musicItem, quality = 'standard') {
  const raw = musicItem?.raw || {};
  const songmid = text(raw.songmid || musicItem?.songmid || musicItem?._src?.qq?.mid || musicItem?.id);
  if (!songmid) {
    return null;
  }
  const start = planIndex(quality);
  for (let i = start; i < PLANS.length; i += 1) {
    const plan = PLANS[i];
    const size = num(raw[plan.sizeKey]);
    // 标准档没有 size 字段时仍尝试；高音质没有 size 时直接跳过，避免拿 128k 冒充。
    if (i === 2 || size > 0) {
      try {
        const result = await fetchPurl(songmid, plan);
        if (result) {
          return result;
        }
      } catch (e) {
        // 继续尝试更低档
      }
    }
  }
  return null;
}

async function getLyric(musicItem) {
  const songid = text(musicItem?.raw?.songid || musicItem?.id);
  if (!songid) {
    return null;
  }
  const payload = {
    req_1: {
      module: 'music.musichallSong.PlayLyricInfo',
      method: 'GetPlayLyricInfo',
      param: {
        trans_t: 0,
        roma_t: 0,
        crypt: 0,
        lrc_t: 0,
        interval: 208,
        trans: 1,
        ct: 6,
        singerName: '',
        type: 0,
        qrc_t: 0,
        cv: 80600,
        roma: 1,
        songID: /^\d+$/.test(songid) ? Number(songid) : songid,
        qrc: 0,
        albumName: '',
        songName: '',
      },
    },
    comm: {
      wid: '',
      tmeAppID: 'qqmusic',
      authst: '',
      uid: '',
      gray: '0',
      OpenUDID: '',
      ct: '6',
      patch: '2',
      psrf_qqopenid: '',
      sid: '',
      psrf_access_token_expiresAt: '',
      cv: '80600',
      gzip: '0',
      qq: '',
      nettype: '2',
      psrf_qqunionid: '',
      psrf_qqaccess_token: '',
      tmeLoginType: '2',
    },
  };
  const res = await axios.post(API_URL, payload, {
    headers: { Referer: 'https://y.qq.com/', 'User-Agent': UA },
    timeout: 20000,
  });
  const b64 = text(res.data?.req_1?.data?.lyric);
  if (!b64) {
    return null;
  }
  try {
    const rawLrc = CryptoJS.enc.Base64.parse(b64).toString(CryptoJS.enc.Utf8);
    return rawLrc ? { rawLrc } : null;
  } catch (e) {
    return null;
  }
}

async function getTopLists() {
  const payload = {
    comm: {
      cv: 4747474,
      ct: 24,
      format: 'json',
      inCharset: 'utf-8',
      outCharset: 'utf-8',
      notice: 0,
      platform: 'yqq.json',
      needNewCode: 1,
      uin: '0',
      g_tk_new_20200303: 5381,
      g_tk: 5381,
    },
    topList: {
      module: 'musicToplist.ToplistInfoServer',
      method: 'GetAll',
      param: {},
    },
  };
  const res = await axios.get(API_URL, {
    params: { format: 'json', data: JSON.stringify(payload) },
    headers: { Referer: 'https://y.qq.com/', 'User-Agent': UA },
    timeout: 20000,
  });
  const groups = res.data?.topList?.data?.group || [];
  return groups
    .map((group) => {
      const name = trim(group.groupName) || '榜单';
      const items = (group.toplist || [])
        .filter((x) => num(x.topId) > 0 && trim(x.title) && num(x.recType) !== 10010)
        .map((x) => topListItem(x, name));
      return items.length ? { title: name, data: items } : null;
    })
    .filter(Boolean);
}

async function getTopListDetail(topListItem, page = 1) {
  const topId = text(topListItem?.raw?.topId || topListItem?.id);
  if (!topId) {
    throw new Error('榜单缺少 topId');
  }
  const pageSize = 50;
  const begin = (Math.max(1, page) - 1) * pageSize;
  const res = await axios.get(TOPLIST_DETAIL_URL, {
    params: {
      topid: topId,
      song_begin: begin,
      song_num: pageSize,
      format: 'json',
      inCharset: 'utf8',
      outCharset: 'utf-8',
      notice: 0,
      platform: 'h5',
      needNewCode: 1,
      tpl: 3,
      page: 'detail',
      type: 'top',
    },
    headers: { Referer: 'https://y.qq.com/', 'User-Agent': UA },
    timeout: 20000,
  });
  const rows = res.data?.songlist || [];
  const list = rows.map((x) => songItem(x)).filter((x) => x.id);
  return {
    isEnd: list.length < pageSize,
    topListItem: {
      type: '3',
      id: topId,
      title: topListItem?.title || '榜单',
      description: topListItem?.description || '',
      coverImg: topListItem?.coverImg || topListItem?.artwork || '',
      artwork: topListItem?.artwork || topListItem?.coverImg || '',
      worksNum: topListItem?.worksNum || list.length,
    },
    musicList: list,
  };
}

async function getRecommendSheetTags() {
  const res = await axios.get(SHEET_TAG_URL, {
    params: { format: 'json', inCharset: 'utf8', outCharset: 'utf-8' },
    headers: { Referer: 'https://y.qq.com/', 'User-Agent': UA },
    timeout: 20000,
  });
  const categories = res.data?.data?.categories || [];
  const data = categories
    .map((group) => {
      const items = (group.items || [])
        .filter((x) => x.usable !== 0 && num(x.categoryId) !== 0 && num(x.categoryId) !== 10000000)
        .map((x) => ({ id: text(x.categoryId), title: trim(x.categoryName) }));
      return items.length ? { title: trim(group.categoryGroupName) || '分类', data: items } : null;
    })
    .filter(Boolean);
  return {
    pinned: [
      { id: '165', title: '国语' },
      { id: '6', title: '流行' },
      { id: '166', title: '粤语' },
      { id: '39', title: 'ACG' },
      { id: '133', title: '影视' },
    ],
    data,
  };
}

async function getRecommendSheetsByTag(tag, page = 1) {
  const categoryId = text(tag?.id) || '0';
  const pageSize = 30;
  const sin = (Math.max(1, page) - 1) * pageSize;
  const res = await axios.get(SHEET_LIST_URL, {
    params: {
      picmid: 1,
      rnd: Math.random(),
      g_tk: 5381,
      loginUin: 0,
      hostUin: 0,
      format: 'json',
      inCharset: 'utf8',
      outCharset: 'utf-8',
      notice: 0,
      platform: 'yqq.json',
      needNewCode: 0,
      categoryId,
      sortId: 5,
      sin,
      ein: sin + pageSize - 1,
    },
    headers: { Referer: 'https://y.qq.com/', 'User-Agent': UA },
    timeout: 20000,
  });
  const list = (res.data?.data?.list || []).map(sheetItem).filter((x) => x.id && x.title);
  return {
    isEnd: list.length < pageSize,
    data: list,
  };
}

async function getMusicSheetInfo(sheet, page = 1) {
  const id = text(sheet?.id);
  if (!id) {
    throw new Error('歌单缺少 id');
  }
  const res = await axios.get(SHEET_DETAIL_URL, {
    params: {
      type: 1,
      json: 1,
      utf8: 1,
      onlysong: 0,
      disstid: id,
      format: 'json',
      g_tk: 5381,
      loginUin: 0,
      hostUin: 0,
      inCharset: 'utf8',
      outCharset: 'utf-8',
      notice: 0,
      platform: 'yqq',
      needNewCode: 0,
    },
    headers: { Referer: 'https://y.qq.com/', 'User-Agent': UA },
    timeout: 20000,
  });
  const cd = res.data?.cdlist?.[0] || {};
  const list = (cd.songlist || []).map((x) => songItem(x)).filter((x) => x.id);
  return {
    isEnd: true,
    sheetItem: {
      type: '2',
      id,
      title: trim(cd.dissname || sheet?.title),
      artist: trim(cd.nickname || sheet?.artist),
      artwork: secureUrl(cd.logo || sheet?.artwork || sheet?.coverImg),
      description: trim(cd.desc || sheet?.description),
      playCount: num(cd.visitnum || sheet?.playCount),
      worksNum: num(cd.songnum || sheet?.worksNum),
    },
    musicList: list,
  };
}

function importMusicItem(musicItem) {
  return musicItem;
}

module.exports = {
  platform: PLATFORM,
  appSrc: SOURCE,
  order: 4,
  supportedSearchType: ['music'],
  supportedQualities: {
    low: { quality: 'low', description: '128k mp3' },
    standard: { quality: 'standard', description: '128k mp3' },
    high: { quality: 'high', description: '320k mp3（有版权时）' },
    super: { quality: 'super', description: 'FLAC（有版权时）' },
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
