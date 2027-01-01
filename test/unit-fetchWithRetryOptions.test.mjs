import assert from 'assert/strict'
import fetchWithRetry, { DEFAULT_UA } from '../src/fetchWithRetry.mjs'
import serveWith from './tools/serveWith.mjs'
import captureLogs from './tools/captureLogs.mjs'


//對應: fetchWithRetry之JSDoc: headers與retryStatus於呼叫當下取副本, 標頭名稱不分大小寫, retryStatus各元素須為十進位整數或其字串
describe('unit-fetchWithRetry之headers與retryStatus', function() {

    let svr = null
    let reqs = []
    let code = 200
    let base = { maxRetries: 0, baseDelayMs: 30, maxDelayMs: 30, useShowLog: false }

    before(async function() {
        svr = await serveWith((req, res) => {
            reqs.push(req)
            if (code !== 200) {
                res.writeHead(code)
                res.end('x')
                return undefined
            }
            return { ok: true }
        })
    })

    after(async function() {
        await svr.close()
    })

    beforeEach(function() {
        reqs = []
        code = 200
    })

    let uas = () => reqs.map((v) => v.headers['user-agent'])

    it('使用端所給之User-Agent不分大小寫皆優先, 不與預設值合併, 名稱照使用端所寫送出', async function() {
        for (let k of ['User-Agent', 'user-agent', 'USER-AGENT', 'uSER-aGENT']) {
            reqs = []
            let sent = null
            let of = globalThis.fetch
            globalThis.fetch = (u, o) => {
                sent = o.headers
                return of(u, o)
            }
            try {
                await fetchWithRetry(svr.url('/'), { ...base, headers: { [k]: 'mine', 'X-A': '1' } })
            }
            finally {
                globalThis.fetch = of
            }
            assert.deepEqual(uas(), ['mine'])
            assert.equal(reqs[0].headers['x-a'], '1')
            assert.deepEqual(sent, { [k]: 'mine', 'X-A': '1' })
        }
    })

    it('未給User-Agent者補預設值, 其餘標頭照送, 不改寫使用端之物件', async function() {
        let headers = { 'X-User-Agent': 'z' }
        await fetchWithRetry(svr.url('/'), { ...base, headers })
        assert.deepEqual([uas(), reqs[0].headers['x-user-agent']], [[DEFAULT_UA], 'z'])
        assert.deepEqual(headers, { 'X-User-Agent': 'z' })
        reqs = []
        await fetchWithRetry(svr.url('/'), base)
        assert.deepEqual(uas(), [DEFAULT_UA])
    })

    it('所給之User-Agent非有效字串者視為未給, 補預設值且不與之合併', async function() {
        for (let k of ['User-Agent', 'user-agent']) {
            for (let v of ['', null, undefined, 123]) {
                reqs = []
                await fetchWithRetry(svr.url('/'), { ...base, headers: { [k]: v } })
                assert.deepEqual(uas(), [DEFAULT_UA], `${k} ${v}`)
            }
        }
    })

    it('重試期間改寫所給之headers與retryStatus, 不影響進行中之呼叫', async function() {
        code = 404
        let headers = { 'User-Agent': 'orig', 'X-A': '1' }
        let retryStatus = [404]
        let pm = fetchWithRetry(svr.url('/'), { ...base, maxRetries: 2, headers, retryStatus }).catch((err) => err)
        headers['User-Agent'] = 'mutated'
        delete headers['X-A']
        retryStatus.length = 0
        let err = await pm
        assert.equal(err.statusCode, 404)
        assert.deepEqual(reqs.map((v) => [v.headers['user-agent'], v.headers['x-a']]), Array(3).fill(['orig', '1']))
    })

    it('retryStatus收十進位整數與其字串; 任一元素不合格、空陣列或非陣列者整個視為未給', async function() {
        code = 404
        let oks = [[404], ['404'], [403, '404'], ['0404']]
        let bads = [[], '404', 404, { 0: 404 }, null, ['0x194'], ['4.04e2'], [' 404'], [404.5], [404, null], [404, 'abc'], [404, ''], [404, NaN], [404, ['404']]]
        for (let v of oks) {
            reqs = []
            await fetchWithRetry(svr.url('/'), { ...base, baseDelayMs: 1, maxDelayMs: 1, maxRetries: 1, retryStatus: v }).catch(() => {})
            assert.equal(reqs.length, 2, JSON.stringify(v))
        }
        for (let v of bads) {
            reqs = []
            await fetchWithRetry(svr.url('/'), { ...base, baseDelayMs: 1, maxDelayMs: 1, maxRetries: 1, retryStatus: v }).catch(() => {})
            assert.equal(reqs.length, 1, JSON.stringify(v))
        }
    })

    it('responseType只收json、text、arrayBuffer, 其餘(含大小寫不同與包裝物件)取預設json', async function() {
        let r = []
        for (let v of ['json', 'text', 'arrayBuffer', 'JSON', 'Text', '', null, Object('text'), ['text']]) {
            let t = await fetchWithRetry(svr.url('/'), { ...base, responseType: v })
            r.push(t instanceof ArrayBuffer ? 'arrayBuffer' : typeof t === 'string' ? 'text' : 'json')
        }
        assert.deepEqual(r, ['json', 'text', 'arrayBuffer', 'json', 'json', 'json', 'json', 'json', 'json'])
    })

    //decode為內部呼叫端給之回應解碼函數(fetchRSS用); 非函數者視為未給, 函數之失敗即本次抓取之失敗
    it('decode之非同步失敗與同步拋錯使呼叫以該錯誤reject, 非函數者(含已撤銷之代理物件)視為未給, 皆無未處理之拒絕', async function() {
        let revoked = (target) => {
            let r = Proxy.revocable(target, {})
            r.revoke()
            return r.proxy
        }
        let opt = { ...base, responseType: 'text' }
        let e = new Error('decode-x')
        for (let decode of [async () => {
            throw e
        }, () => {
            throw e
        }]) {
            let t = await captureLogs(() => fetchWithRetry(svr.url('/'), { ...opt, decode }))
            assert.deepEqual([t.error === e, t.unhandled], [true, []])
        }
        let t = await captureLogs(() => fetchWithRetry(svr.url('/'), { ...opt, decode: revoked(() => {}) }))
        assert.ok(t.error instanceof TypeError)
        assert.deepEqual(t.unhandled, [])
        let raw = await fetchWithRetry(svr.url('/'), opt)
        for (let decode of [null, 'x', {}, revoked({})]) {
            let t2 = await captureLogs(() => fetchWithRetry(svr.url('/'), { ...opt, decode }))
            assert.deepEqual([t2.error, t2.value, t2.unhandled], [null, raw, []])
        }
    })

    //交出前之遮罩只換掉本次網址帶入之憑證: 不含憑證之錯誤原樣交回, 其自帶之url欄不得被改寫
    it('decode拋出自帶url欄而不含本次網址憑證之錯誤, reject同一物件且url欄不變', async function() {
        let own = 'http://own.example/z?keep=1'
        for (let v of [Object.assign(new Error('boom'), { url: own }), { url: own }]) {
            let decode = () => {
                throw v
            }
            let t = await captureLogs(() => fetchWithRetry(`${svr.url('/')}?zq=Vh7Qm2LpX9`, { ...base, responseType: 'text', decode }))
            assert.deepEqual([t.error === v, v.url], [true, own])
        }
    })

    it('重試訊息內之網址遮罩', async function() {
        let of = globalThis.fetch
        globalThis.fetch = async () => {
            let err = new Error('boom http://u:p@host.example/a?k=1')
            err.statusCode = 500
            throw err
        }
        try {
            let t = await captureLogs(() => fetchWithRetry('http://127.0.0.1:1/', { ...base, maxRetries: 1, baseDelayMs: 1, maxDelayMs: 1, useShowLog: true, label: 'x' }))
            //錯誤訊息內任何網址之帳密段一律遮蔽; 查詢參數值只遮本次請求網址所帶者
            assert.equal(t.error.message, 'boom http://***@host.example/a?k=1')
            assert.deepEqual(t.lines, ['[x][Retry 1/1] boom http://*** — 等待 0.001s 後重試...'])
        }
        finally {
            globalThis.fetch = of
        }
    })

})
