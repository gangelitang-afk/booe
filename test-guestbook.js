// 单元测试：私密来信 API（隐私隔离 + 蜜罐 + 限流 + 飞书 Webhook/应用机器人推送）
import assert from 'node:assert/strict';
import worker from './_worker.js';

import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

// Run the actual D1 statements against SQLite, including conditional claims.
function createMockDB(initialRows = [], legacy = false) {
  const sql = new DatabaseSync(':memory:');
  if (legacy) {
    sql.exec('CREATE TABLE messages(id TEXT PRIMARY KEY,name TEXT NOT NULL,content TEXT NOT NULL,created_at TEXT NOT NULL,ip TEXT)');
  } else {
    const schema = readFileSync(new URL('./schema.sql',import.meta.url),'utf8');
    sql.exec(schema);
    sql.exec(schema);
  }
  for (const row of initialRows) {
    sql.prepare('INSERT INTO messages (id,name,content,created_at,ip) VALUES (?,?,?,?,?)')
      .run(row.id,row.name,row.content,row.created_at,row.ip);
  }
  return {
    sql,
    get rows() { return sql.prepare('SELECT * FROM messages ORDER BY rowid').all(); },
    prepare(text) {
      const stmt = sql.prepare(text);
      let args = [];
      return {
        bind(...values) { args = values; return this; },
        async first() { return stmt.get(...args) ?? null; },
        async all() { return {results:stmt.all(...args)}; },
        async run() { return {success:true,meta:stmt.run(...args)}; }
      };
    }
  };
}

function createMockCtx() {
  const promises = [];
  return {
    waitUntil(p) { promises.push(p); },
    async flush() { await Promise.all(promises); },
  };
}

