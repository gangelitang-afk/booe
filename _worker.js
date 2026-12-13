// ============================================================
// booe.xyz 全站入口 —— Workers Builds 高级模式
// - /api/guestbook : 私密来信 API（D1 落盘 + 飞书异步即时推送）
// - /api/ludo/create : 创建飞行棋房间
// - /ws/ludo/:room  : 飞行棋 WebSocket 实时通信
// - 其他所有请求   : 交给静态资产（env.ASSETS）
// ============================================================

import { LudoRoom, COLORS } from './ludo-room.js';
import { GomokuRoom } from './gomoku-room.js';
export { LudoRoom, GomokuRoom };

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    // ---- 留言板 / 私密来信 API ----
    if (url.pathname === '/api/guestbook') {
      return handleGuestbook(request, env, ctx);
    }

    // ---- 创建飞行棋房间 ----
    if (url.pathname === '/api/ludo/create' && request.method === 'POST') {
      return handleLudoCreate(request, env);
    }

    // ---- 飞行棋房间 WebSocket ----
    if (url.pathname.startsWith('/ws/ludo/')) {
      const roomId = url.pathname.split('/')[3];
      if (roomId && /^\d{4}$/.test(roomId)) {
        const id = env.LUDO_ROOM.idFromName(roomId);
        const stub = env.LUDO_ROOM.get(id);
        return stub.fetch(request);
      }
      return Response.json({ ok: false, error: '房间号格式不对' }, { status: 400 });
    }

    // ---- 创建五子棋房间 ----
    if (url.pathname === '/api/gomoku/create' && request.method === 'POST') {
      return handleGomokuCreate(request, env);
    }

    // ---- 五子棋房间 WebSocket ----
    if (url.pathname.startsWith('/ws/gomoku/')) {
      const roomId = url.pathname.split('/')[3];
      if (roomId && /^\d{4}$/.test(roomId)) {
        const id = env.GOMOKU_ROOM.idFromName(roomId);
        const stub = env.GOMOKU_ROOM.get(id);
        return stub.fetch(request);
      }
      return Response.json({ ok: false, error: '房间号格式不对' }, { status: 400 });
    }

    // ---- 其余请求：静态资产 ----
    return env.ASSETS.fetch(request);
  }
};

// ================= 飞行棋房间创建 =================
async function handleLudoCreate(request, env) {
  // 生成不重复的 4 位房间号
  let roomId;
  for (let i = 0; i < 20; i++) {
    roomId = String(Math.floor(1000 + Math.random() * 9000));
    const id = env.LUDO_ROOM.idFromName(roomId);
    const stub = env.LUDO_ROOM.get(id);
    try {
      const res = await stub.fetch('https://room/status');
      if (res.status === 404) break; // 房间不存在，可用
    } catch (_) {
      break;
    }
  }
  return Response.json({ ok: true, roomId });
}

// ================= 五子棋房间创建 =================
async function handleGomokuCreate(request, env) {
  let roomId;
  for (let i = 0; i < 20; i++) {
    roomId = String(Math.floor(1000 + Math.random() * 9000));
    const id = env.GOMOKU_ROOM.idFromName(roomId);
    const stub = env.GOMOKU_ROOM.get(id);
    try {
      const res = await stub.fetch('https://room/status');
      if (res.status === 404) break; // 房间不存在，可用
    } catch (_) {
      break;
    }
  }
  return Response.json({ ok: true, roomId });
}

// ================= 私密来信（D1 + 飞书推送） =================
const JSON_NO_STORE = { 'Cache-Control': 'no-store' };

async function timingSafeEqualText(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false;
  const enc = new TextEncoder();
  const [ha, hb] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(a)),
    crypto.subtle.digest('SHA-256', enc.encode(b)),
  ]);
  const ua = new Uint8Array(ha);
  const ub = new Uint8Array(hb);
  let diff = 0;
  for (let i = 0; i < ua.length; i++) diff |= ua[i] ^ ub[i];
  return diff === 0;
}

async function isOwnerAuthorized(request, env) {
  const adminKey = String(env.GUESTBOOK_ADMIN_KEY || '').trim();
  if (!adminKey) return false;
  const auth = request.headers.get('Authorization') || '';
  const match = auth.match(/^Bearer\s+(.+)$/i);
  if (!match) return false;
  return timingSafeEqualText(match[1].trim(), adminKey);
}

