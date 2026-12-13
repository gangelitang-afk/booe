// 单元测试：私密来信 API（隐私隔离 + 蜜罐 + 限流 + 飞书 Webhook/应用机器人推送）
import assert from 'node:assert/strict';
import worker from './_worker.js';

function createMockDB(initialRows = []) {
  const rows = [...initialRows];
  return {
    rows,
    prepare(sql) {
      let args = [];
      const stmt = {
        bind(...b) { args = b; return stmt; },
        async first() {
          if (sql.includes('COUNT(*)')) {
            return { count: rows.length };
          }
          if (sql.includes('WHERE ip = ?')) {
            const matched = rows
              .filter((r) => r.ip === args[0])
              .sort((a, b) => b.created_at.localeCompare(a.created_at));
            return matched[0] || null;
          }
          return null;
        },
        async all() {
          const sorted = [...rows].sort((a, b) => b.created_at.localeCompare(a.created_at));
          return { results: sorted.slice(0, 50) };
        },
        async run() {
          if (sql.includes('INSERT INTO messages')) {
            const [id, name, content, created_at, ip] = args;
            rows.push({ id, name, content, created_at, ip });
          }
          return { success: true };
        },
      };
      return stmt;
    },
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

    console.log('\nAll 6 guestbook tests passed!');
  } finally {
    globalThis.fetch = origFetch;
  }
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
