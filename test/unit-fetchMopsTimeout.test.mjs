import assert from 'assert/strict'
import vm from 'vm'
import wpw from 'w-playwright'
import fetchMops, { MARKET_KINDS, getPayload } from '../src/fetchMops.mjs'
import serveWith from './tools/serveWith.mjs'
import captureLogs from './tools/captureLogs.mjs'
import spyTimers from './tools/spyTimers.mjs'


//本檔以w-playwright之setBrowserTypeForTest替身取代BrowserType, 全程不啟動任何瀏覽器
//頁內函數以原始碼字串於全域範圍重建後執行(同瀏覽器之序列化), 引用模組層變數者會以ReferenceError現形
//對應: README〈Options for fetchMops〉timeout與關閉瀏覽器之規則、共用選項之重試規則
describe('unit-fetchMops之時限、重試與關閉(不啟動瀏覽器)', function() {

    let nMarket = MARKET_KINDS.length
    let restores = []

    afterEach(async function() {
        for (let f of restores.splice(0).reverse()) {
            await f()
        }
    })

    let runInPage = (fn, arg) => vm.runInThisContext(`(${fn})`)(structuredClone(arg))

    //重試等待(5000之倍數, 至多30000)縮為0, 其餘時限照原值
    let isRetryWait = (t) => t % 5000 === 0 && t <= 30000

    async function run(opt, fake = {}, shorten = isRetryWait) {
        let st = { gotos: [], waits: [], evals: [], closed: 0 }
        let page = {
            goto: async (...a) => {
                st.gotos.push(a)
                return fake.goto && fake.goto(st.gotos.length)
            },
            waitForTimeout: async (t) => {
                st.waits.push(t)
                return fake.wait && fake.wait(t, st.waits.length)
            },
            evaluate: (fn, arg) => {
                st.evals.push(arg)
                return (fake.evaluate || runInPage)(fn, arg)
            },
        }
        let nLaunch = 0
        let restore = wpw.setBrowserTypeForTest({
            launch: async () => {
                nLaunch++
                if (fake.launch) {
                    await fake.launch(nLaunch)
                }
                return {
                    newPage: async () => (fake.newPage ? fake.newPage(page) : page),
                    close: () => {
                        st.closed++
                        return fake.close ? fake.close() : Promise.resolve()
                    },
                }
            },
        })
        let sp = spyTimers(shorten)
        let t = null
        try {
            //timeout取非5000倍數之值, 不與重試等待混淆(預設30000會被shorten縮為0)
            //apiUrl預設為連不到之本機位址, 任何情形皆不向外連線
            t = await captureLogs(() => fetchMops({ apiUrl: 'http://127.0.0.1:1/api', timeout: 29001, useShowLog: false, ...opt }))
        }
        finally {
            sp.restore()
            restore()
        }
        return { ...st, ...t, ms: sp.ms }
    }

    async function serve(handler) {
        let svr = await serveWith(handler)
        restores.push(() => svr.close())
        return svr
    }

    let ok = async () => ({ json: { code: 200, result: [] }, raw: '' })

    it('站方不回應時, 頁內請求於opt.timeout到期即中止, 視為暫時性失敗而重試, 各市場別回error為timeout', async function() {
        let svr = await serve(() => {})
        let t = await run({ apiUrl: svr.url('/api'), timeout: 50, maxRetries: 1, useShowLog: true })
        assert.equal(t.error, null)
        assert.equal(t.value.hasError, true)
        assert.deepEqual(t.value.results.map((v) => v.error), Array(nMarket).fill('timeout'))
        assert.equal(svr.paths.length, nMarket * 2)
        assert.equal(t.ms.filter((v) => v === 50).length, nMarket * 2)
        assert.ok(t.lines.includes(`[${MARKET_KINDS[0].name}][Retry 1/1] timeout — 等待 5s 後重試...`), t.lines.join('\n'))
        assert.equal(t.closed, 1)
    })

    it('標頭已到而內容遲未傳完者亦受同一時限', async function() {
        let svr = await serve((req, res) => {
            res.writeHead(200, { 'Content-Type': 'application/json' })
            res.write('{"code":200,')
        })
        let t = await run({ apiUrl: svr.url('/api'), timeout: 50, maxRetries: 0 })
        assert.equal(t.error, null)
        assert.deepEqual(t.value.results.map((v) => v.error), Array(nMarket).fill('timeout'))
        assert.equal(svr.paths.length, nMarket)
    })

    it('頁面本身無回應時, 由node端以timeout加10秒之保護時限判為逾時並重試', async function() {
        let t = await run(
            { timeout: 50, maxRetries: 1 },
            { evaluate: () => new Promise(() => {}) },
            (v) => v === 10050 || isRetryWait(v),
        )
        assert.equal(t.error, null)
        assert.deepEqual(t.value.results.map((v) => v.error), Array(nMarket).fill('timeout'))
        assert.equal(t.evals.length, nMarket * 2)
        assert.equal(t.ms.filter((v) => v === 10050).length, nMarket * 2)
    })

    it('opt.timeout經參數傳入頁面, 未給或無效者取預設30000; node端保護時限不超出計時器上限', async function() {
        let r = []
        for (let timeout of [undefined, 0, -1, 1.5, 'abc', 2147483648, 50, '50', 1, 2147483647]) {
            let t = await run({ timeout, maxRetries: 0 }, { evaluate: ok })
            //開啟分頁之時限固定60000, 不屬本案
            r.push([t.evals[0].timeout, Math.max(...t.ms.filter((v) => v !== 60000))])
        }
        let d = [30000, 40000]
        assert.deepEqual(r, [d, d, d, d, d, d, [50, 30000], [50, 30000], [1, 30000], [2147483647, 2147483647]])
    })

    it('頁內請求為POST之JSON, 內容為該市場別之payload; 成功時回傳json且不重試', async function() {
        let reqs = []
        let svr = await serve(async (req) => {
            let s = ''
            for await (let c of req) {
                s += c
            }
            reqs.push([req.method, req.headers['content-type'], JSON.parse(s)])
            return { code: 200, result: [{ n: reqs.length }] }
        })
        let t = await run({ apiUrl: svr.url('/api'), maxRetries: 3 })
        assert.deepEqual(reqs, MARKET_KINDS.map((v) => ['POST', 'application/json', getPayload(v.marketKind)]))
        assert.equal(t.value.hasError, false)
        assert.deepEqual(t.value.results.map((v) => [v.market, v.marketKind, v.data]), MARKET_KINDS.map((v, i) => [v.name, v.marketKind, { code: 200, result: [{ n: i + 1 }] }]))
        assert.ok(t.value.results.every((v) => !('error' in v)))
    })

    it('頁內請求完成後即清除時限計時器', async function() {
        let svr = await serve(() => ({ code: 200, result: [] }))
        let set = globalThis.setTimeout
        let clear = globalThis.clearTimeout
        let ids = []
        let cleared = new Set()
        globalThis.setTimeout = (fn, t, ...a) => {
            let id = set(fn, t, ...a)
            if (t === 54321) {
                ids.push(id)
            }
            return id
        }
        globalThis.clearTimeout = (id) => {
            cleared.add(id)
            return clear(id)
        }
        restores.push(() => {
            globalThis.setTimeout = set
            globalThis.clearTimeout = clear
        })
        let restore = wpw.setBrowserTypeForTest({
            launch: async () => ({
                newPage: async () => ({ goto: async () => {}, waitForTimeout: async () => {}, evaluate: runInPage }),
                close: async () => {},
            }),
        })
        restores.push(restore)
        await fetchMops({ apiUrl: svr.url('/api'), timeout: 54321, maxRetries: 0, useShowLog: false })
        assert.equal(ids.length, nMarket)
        assert.ok(ids.every((id) => cleared.has(id)))
    })

    it('HTTP 5xx、403、429與網路錯誤重試; 非200之code、非JSON不重試; 406為正常空結果', async function() {
        let mode = ''
        let svr = await serve((req, res) => {
            if (/^\d+$/.test(mode)) {
                res.writeHead(Number(mode))
                res.end('x')
                return undefined
            }
            if (mode === 'reset') {
                req.socket.destroy()
                return undefined
            }
            return { app: { code: 500, message: '系統忙碌中' }, app0: { code: 501 }, null: null, none: { code: 406, message: '查無' }, html: '<p>維護中</p>' }[mode]
        })
        let r = []
        for (mode of ['500', '503', '403', '429', 'reset', 'app', 'app0', 'null', 'none', 'html']) {
            let n0 = svr.paths.length
            let t = await run({ apiUrl: svr.url('/api'), maxRetries: 1 })
            let v = t.value.results[0]
            r.push([mode, String(v.error).split('(')[0], (svr.paths.length - n0) / nMarket])
        }
        assert.deepEqual(r, [
            ['500', 'HTTP 500', 2],
            ['503', 'HTTP 503', 2],
            ['403', 'HTTP 403', 2],
            ['429', 'HTTP 429', 2],
            ['reset', 'TypeError: fetch failed', 2],
            ['app', 'MOPS code 500: 系統忙碌中', 1],
            ['app0', 'MOPS code 501: ', 1],
            ['null', 'MOPS code null: ', 1],
            ['none', 'undefined', 1],
            ['html', 'Parse Error', 1],
        ])
    })

    it('不重試之錯誤結果帶原始回應供除錯: application-level錯誤之data為json, 非JSON者data.raw為全文', async function() {
        let body = null
        let svr = await serve(() => body)
        body = { code: 500, message: 'm', pad: 'x'.repeat(600) }
        let t1 = await run({ apiUrl: svr.url('/api'), maxRetries: 0 })
        assert.deepEqual(t1.value.results[0].data, body)
        body = `<p>${'y'.repeat(600)}</p>`
        let t2 = await run({ apiUrl: svr.url('/api'), maxRetries: 0 })
        assert.deepEqual(t2.value.results[0].data, { error: 'Parse Error', raw: body, retryable: false })
    })

    it('查詢之重試等待為5000×n且至多30000毫秒, 重試後成功即採用成功之結果', async function() {
        let n = 0
        let t = await run({ maxRetries: 8 }, {
            evaluate: async () => {
                n++
                return n <= 7 ? { error: `e${n}`, retryable: true } : { json: { code: 200, result: [1] }, raw: '' }
            },
        })
        assert.equal(t.value.hasError, false)
        assert.equal(t.evals.length, nMarket + 7)
        assert.deepEqual(t.ms.filter((v) => isRetryWait(v)).slice(0, 7), [5000, 10000, 15000, 20000, 25000, 30000, 30000])
    })

    it('頁面執行本身拋錯(非逾時)者不重試, 以原錯誤reject並關閉瀏覽器', async function() {
        let e = new Error('page crashed')
        let t = await run({ maxRetries: 3 }, { evaluate: () => Promise.reject(e) })
        assert.equal(t.error, e)
        assert.equal(t.evals.length, 1)
        assert.equal(t.closed, 1)
    })

    it('啟動瀏覽器失敗之重試等待5000×n毫秒, 訊息載明次數與秒數', async function() {
        let t = await run({ maxRetries: 10, useShowLog: true }, {
            launch: (n) => (n <= 2 ? Promise.reject(new Error(`launch${n}`)) : null),
            evaluate: ok,
        })
        assert.deepEqual([t.error, t.value.hasError], [null, false])
        assert.deepEqual(t.ms.filter((v) => isRetryWait(v)).slice(0, 2), [5000, 10000])
        let lines = t.lines.filter((v) => v.includes('[browser.launch][Retry'))
        assert.deepEqual(lines.map((v) => v.replace(/\] .+ — /, '] — ')), [
            '[browser.launch][Retry 1/2] — 等待 5s 後重試...',
            '[browser.launch][Retry 2/2] — 等待 10s 後重試...',
        ])
    })

    it('導航失敗依maxRetries重試, 等待5000×n毫秒, 訊息內之網址遮罩, 用盡後以最後之原錯誤reject', async function() {
        let es = [1, 2, 3].map((n) => new Error(`goto${n} at http://u:p@host.example/page?k=1`))
        let t = await run({ maxRetries: 2, useShowLog: true, pageUrl: 'http://127.0.0.1:1/page' }, { goto: (n) => Promise.reject(es[n - 1]) })
        assert.equal(t.error, es[2])
        assert.deepEqual(t.gotos, Array(3).fill(['http://127.0.0.1:1/page', { waitUntil: 'networkidle', timeout: 60000 }]))
        assert.deepEqual(t.ms.filter((v) => isRetryWait(v)).slice(0, 2), [5000, 10000])
        assert.deepEqual(t.lines.filter((v) => v.includes('page.goto')), [
            '[page.goto][Retry 1/2] goto1 at http://*** — 等待 5s 後重試...',
            '[page.goto][Retry 2/2] goto2 at http://*** — 等待 10s 後重試...',
        ])
        let t2 = await run({ maxRetries: 2 }, { goto: (n) => (n < 2 ? Promise.reject(es[0]) : null), evaluate: ok })
        assert.deepEqual([t2.error, t2.gotos.length, t2.lines], [null, 2, []])
    })

    it('關閉瀏覽器失敗時照回已取得之結果, 只在useShowLog為true時印出, 且無未處理之拒絕', async function() {
        for (let close of [() => Promise.reject(new Error('close-x')), () => {
            throw new Error('close-x')
        }]) {
            let t = await run({}, { evaluate: ok, close })
            assert.deepEqual([t.error, t.value.hasError, t.value.results.length, t.lines, t.unhandled], [null, false, nMarket, [], []])
            let t2 = await run({ useShowLog: true }, { evaluate: ok, close })
            assert.deepEqual(t2.lines.filter((v) => v.includes('browser.close')), ['[browser.close] 關閉瀏覽器失敗：close-x'])
        }
    })

    it('關閉瀏覽器失敗不蓋掉原錯誤', async function() {
        let e = new Error('goto-x')
        let t = await run({ maxRetries: 0 }, { goto: () => Promise.reject(e), close: () => Promise.reject(new Error('close-x')) })
        assert.equal(t.error, e)
        assert.deepEqual(t.unhandled, [])
    })

    it('關閉瀏覽器遲未完成時以30秒為限, 照回已取得之結果', async function() {
        let t = await run({}, { evaluate: ok, close: () => new Promise(() => {}) }, (v) => v === 30000)
        assert.deepEqual([t.error, t.value.results.length, t.ms[t.ms.length - 1]], [null, nMarket, 30000])
    })

    it('開啟分頁遲未完成時以60秒為限而reject, 照常關閉瀏覽器; 其後才失敗者不產生未處理之拒絕', async function() {
        for (let late of [null, new Error('late-x')]) {
            let fail = null
            let t = await run({ useShowLog: true }, {
                newPage: () => new Promise((resolve, reject) => {
                    fail = reject
                }),
                close: async () => {
                    if (late) {
                        fail(late)
                    }
                },
            }, (v) => v === 60000)
            assert.deepEqual([t.error?.code, t.error?.message, t.closed, t.gotos.length, t.unhandled], ['TIMEOUT', 'browser.newPage timeout[60000ms]', 1, 0, []])
        }
    })

    it('開啟分頁失敗時以原錯誤reject並關閉瀏覽器', async function() {
        let e = new Error('newPage-x')
        let t = await run({}, { newPage: () => Promise.reject(e) })
        assert.deepEqual([t.error === e, t.closed], [true, 1])
    })

    it('頁面等待(載入後2秒、查詢間1秒)遲未完成時, 各以該秒數加10秒為限而reject, 照常關閉瀏覽器', async function() {
        for (let [nth, limit, nEval] of [[1, 12000, 0], [2, 11000, 1]]) {
            let t = await run({}, { evaluate: ok, wait: (ms, n) => (n === nth ? new Promise(() => {}) : null) }, (v) => v === limit)
            assert.deepEqual([t.error?.code, t.error?.message, t.closed, t.evals.length], ['TIMEOUT', `page.waitForTimeout timeout[${limit}ms]`, 1, nEval])
        }
    })

    it('baseDelayMs與maxDelayMs用於啟動、導航與查詢三處之重試等待, 未給或無效者取5000與30000', async function() {
        let go = async (o) => {
            let nEval = 0
            let t = await run({ maxRetries: 4, ...o }, {
                launch: (n) => (n <= 2 ? Promise.reject(new Error('launch-x')) : null),
                goto: (n) => (n <= 4 ? Promise.reject(new Error('goto-x')) : null),
                evaluate: async () => {
                    nEval++
                    return nEval <= 4 ? { error: 'x', retryable: true } : ok()
                },
            }, (v) => v % 5000 === 0 || v < 100)
            assert.equal(t.error, null)
            return t.ms.filter((v) => (v % 5000 === 0 && v <= 30000) || v < 100).slice(0, 10)
        }
        assert.deepEqual(await go({ baseDelayMs: 7, maxDelayMs: 20 }), [7, 14, 7, 14, 20, 20, 7, 14, 20, 20])
        assert.deepEqual(await go({ baseDelayMs: '7' }), [7, 14, 7, 14, 21, 28, 7, 14, 21, 28])
        assert.deepEqual(await go({ maxDelayMs: 1 }), Array(10).fill(1))
        for (let v of [undefined, 0, -1, 1.5, 'abc', 2147483648]) {
            assert.deepEqual(await go({ baseDelayMs: v, maxDelayMs: v }), [5000, 10000, 5000, 10000, 15000, 20000, 5000, 10000, 15000, 20000], String(v))
        }
    })

    it('頁內請求得可重試之HTTP錯誤時取消未讀之本文, 取消失敗或沒有本文者照回該錯誤; 成功者照讀', async function() {
        let of = globalThis.fetch
        restores.push(() => {
            globalThis.fetch = of
        })
        let n = 0
        let res = (status, body) => ({ status, ok: status < 300, body, text: async () => '{"code":200,"result":[]}' })
        let r = []
        for (let [status, cancel] of [[503, async () => {}], [403, async () => {}], [429, () => Promise.reject(new Error('cancel-x'))], [500, null], [200, async () => {}]]) {
            n = 0
            globalThis.fetch = async () => res(status, cancel && {
                cancel: () => {
                    n++
                    return cancel()
                },
            })
            let t = await run({ maxRetries: 0 })
            r.push([status, t.value.results[0].error, n, t.unhandled.length])
        }
        assert.deepEqual(r, [
            [503, 'HTTP 503', nMarket, 0],
            [403, 'HTTP 403', nMarket, 0],
            [429, 'HTTP 429', nMarket, 0],
            [500, 'HTTP 500', 0, 0],
            [200, undefined, 0, 0],
        ])
    })

    it('各市場別查詢之間等待1秒, 最後一個之後不再等待', async function() {
        let t = await run({}, { evaluate: ok })
        assert.deepEqual(t.waits, [2000, ...Array(nMarket - 1).fill(1000)])
    })

    it('匯出之MARKET_KINDS為副本, 使用端改寫不影響查詢之市場別', async function() {
        let olds = MARKET_KINDS.map((v) => ({ ...v }))
        restores.push(() => {
            MARKET_KINDS.splice(0, MARKET_KINDS.length, ...olds)
        })
        MARKET_KINDS[0].name = 'mutated'
        MARKET_KINDS.length = 1
        let t = await run({}, { evaluate: ok })
        assert.deepEqual(t.value.results.map((v) => [v.market, v.marketKind]), olds.map((v) => [v.name, v.marketKind]))
    })

    //對應: README〈Options for fetchMops〉pageUrl、apiUrl帶帳密或查詢參數時之訊息規則
    describe('pageUrl、apiUrl帶帳密或查詢參數時之訊息', function() {

        let PW = 'Qw7xL2mn'
        let TK = 'Zx81qLm7vR'
        let leaks = (s) => [PW, TK].some((v) => String(s).includes(v))

        it('導航失敗之reject不含帳密與查詢參數值, 保留名稱, 瀏覽器照常關閉', async function() {
            for (let [pageUrl, apiUrl] of [
                [`http://abc9z:${PW}@127.0.0.1:1/page`, 'http://127.0.0.1:1/api'],
                [`http://127.0.0.1:1/page?k=${TK}`, 'http://127.0.0.1:1/api'],
                [`http://127.0.0.1:1/page?k=${TK}`, `http://abc9z:${PW}@127.0.0.1:1/api`],
            ]) {
                let e = Object.assign(new Error(`page.goto: Timeout 60000ms exceeded.\nCall log:\n  - navigating to "${pageUrl}", waiting until "networkidle"\n`), { name: 'TimeoutError' })
                let t = await run({ pageUrl, apiUrl, maxRetries: 1, useShowLog: true }, { goto: () => Promise.reject(e) })
                assert.equal(t.error.name, 'TimeoutError')
                assert.ok(t.error.message.startsWith('page.goto: Timeout 60000ms exceeded.\nCall log:\n'), t.error.message)
                assert.deepEqual([leaks(t.error.message), leaks(t.error.stack), t.lines.some(leaks), t.closed], [false, false, false, 1], t.error.message)
            }
        })

        it('只有apiUrl帶憑證者, 附有該網址之reject亦遮罩', async function() {
            let apiUrl = `http://127.0.0.1:1/api?k=${TK}`
            let t = await run({ apiUrl, maxRetries: 0 }, { evaluate: () => Promise.reject(new Error(`page.evaluate: Target closed while requesting ${apiUrl}`)) })
            assert.equal(t.error.message, 'page.evaluate: Target closed while requesting http://127.0.0.1:1/api***')
        })

        it('頁內查詢之錯誤文字於node端遮罩, 各市場別之error與data.error一致, 重試訊息亦不含', async function() {
            for (let [apiUrl, head] of [
                [`http://abc9z:${PW}@127.0.0.1:1/api`, 'TypeError: Request cannot be constructed from a URL that includes credentials: '],
                [`http://127.0.0.1:99999/api?k=${TK}`, 'TypeError: Failed to parse URL from '],
            ]) {
                let t = await run({ apiUrl, maxRetries: 1, useShowLog: true })
                assert.equal(t.error, null)
                assert.deepEqual(t.value.results.map((v) => [v.error.startsWith(head), leaks(v.error), v.data.error === v.error]), Array(nMarket).fill([true, false, true]), t.value.results[0].error)
                assert.equal(t.value.hasError, true)
                assert.ok(t.lines.some((v) => v.startsWith(`[${MARKET_KINDS[0].name}][Retry 1/1] ${head}`)), t.lines.join('\n'))
                assert.ok(!t.lines.some(leaks), t.lines.join('\n'))
            }
        })

        it('站方訊息回顯查詢參數值者, error遮罩, 站方之JSON內容與data.raw照原樣', async function() {
            let apiUrl = `http://127.0.0.1:1/api?k=${TK}`
            let json = { code: 500, message: `bad ${TK}` }
            let t = await run({ apiUrl, maxRetries: 0 }, { evaluate: async () => ({ error: `MOPS code 500: bad ${TK}`, json, raw: JSON.stringify(json), retryable: false }) })
            assert.deepEqual([t.value.results[0].error, t.value.results[0].data], ['MOPS code 500: bad ***', json])
            let t2 = await run({ apiUrl, maxRetries: 0 }, { evaluate: async () => ({ error: 'Parse Error', raw: `no ${TK}`, retryable: false }) })
            assert.deepEqual(t2.value.results[0].data, { error: 'Parse Error', raw: `no ${TK}`, retryable: false })
        })

        it('兩網址皆不帶帳密與查詢參數者, 錯誤文字原樣(含形如憑證之內容)', async function() {
            let error = 'MOPS code 500: token=abc123def http://u:p4ssw0rd@host.example/a'
            let t = await run({ pageUrl: 'http://127.0.0.1:1/page#/web/t146sb10', maxRetries: 0 }, { evaluate: async () => ({ error, retryable: false }) })
            assert.deepEqual(t.value.results.map((v) => v.error), Array(nMarket).fill(error))
        })

    })

})