function formatBeijingTime(iso) {
  try {
    const parts = new Intl.DateTimeFormat('zh-CN', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(new Date(iso));
    const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
    return `${map.year}-${map.month}-${map.day} ${map.hour}:${map.minute} (北京时间)`;
  } catch {
    return String(iso || '');
  }
}

function escapeLarkMd(text) {
  return String(text || '').replace(/([\\`*_{}[\]()#+\-.!>])/g, '\\$1');
}

function buildFeishuLetterCard({ name, contact, content, created_at }) {
  const metaLines = [
    `**署名：** ${escapeLarkMd(name)}`,
    `**时间：** ${formatBeijingTime(created_at)}`,
  ];
  if (contact) {
    metaLines.push(`**回信方式：** ${escapeLarkMd(contact)}`);
  }

  return {
    config: {
      wide_screen_mode: true,
      enable_forward: true,
    },
    header: {
      template: 'carmine',
      title: {
        tag: 'plain_text',
        content: '数字基地 · 收到一封新来信',
      },
    },
    elements: [
      {
        tag: 'markdown',
        content: metaLines.join('\n'),
      },
      {
        tag: 'hr',
      },
      {
        tag: 'markdown',
        content: escapeLarkMd(content),
      },
      {
        tag: 'hr',
      },
      {
        tag: 'note',
        elements: [
          {
            tag: 'plain_text',
            content: '私密信箱投递（网页不公开展示）· booe.xyz/talk.html',
          },
        ],
      },
    ],
  };
}

async function signFeishuWebhook(timestamp, secret) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(`${timestamp}\n${secret}`),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new Uint8Array(0));
  let binary = '';
  for (const byte of new Uint8Array(sig)) binary += String.fromCharCode(byte);
  return btoa(binary);
}

async function sendFeishuWebhook(env, card) {
  const webhookUrl = String(env.FEISHU_WEBHOOK_URL || '').trim();
  if (!webhookUrl) return false;

  const payload = {
    msg_type: 'interactive',
    card,
  };

  const secret = String(env.FEISHU_WEBHOOK_SECRET || '').trim();
  if (secret) {
    const timestamp = String(Math.floor(Date.now() / 1000));
    payload.timestamp = timestamp;
    payload.sign = await signFeishuWebhook(timestamp, secret);
  }

  const res = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || (typeof data.code === 'number' && data.code !== 0) || (typeof data.StatusCode === 'number' && data.StatusCode !== 0)) {
    throw new Error(`Feishu webhook failed: status=${res.status} body=${JSON.stringify(data)}`);
  }
  return true;
}

async function sendFeishuAppMessage(env, card) {
  const appId = String(env.FEISHU_APP_ID || '').trim();
  const appSecret = String(env.FEISHU_APP_SECRET || '').trim();
  const chatId = String(env.FEISHU_CHAT_ID || '').trim();
  const openId = String(env.FEISHU_OPEN_ID || '').trim();
  const receiveId = chatId || openId;
  const receiveIdType = chatId ? 'chat_id' : 'open_id';

  if (!appId || !appSecret || !receiveId) return false;

  const tokenRes = await fetch('https://open.feishu.cn/open-apis/auth/v3/tenant_access_token/internal', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ app_id: appId, app_secret: appSecret }),
  });
  const tokenData = await tokenRes.json().catch(() => ({}));
  if (!tokenRes.ok || tokenData.code !== 0 || !tokenData.tenant_access_token) {
    throw new Error(`Feishu token failed: status=${tokenRes.status} body=${JSON.stringify(tokenData)}`);
  }

  const msgRes = await fetch(
    `https://open.feishu.cn/open-apis/im/v1/messages?receive_id_type=${receiveIdType}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        Authorization: `Bearer ${tokenData.tenant_access_token}`,
      },
      body: JSON.stringify({
        receive_id: receiveId,
        msg_type: 'interactive',
        content: JSON.stringify(card),
      }),
    }
  );
  const msgData = await msgRes.json().catch(() => ({}));
  if (!msgRes.ok || msgData.code !== 0) {
    throw new Error(`Feishu IM send failed: status=${msgRes.status} body=${JSON.stringify(msgData)}`);
  }
  return true;
}

async function notifyFeishu(env, record) {
  try {
    const card = buildFeishuLetterCard(record);
    if (String(env.FEISHU_WEBHOOK_URL || '').trim()) {
      await sendFeishuWebhook(env, card);
      return;
    }
    if (String(env.FEISHU_APP_ID || '').trim() && String(env.FEISHU_APP_SECRET || '').trim()) {
      await sendFeishuAppMessage(env, card);
    }
  } catch (err) {
    console.error(JSON.stringify({
      event: 'guestbook_feishu_notify_failed',
      letterId: record.id,
      error: err instanceof Error ? err.message : String(err),
    }));
  }
}

async function parseGuestbookBody(request) {
  const ct = (request.headers.get('Content-Type') || '').toLowerCase();
  if (ct.includes('application/x-www-form-urlencoded') || ct.includes('multipart/form-data')) {
    const fd = await request.formData();
    return {
      isForm: true,
      data: {
        name: fd.get('name'),
        contact: fd.get('contact'),
        content: fd.get('content'),
        website: fd.get('website'),
      },
    };
  }
  const data = await request.json();
  return { isForm: false, data };
}

async function handleGuestbook(request, env, ctx) {
  if (!env.DB) {
    return Response.json({ ok: false, error: '数据库未连接' }, { status: 500, headers: JSON_NO_STORE });
  }

  // 公开 GET 仅返回累计收信封数，不暴露任何访客来信内容
  if (request.method === 'GET') {
    const row = await env.DB.prepare('SELECT COUNT(*) AS count FROM messages').first();
    const count = Number(row?.count ?? 0);

    if (await isOwnerAuthorized(request, env)) {
      const { results } = await env.DB.prepare(
        'SELECT id, name, content, created_at FROM messages ORDER BY created_at DESC LIMIT 50'
      ).all();
      return Response.json({ ok: true, private: true, count, messages: results }, { headers: JSON_NO_STORE });
    }

    return Response.json({ ok: true, private: true, count }, { headers: JSON_NO_STORE });
  }

  if (request.method === 'POST') {
    let parsed;
    try {
      parsed = await parseGuestbookBody(request);
    } catch {
      return Response.json({ ok: false, error: '格式不对' }, { status: 400, headers: JSON_NO_STORE });
    }

    const body = parsed.data || {};
    // 蜜罐拦截：若机器人自动填写隐藏字段，静默返回成功且不入库、不推送
    if (String(body.website || '').trim()) {
      const fake = { id: 'ok', name: '匿名', created_at: new Date().toISOString() };
      if (parsed.isForm) {
        return Response.redirect(new URL('/talk.html?sent=1', request.url), 303);
      }
      return Response.json({ ok: true, message: fake }, { headers: JSON_NO_STORE });
    }

    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    const last = await env.DB.prepare(
      'SELECT created_at FROM messages WHERE ip = ? ORDER BY created_at DESC LIMIT 1'
    ).bind(ip).first();

    if (last) {
      const lastTime = new Date(last.created_at).getTime();
      if (Date.now() - lastTime < 30 * 1000) {
        return Response.json({ ok: false, error: '太快了，歇 30 秒再写' }, { status: 429, headers: JSON_NO_STORE });
      }
    }

    const name = String(body.name || '').trim().slice(0, 20) || '匿名';
    const contact = String(body.contact || '').trim().slice(0, 80);
    const content = String(body.content || '').trim().slice(0, 800);
    if (!content) {
      return Response.json({ ok: false, error: '写点什么再落笔' }, { status: 400, headers: JSON_NO_STORE });
    }

    const id = crypto.randomUUID();
    const created_at = new Date().toISOString();
    const storedContent = contact ? `${content}\n\n【回信方式】${contact}` : content;

    await env.DB.prepare(
      'INSERT INTO messages (id, name, content, created_at, ip) VALUES (?, ?, ?, ?, ?)'
    ).bind(id, name, storedContent, created_at, ip).run();

    // 异步推送飞书通知（不阻塞访客提交，也不因推送波动丢失数据）
    const notifyPromise = notifyFeishu(env, { id, name, contact, content, created_at });
    if (ctx && typeof ctx.waitUntil === 'function') {
      ctx.waitUntil(notifyPromise);
    } else {
      await notifyPromise;
    }

    if (parsed.isForm) {
      return Response.redirect(new URL('/talk.html?sent=1', request.url), 303);
    }

    return Response.json(
      { ok: true, message: { id, name, contact, content, created_at } },
      { headers: JSON_NO_STORE }
    );
  }

  return Response.json({ ok: false, error: '不支持的方法' }, { status: 405, headers: JSON_NO_STORE });
}
