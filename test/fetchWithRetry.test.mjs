import assert from 'assert'
import http from 'http'
import fetchWithRetry from '../src/fetchWithRetry.mjs'
import serverForTest from './tools/serverForTest.mjs'
import serveWith from './tools/serveWith.mjs'
import captureLogs from './tools/captureLogs.mjs'
import offlineFetch from './tools/offlineFetch.mjs'


describe('fetchWithRetry', function() {

    let svr = null

    //optFast, 令重試等待縮至10毫秒, 避免測試耗時
    let optFast = { baseDelayMs: 10, maxDelayMs: 10, useShowLog: false }

    before(async function() {
        svr = await serverForTest()
    })

    after(async function() {
        if (svr) {
            await svr.close()
        }
    })

    it('非有效字串網址拋錯', async function() {
        let r = []
        for (let url of [null, undefined, '', 123, {}]) {
            await fetchWithRetry(url)
                .then(() => {
                    r.push('resolved')
                })
                .catch((err) => {
                    r.push(err.message === 'invalid url: must be a non-empty string')
                })
        }
        let rr = [true, true, true, true, true]
        assert.strict.deepEqual(r, rr)
    })

    it('responseType預設為json並回傳物件', async function() {
        let r = await fetchWithRetry(svr.url('/json/ok'), optFast)
        let rr = { ok: true, value: 1 }
        assert.strict.deepEqual(r, rr)
    })

    it('responseType為text時回傳原始字串', async function() {
        let t = await fetchWithRetry(svr.url('/rss/feed.xml'), { ...optFast, responseType: 'text' })
        let r = [typeof t, t.includes('<title>測試訂閱源</title>')]
        let rr = ['string', true]
        assert.strict.deepEqual(r, rr)
    })

    it('responseType為text且指定encoding時以該編碼解碼', async function() {
        let r = await fetchWithRetry(svr.url('/text/big5'), { ...optFast, responseType: 'text', encoding: 'big5' })
        let rr = '中文測試,Big5編碼'
        assert.strict.deepEqual(r, rr)
    })

    it('responseType為text但未指定encoding時以utf-8解碼, Big5內容會解出亂碼', async function() {
        let t = await fetchWithRetry(svr.url('/text/big5'), { ...optFast, responseType: 'text' })
        let r = t === '中文測試,Big5編碼'
        let rr = false
        assert.strict.deepEqual(r, rr)
    })

    it('responseType為arrayBuffer時回傳ArrayBuffer', async function() {
        let t = await fetchWithRetry(svr.url('/text/big5'), { ...optFast, responseType: 'arrayBuffer' })
        let r = [t instanceof ArrayBuffer, new TextDecoder('big5').decode(t)]
        let rr = [true, '中文測試,Big5編碼']
        assert.strict.deepEqual(r, rr)
    })

    it('回傳非JSON時拋出可讀錯誤而非裸SyntaxError', async function() {
        let r = null
        await fetchWithRetry(svr.url('/json/bad'), optFast)
            .then(() => {
                r = 'resolved'
            })
            .catch((err) => {
                r = [err.message.startsWith('回傳非JSON格式'), err instanceof SyntaxError]
            })
        let rr = [true, false]
        assert.strict.deepEqual(r, rr)
    })

    it('HTTP 404不重試, 僅執行1次且錯誤帶statusCode', async function() {
        let c0 = svr.getCount('/status/404')
        let e = null
        await fetchWithRetry(svr.url('/status/404'), { ...optFast, maxRetries: 5 })
            .catch((err) => {
                e = err
            })
        let r = [e.statusCode, svr.getCount('/status/404') - c0]
        let rr = [404, 1]
        assert.strict.deepEqual(r, rr)
    })

    it('HTTP 403預設不重試', async function() {
        let c0 = svr.getCount('/status/403')
        await fetchWithRetry(svr.url('/status/403'), { ...optFast, maxRetries: 3 })
            .catch(() => {})
        let r = svr.getCount('/status/403') - c0
        let rr = 1
        assert.strict.deepEqual(r, rr)
    })

    it('HTTP 403於retryStatus指定時會重試, 含初始共執行maxRetries+1次', async function() {
        let c0 = svr.getCount('/status/403')
        await fetchWithRetry(svr.url('/status/403'), { ...optFast, maxRetries: 3, retryStatus: [403] })
            .catch(() => {})
        let r = svr.getCount('/status/403') - c0
        let rr = 4
        assert.strict.deepEqual(r, rr)
    })

    it('HTTP 500重試至次數用盡, 含初始共執行maxRetries+1次', async function() {
        let c0 = svr.getCount('/status/500')
        let e = null
        await fetchWithRetry(svr.url('/status/500'), { ...optFast, maxRetries: 2 })
            .catch((err) => {
                e = err
            })
        let r = [e.statusCode, svr.getCount('/status/500') - c0]
        let rr = [500, 3]
        assert.strict.deepEqual(r, rr)
    })

    it('連續得非2xx回應時釋放未讀完之連線, 開啟中之連線數不隨次數增加', async function() {
        //以每次皆帶128KB本文之503回應, 於伺服器端計數開啟中之連線
        let open = 0
        let max = 0
        let sv = http.createServer((req, res) => {
            res.writeHead(503, { 'Content-Type': 'text/plain' })
            res.end('x'.repeat(128 * 1024))
        })
        sv.on('connection', (socket) => {
            open++
            max = Math.max(max, open)
            socket.on('close', () => {
                open--
            })
        })
        await new Promise((resolve) => sv.listen(0, '127.0.0.1', resolve))
        let codes = new Set()
        try {
            for (let i = 0; i < 60; i++) {
                await fetchWithRetry(`http://127.0.0.1:${sv.address().port}/x`, { maxRetries: 0, useShowLog: false })
                    .catch((err) => codes.add(err.statusCode))
            }
        }
        finally {
            sv.closeAllConnections()
            await new Promise((resolve) => sv.close(resolve))
        }
        assert.strict.deepEqual([...codes], [503])
        assert.ok(max <= 5, `開啟中之連線最多${max}條`)
    })

    it('非2xx回應之本文取消一次; 取消失敗、遲未完成或沒有本文者, 錯誤仍為該HTTP錯誤', async function() {
        let r = []
        for (let cancel of [async () => {}, () => Promise.reject(new Error('cancel-x')), () => new Promise(() => {}), null]) {
            let n = 0
            let body = cancel && {
                cancel: () => {
                    n++
                    return cancel()
                },
            }
            let of = offlineFetch(() => ({ ok: false, status: 404, statusText: 'Not Found', headers: new Headers(), body }))
            try {
                let t = await captureLogs(() => fetchWithRetry('http://127.0.0.1:1/x', { ...optFast, maxRetries: 0 }))
                r.push([t.error.message, t.error.statusCode, n, t.unhandled.length])
            }
            finally {
                of.restore()
            }
        }
        assert.strict.deepEqual(r, [['HTTP 404 Not Found', 404, 1, 0], ['HTTP 404 Not Found', 404, 1, 0], ['HTTP 404 Not Found', 404, 1, 0], ['HTTP 404 Not Found', 404, 0, 0]])
    })

    it('responseType為text且給decode時以其解碼, 傳入本文位元組與Content-Type, 不採encoding; 其他responseType不呼叫', async function() {
        let args = []
        let decode = (ab, contentType) => {
            args.push([ab instanceof ArrayBuffer, ab.byteLength, contentType])
            return 'decoded'
        }
        let respond = (headers) => () => new Response(new Uint8Array([49, 50]), { status: 200, headers })
        let r = []
        for (let [headers, o] of [[{ 'Content-Type': 'text/xml; charset=x' }, { responseType: 'text', encoding: 'big5' }], [{}, { responseType: 'text' }], [{}, { responseType: 'json' }]]) {
            let of = offlineFetch(respond(headers))
            try {
                r.push(await fetchWithRetry('http://127.0.0.1:1/x', { ...optFast, maxRetries: 0, decode, ...o }))
            }
            finally {
                of.restore()
            }
        }
        assert.strict.deepEqual(r, ['decoded', 'decoded', 12])
        assert.strict.deepEqual(args, [[true, 2, 'text/xml; charset=x'], [true, 2, '']])
    })

    it('HTTP 429會重試', async function() {
        let c0 = svr.getCount('/status/429')
        await fetchWithRetry(svr.url('/status/429'), { ...optFast, maxRetries: 2 })
            .catch(() => {})
        let r = svr.getCount('/status/429') - c0
        let rr = 3
        assert.strict.deepEqual(r, rr)
    })

    it('暫時性失敗於重試後成功', async function() {
        await fetchWithRetry(svr.url('/flaky/reset'), optFast)
        let t = await fetchWithRetry(svr.url('/flaky/503?n=2'), { ...optFast, maxRetries: 5 })
        let r = [t.ok, t.failed]
        let rr = [true, 2]
        assert.strict.deepEqual(r, rr)
    })

    it('連線不到之埠號視為網路層錯誤並重試', async function() {
        //取一個已關閉之本機埠(fetch對少數固定埠如1直接拒絕而不連線), 並驗執行次數為maxRetries+1
        let s = await serverForTest()
        let url = s.url('/abc')
        await s.close()
        let of = offlineFetch()
        let e = null
        try {
            await fetchWithRetry(url, { ...optFast, maxRetries: 1, timeout: 2000 })
                .catch((err) => {
                    e = err
                })
        }
        finally {
            of.restore()
        }
        let r = [of.urls, e.cause.code]
        let rr = [[url, url], 'ECONNREFUSED']
        assert.strict.deepEqual(r, rr)
    })

    it('逾時視為可重試錯誤, maxRetries為0時僅執行1次', async function() {
        let c0 = svr.getCount('/slow')
        let e = null
        await fetchWithRetry(svr.url('/slow?ms=300'), { ...optFast, maxRetries: 0, timeout: 50 })
            .catch((err) => {
                e = err
            })
        let r = [e !== null, svr.getCount('/slow') - c0]
        let rr = [true, 1]
        assert.strict.deepEqual(r, rr)
    })

    it('method、headers與body原樣送出, 未給者為GET且無本文', async function() {
        let sv = await serveWith(async (req) => {
            let bs = []
            for await (let b of req) {
                bs.push(b)
            }
            return { method: req.method, type: req.headers['content-type'] || '', body: Buffer.concat(bs).toString('utf8') }
        })
        try {
            let r = [
                await fetchWithRetry(sv.url('/'), { ...optFast, method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"a":"甲"}' }),
                await fetchWithRetry(sv.url('/'), optFast),
            ]
            assert.strict.deepEqual(r, [
                { method: 'POST', type: 'application/json', body: '{"a":"甲"}' },
                { method: 'GET', type: '', body: '' },
            ])
        }
        finally {
            await sv.close()
        }
    })

    it('未指定User-Agent時自動補預設值, 指定時以指定者為準', async function() {
        let t1 = await fetchWithRetry(svr.url('/echo'), optFast)
        let t2 = await fetchWithRetry(svr.url('/echo'), { ...optFast, headers: { 'User-Agent': 'my-ua' } })
        let r = [t1.headers['user-agent'].includes('Mozilla/5.0'), t2.headers['user-agent']]
        let rr = [true, 'my-ua']
        assert.strict.deepEqual(r, rr)
    })

})
