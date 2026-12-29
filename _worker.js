// ============================================================
// booe.xyz 全站入口 —— Workers Builds 高级模式
// - /api/guestbook : 私密来信 API（D1 落盘 + 飞书异步即时推送）
// - /api/v3 与 /ws/v3 房间（gomoku、ludo、lantern，白名单见 rooms/access.js），四位旧房仅供排空
// - 其他所有请求   : 交给静态资产（env.ASSETS）
// ============================================================

import { LudoRoom } from './ludo-room.js';
import { GomokuRoom } from './gomoku-room.js';
export { LudoRoom, GomokuRoom };

import { routeRoom } from './rooms/access.js';
export { GameRoom } from './rooms/game-room.js';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    // ---- 留言板 / 私密来信 API ----
    if (url.pathname === '/api/guestbook/retry-notify') return notificationAdmin(request, env, true);
    if (url.pathname === '/api/guestbook') {
      if (request.method === 'GET' && url.searchParams.get('status') === 'pending_notify') {
        return notificationAdmin(request, env, false);
      }
      return handleGuestbook(request, env, ctx);
    }

    if (/^\/(api|ws)\/v3\//.test(url.pathname)) return routeRoom(request, env);
    if (/^\/api\/(gomoku|ludo)\/create$/.test(url.pathname)) {
      return Response.json({error:'UPGRADE_REQUIRED'}, {status:410});
    }
    const old = url.pathname.match(/^\/ws\/(gomoku|ludo)\/(\d{4})$/);
    if (old) {
      const ns = old[1] === 'ludo' ? env.LUDO_ROOM : env.GOMOKU_ROOM;
      return ns.get(ns.idFromName(old[2])).fetch(request);
    }

    // ---- 其余请求：静态资产 ----
    return env.ASSETS.fetch(request);
  }
};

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

class DeliveryError extends Error {}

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
    signal: AbortSignal.timeout(8000),
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || (data?.code ?? data?.StatusCode) !== 0 || (data?.StatusCode ?? 0) !== 0) {
    throw new DeliveryError('webhook_rejected');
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
    signal: AbortSignal.timeout(8000),
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ app_id: appId, app_secret: appSecret }),
  });
  const tokenData = await tokenRes.json().catch(() => ({}));
  if (!tokenRes.ok || tokenData?.code !== 0 || !tokenData.tenant_access_token) {
    throw new DeliveryError('token_rejected');
  }

  const msgRes = await fetch(
    `https://open.feishu.cn/open-apis/im/v1/messages?receive_id_type=${receiveIdType}`,
    {
      method: 'POST',
      signal: AbortSignal.timeout(8000),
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
  if (!msgRes.ok || msgData?.code !== 0) {
    throw new DeliveryError('im_rejected');
  }
  return true;
}

// Pending rows survive a lost waitUntil. A single conditional write claims each
// attempt, including retries after a Worker stopped before recording the result.
const retryable = `(notify_status IN ('pending','failed','unconfigured')
  OR (notify_status = 'sending' AND notify_updated_at < ?))`;
const staleBefore = () => new Date(Date.now() - 5 * 60_000).toISOString();
const missingColumns = err => /(?:no such column: (?:messages\.)?|has no column named )notify_/i.test(err?.message || '');
const configured = value => Boolean(String(value || '').trim());

async function notifyFeishu(env, record) {
  const card = buildFeishuLetterCard(record);
  return configured(env.FEISHU_WEBHOOK_URL)
    ? sendFeishuWebhook(env, card)
    : sendFeishuAppMessage(env, card);
}

async function deliver(env, id, initial) {
  const enabled = configured(env.FEISHU_WEBHOOK_URL) ||
    (configured(env.FEISHU_APP_ID) && configured(env.FEISHU_APP_SECRET) &&
      (configured(env.FEISHU_CHAT_ID) || configured(env.FEISHU_OPEN_ID)));
  const claimedAt = new Date().toISOString();
  // Only a new pending letter may be claimed by the initial background job.
  const condition = initial ? "notify_status = 'pending'" : retryable;
  const params = [enabled ? 'sending' : 'unconfigured', enabled ? 1 : 0, claimedAt, id];
  if (!initial) params.push(staleBefore());
  const row = await env.DB.prepare(`UPDATE messages SET notify_status = ?,
    notify_attempts = notify_attempts + ?, notify_updated_at = ?, notify_last_error = NULL
    WHERE id = ? AND ${condition}
    RETURNING id, name, content, created_at, notify_attempts`).bind(...params).first();
  if (!row) return 'skipped';
  if (!enabled) return 'unconfigured';

  let status = 'sent', error = null;
  try {
    // The stored body already contains the reply address, if supplied.
    await notifyFeishu(env, initial || row);
  } catch (err) {
    status = 'failed';
    // Never persist response bodies, network URLs, tokens or letter text.
    error = err instanceof DeliveryError ? err.message : 'network_or_timeout';
  }
  await env.DB.prepare(`UPDATE messages SET notify_status = ?, notify_last_error = ?, notify_updated_at = ?
    WHERE id = ? AND notify_status = 'sending' AND notify_attempts = ?`)
    .bind(status, error, new Date().toISOString(), id, row.notify_attempts).run();
  return status;
}

async function notificationAdmin(request, env, retry) {
  const reply = (body,status=200) => Response.json(body,{status,headers:JSON_NO_STORE});
  if (!(await isOwnerAuthorized(request,env))) return reply({ok:false,error:'unauthorized'},401);
  if (retry && request.method !== 'POST') return reply({ok:false,error:'method_not_allowed'},405);
  try {
    if (retry) {
      const body = await request.json().catch(()=>null);
      if (typeof body?.id !== 'string' || !body.id.trim() || body.id.length>128) {
        return reply({ok:false,error:'invalid_id'},400);
      }
      const status = await deliver(env,body.id);
      return reply({ok:status==='sent',status});
    }
    const { results } = await env.DB.prepare(`SELECT id, notify_status, notify_attempts,
      notify_last_error, notify_updated_at, COUNT(*) OVER () AS total
      FROM messages WHERE ${retryable} ORDER BY COALESCE(notify_updated_at,created_at),id LIMIT 50`)
      .bind(staleBefore()).all();
    return reply({ok:true,count:results[0]?.total ?? 0,messages:results.map(({total,...row})=>row)});
  } catch (err) {
    return reply({ok:false,error:missingColumns(err)?'migration_required':'storage_unavailable'},503);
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

    const values = [id, name, storedContent, created_at, ip];
    let tracked = true;
    try {
      await env.DB.prepare(
        "INSERT INTO messages (id, name, content, created_at, ip, notify_status, notify_updated_at) VALUES (?, ?, ?, ?, ?, 'pending', ?)"
      ).bind(...values, created_at).run();
    } catch (err) {
      if (!missingColumns(err)) throw err;
      tracked = false;
      await env.DB.prepare(
        'INSERT INTO messages (id, name, content, created_at, ip) VALUES (?, ?, ?, ?, ?)'
      ).bind(...values).run();
    }

    // 异步推送飞书通知（不阻塞访客提交，也不因推送波动丢失数据）
    const letter = { id, name, contact, content, created_at };
    const notifyPromise = (tracked ? deliver(env, id, letter) : notifyFeishu(env, letter))
      .catch(() => console.warn('guestbook_notification_unavailable'));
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