async function runTests() {
  const origFetch = globalThis.fetch;

  try {
    // 1. 公开 GET 绝不返回历史来信内容，仅返回 count
    {
      const db = createMockDB([
        { id: '1', name: '张三', content: '私密内容A', created_at: '2026-12-01T10:00:00.000Z', ip: '1.1.1.1' },
      ]);
      const env = { DB: db, GUESTBOOK_ADMIN_KEY: 'super-secret-owner-key' };
      const res = await worker.fetch(new Request('https://booe.xyz/api/guestbook'), env, createMockCtx());
      const body = await res.json();
      assert.equal(res.status, 200);
      assert.equal(body.ok, true);
      assert.equal(body.private, true);
      assert.equal(body.count, 1);
      assert.equal('messages' in body, false, 'Public GET must NEVER expose messages');
      assert.equal(res.headers.get('Cache-Control'), 'no-store');
      console.log('✓ Test 1: Public GET hides all visitor messages and only returns count');
    }

    // 2. 错误 Token 也无法读取历史来信；正确 Owner Token 可以读取
    {
      const db = createMockDB([
        { id: '1', name: '张三', content: '私密内容A', created_at: '2026-12-01T10:00:00.000Z', ip: '1.1.1.1' },
      ]);
      const env = { DB: db, GUESTBOOK_ADMIN_KEY: 'super-secret-owner-key' };

      const badRes = await worker.fetch(
        new Request('https://booe.xyz/api/guestbook', {
          headers: { Authorization: 'Bearer wrong-key' },
        }),
        env,
        createMockCtx()
      );
      const badBody = await badRes.json();
      assert.equal('messages' in badBody, false);

      const okRes = await worker.fetch(
        new Request('https://booe.xyz/api/guestbook', {
          headers: { Authorization: 'Bearer super-secret-owner-key' },
        }),
        env,
        createMockCtx()
      );
      const okBody = await okRes.json();
      assert.equal(okBody.messages.length, 1);
      assert.equal(okBody.messages[0].content, '私密内容A');
      console.log('✓ Test 2: Owner Bearer auth works with constant-time check');
    }

    // 3. POST 入库 + 触发飞书 Webhook（带加签）异步推送
    {
      const db = createMockDB();
      const ctx = createMockCtx();
      const calls = [];
      globalThis.fetch = async (url, init) => {
        calls.push({ url, body: JSON.parse(init.body) });
        return Response.json({ code: 0, msg: 'success' });
      };

      const env = {
        DB: db,
        FEISHU_WEBHOOK_URL: 'https://open.feishu.cn/open-apis/bot/v2/hook/test-hook',
        FEISHU_WEBHOOK_SECRET: 'hook-secret-123',
      };

      const req = new Request('https://booe.xyz/api/guestbook', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'CF-Connecting-IP': '2.2.2.2',
        },
        body: JSON.stringify({
          name: '老朋友',
          contact: 'friend@example.com',
          content: '页面很舒服，私密信箱体验很好！',
        }),
      });

      const res = await worker.fetch(req, env, ctx);
      const body = await res.json();
      await ctx.flush();

      assert.equal(res.status, 200);
      assert.equal(body.ok, true);
      assert.equal(db.rows.length, 1);
      assert.ok(db.rows[0].content.includes('【回信方式】friend@example.com'));
      assert.equal(db.rows[0].notify_status,'sent');
      assert.equal(calls.length, 1);
      assert.equal(calls[0].url, env.FEISHU_WEBHOOK_URL);
      assert.equal(calls[0].body.msg_type, 'interactive');
      assert.ok(calls[0].body.timestamp);
      assert.ok(calls[0].body.sign);
      assert.ok(JSON.stringify(calls[0].body.card).includes('老朋友'));
      assert.ok(JSON.stringify(calls[0].body.card).includes('friend@example'));
      console.log('✓ Test 3: POST persists to D1 and sends signed Feishu Webhook card');
    }

    // 4. POST 复用现有飞书自建应用机器人直推单聊（FEISHU_APP_ID + SECRET + CHAT_ID）
    {
      const db = createMockDB();
      const ctx = createMockCtx();
      const calls = [];
      globalThis.fetch = async (url, init) => {
        calls.push({ url, headers: init.headers, body: JSON.parse(init.body) });
        if (String(url).includes('tenant_access_token')) {
          return Response.json({ code: 0, tenant_access_token: 't-mock-token', expire: 7200 });
        }
        return Response.json({ code: 0, data: { message_id: 'om_mock' } });
      };

      const env = {
        DB: db,
        FEISHU_APP_ID: 'cli_mock',
        FEISHU_APP_SECRET: 'sec_mock',
        FEISHU_CHAT_ID: 'oc_mock_chat',
      };

      const req = new Request('https://booe.xyz/api/guestbook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '3.3.3.3' },
        body: JSON.stringify({ content: '测试复用自建应用推送' }),
      });

      const res = await worker.fetch(req, env, ctx);
      const body = await res.json();
      await ctx.flush();

      assert.equal(res.status, 200);
      assert.equal(body.ok, true);
      assert.equal(body.message.name, '匿名');
      assert.equal(db.rows[0].notify_status,'sent');
      assert.equal(calls.length, 2);
      assert.ok(calls[0].url.includes('/auth/v3/tenant_access_token/internal'));
      assert.ok(calls[1].url.includes('/im/v1/messages?receive_id_type=chat_id'));
      assert.equal(calls[1].headers.Authorization, 'Bearer t-mock-token');
      assert.equal(calls[1].body.receive_id, 'oc_mock_chat');
      assert.equal(calls[1].body.msg_type, 'interactive');
      console.log('✓ Test 4: POST pushes card via existing Feishu App Bot API');
    }

    // 5. 蜜罐拦截 + 30 秒限流 + 飞书异常不阻塞主流程
    {
      const db = createMockDB();
      const ctx = createMockCtx();
      let fetchCount = 0;
      globalThis.fetch = async () => {
        fetchCount++;
        throw new Error('simulated network blip');
      };

      const env = { DB: db, FEISHU_WEBHOOK_URL: 'https://open.feishu.cn/open-apis/bot/v2/hook/fail' };

      // Honeypot
      const botRes = await worker.fetch(
        new Request('https://booe.xyz/api/guestbook', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '4.4.4.4' },
          body: JSON.stringify({ content: 'spam', website: 'http://spam.example' }),
        }),
        env,
        ctx
      );
      assert.equal((await botRes.json()).ok, true);
      assert.equal(db.rows.length, 0);
      assert.equal(fetchCount, 0);

      // Real submission survives Feishu network failure
      const realRes = await worker.fetch(
        new Request('https://booe.xyz/api/guestbook', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '5.5.5.5' },
          body: JSON.stringify({ content: '即使推送失败也要正常存库' }),
        }),
        env,
        ctx
      );
      await ctx.flush();
      assert.equal(realRes.status, 200);
      assert.equal(db.rows.length, 1);

      assert.equal(db.rows[0].notify_last_error,'network_or_timeout');
      // Rate limit within 30s
      const rateRes = await worker.fetch(
        new Request('https://booe.xyz/api/guestbook', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '5.5.5.5' },
          body: JSON.stringify({ content: '连发第二条' }),
        }),
        env,
        ctx
      );
      assert.equal(rateRes.status, 429);
      console.log('✓ Test 5: Honeypot drops spam, Feishu failure is non-fatal, 30s rate limit active');
    }

    // 6. 渐进增强：无 JS 原生表单 POST 正常入库并 303 跳转
    {
      const db = createMockDB();
      const ctx = createMockCtx();
      const formBody = new URLSearchParams({ name: '书生', content: '无JS也能投递' });
      const res = await worker.fetch(
        new Request('https://booe.xyz/api/guestbook', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'CF-Connecting-IP': '6.6.6.6',
          },
          body: formBody.toString(),
        }),
        { DB: db },
        ctx
      );
      assert.equal(res.status, 303);
      assert.ok(res.headers.get('Location').endsWith('/talk.html?sent=1'));
      assert.equal(db.rows.length, 1);
      console.log('✓ Test 6: Progressive-enhancement form POST succeeds and redirects');
    }

    const api = 'https://booe.xyz/api/guestbook';
    const key = 'test-only-key';
    const headers = { Authorization:'Bearer '+key };
    const post = (env, ctx) => worker.fetch(new Request(api, {
      method:'POST', body:JSON.stringify({content:'信件正文', contact:'test@example.com'})
    }),env,ctx);
    const pending = (env,h=headers) => worker.fetch(new Request(api+'?status=pending_notify',{headers:h}),env);
    const retry = (env,id,h=headers) => worker.fetch(new Request(api+'/retry-notify',{
      headers:h, method:'POST', body:JSON.stringify({id})
    }),env);
    const webhook = 'https://example.invalid/private-hook';
    {
      const db = createMockDB(), ctx = createMockCtx();
      const env = { DB:db, GUESTBOOK_ADMIN_KEY:key, FEISHU_WEBHOOK_URL:webhook };
      let calls = 0;
      globalThis.fetch = async () => {
        calls++;
        return Response.json({code:19001,msg:'private error details'});
      };
      const res = await post(env,ctx);
      assert.equal(res.status,200);
      await ctx.flush();
      const {id} = db.rows[0];
      assert.equal(db.rows.length,1);
      assert.equal(db.rows[0].notify_status,'failed');
      assert.equal(db.rows[0].notify_attempts,1);
      assert.equal(db.rows[0].notify_last_error,'webhook_rejected');
      assert(db.rows[0].notify_updated_at);
      assert.equal((await pending(env,{})).status,401);
      assert.equal((await retry(env,id,{Authorization:'Bearer bad'})).status,401);
      assert.equal((await retry({...env,GUESTBOOK_ADMIN_KEY:''},id)).status,401);
      assert.equal((await retry(env,null)).status,400);
      assert.equal(calls,1);
      const queue = await (await pending(env)).json();
      assert.equal(queue.count,1);
      assert.equal(queue.messages[0].id,id);
      assert.doesNotMatch(JSON.stringify(queue),/正文|private|example|contact|content/);
      const anon = await (await worker.fetch(new Request(api),env)).json();
      assert.deepEqual(anon,{ok:true,private:true,count:1});

      let release, started;
      const sending = new Promise(resolve=>started=resolve);
      globalThis.fetch = async (_,init) => {
        calls++;
        started(JSON.parse(init.body));
        return new Promise(resolve=>release=resolve);
      };
      const first = retry(env,id);
      const payload = await sending;
      assert.match(JSON.stringify(payload),/信件正文/);
      assert.match(JSON.stringify(payload),/test@example/);
      assert.equal((await (await retry(env,id)).json()).status,'skipped');
      release(Response.json({code:0}));
      assert.equal((await (await first).json()).status,'sent');
      assert.equal((await (await retry(env,id)).json()).status,'skipped');
      assert.equal(db.rows[0].notify_status,'sent');
      assert.equal(db.rows[0].notify_attempts,2);
      assert.equal(db.rows[0].notify_last_error,null);
      assert.equal((await (await pending(env)).json()).count,0);
      assert.equal(calls,2);
      console.log('✓ Test 7: failed → admin queue → concurrent retry → sent, no duplicate or public exposure');
    }
    {
      const db = createMockDB(), ctx = createMockCtx();
      const env = { DB:db,GUESTBOOK_ADMIN_KEY:key };
      globalThis.fetch = async () => { throw Error('unexpected'); };
      await post(env,ctx);
      await ctx.flush();
      assert.equal(db.rows[0].notify_status,'unconfigured');
      assert.equal(db.rows[0].notify_attempts,0);
      const {id} = db.rows[0];
      env.FEISHU_WEBHOOK_URL = webhook;
      globalThis.fetch = async () => new Response('bad gateway');
      assert.equal((await (await retry(env,id)).json()).status,'failed');
      db.sql.exec("UPDATE messages SET notify_status='sending', notify_updated_at='2000-01-01'");
      globalThis.fetch = async () => Response.json({StatusCode:0});
      assert.equal((await (await retry(env,id)).json()).status,'sent');
      console.log('✓ Test 8: missing configuration, malformed response and expired claim');
    }
    {
      const db = createMockDB([],true), ctx = createMockCtx();
      const env = { DB:db,GUESTBOOK_ADMIN_KEY:key,FEISHU_WEBHOOK_URL:webhook };
      let calls = 0;
      globalThis.fetch = async ()=>{ calls++; return Response.json({code:0}); };
      assert.equal((await post(env,ctx)).status,200);
      await ctx.flush();
      assert.equal(db.rows.length,1);
      assert.equal(calls,1);
      const {id,content} = db.rows[0];
      assert.equal((await pending(env)).status,503);
      assert.equal((await retry(env,id)).status,503);
      db.sql.exec(readFileSync(new URL('./migrations/0002_guestbook_notify_status.sql',import.meta.url),'utf8'));
      assert.equal(db.rows[0].content,content);
      assert.equal(db.rows[0].notify_status,'legacy');
      assert.equal((await (await retry(env,id)).json()).status,'skipped');
      assert.equal(calls,1);
      db.sql.exec("UPDATE messages SET created_at='2020-01-01'");
      assert.equal((await post(env,ctx)).status,200);
      await ctx.flush();
      assert.equal(db.rows[1].notify_status,'sent');
      assert.equal(calls,2);
      // A rolled-back Worker still writes the five original columns.
      db.sql.exec("INSERT INTO messages (id,name,content,created_at,ip) VALUES ('rollback','test','test','2020-01-01','test')");
      assert.equal((await (await retry(env,'rollback')).json()).status,'skipped');
      assert.equal(calls,2);
      console.log('✓ Test 9: old schema, D1 migration, no historical replay, new tracking enabled');
    }
    console.log('\nAll 9 guestbook tests passed!');
  } finally {
    globalThis.fetch = origFetch;
  }
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
