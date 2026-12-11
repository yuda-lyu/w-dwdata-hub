import assert from 'assert'
import fetchWithRetry from '../src/fetchWithRetry.mjs'
import serverForTest from './tools/serverForTest.mjs'
import offlineFetch from './tools/offlineFetch.mjs'
import spyTimers from './tools/spyTimers.mjs'


//對應: 盤查DH-1(重試迴圈改用wsemi pmRetry), 行為不變: 重試次數、線性退避min(base×n, max)、
//重試訊息、不可重試者不重試、最後之錯誤原樣reject
describe('unit-fetchWithRetry重試政策', function() {

    let svr = null

    before(async function() {
        svr = await serverForTest()
    })

    after(async function() {
        if (svr) {
            await svr.close()
        }
    })

    //run, 執行並收集各次等待毫秒、console.warn列、請求次數與結果
    async function run(path, opt, count = path.split('?')[0]) {
        let lines = []
        let warn = console.warn
        console.warn = (...a) => {
            lines.push(a.join(' '))
        }
        let sp = spyTimers()
        let c0 = svr.getCount(count)
        let value = null
        let error = null
        try {
            value = await fetchWithRetry(svr.url(path), opt)
        }
        catch (err) {
            error = err
        }
        finally {
            sp.restore()
            console.warn = warn
        }
        return {
            waits: sp.ms.filter((v) => v < 1000),
            lines,
            n: svr.getCount(count) - c0,
            value,
            error,
        }
    }

    it('線性退避min(baseDelayMs×n, maxDelayMs), 含初始共maxRetries+1次, 以最後之錯誤reject', async function() {
        let t = await run('/status/502', { maxRetries: 4, baseDelayMs: 10, maxDelayMs: 25, useShowLog: false })
        let r = [t.waits, t.n, t.error.statusCode, t.error.url === svr.url('/status/502'), t.error.message, t.lines]
        let rr = [[10, 20, 25, 25], 5, 502, true, 'HTTP 502 Bad Gateway', []]
        assert.strict.deepEqual(r, rr)
    })

    it('顯示重試訊息時每次重試印一列, 帶標籤、次序與等待秒數', async function() {
        let t = await run('/status/500', { maxRetries: 2, baseDelayMs: 10, maxDelayMs: 10, label: 'abc' })
        let rr = [
            '[abc][Retry 1/2] HTTP 500 Internal Server Error — 等待 0.01s 後重試...',
            '[abc][Retry 2/2] HTTP 500 Internal Server Error — 等待 0.01s 後重試...',
        ]
        assert.strict.deepEqual(t.lines, rr)

        let t2 = await run('/status/429', { maxRetries: 1, baseDelayMs: 10, maxDelayMs: 10 })
        let rr2 = ['[fetchWithRetry][Retry 1/1] HTTP 429 Too Many Requests — 等待 0.01s 後重試...']
        assert.strict.deepEqual(t2.lines, rr2)
    })

    it('不可重試之狀態碼與非JSON回應只執行1次, 不等待、不印訊息', async function() {
        let r = []
        for (let path of ['/status/404', '/json/bad']) {
            let t = await run(path, { maxRetries: 3, baseDelayMs: 10, maxDelayMs: 10 })
            r.push([t.n, t.waits, t.lines, t.error !== null])
        }
        let rr = [[1, [], [], true], [1, [], [], true]]
        assert.strict.deepEqual(r, rr)
    })

    it('maxRetries為0時只執行1次', async function() {
        let t = await run('/status/500', { maxRetries: 0, baseDelayMs: 10, maxDelayMs: 10 })
        let r = [t.n, t.waits, t.lines, t.error.statusCode]
        let rr = [1, [], [], 500]
        assert.strict.deepEqual(r, rr)
    })

    it('重試後成功即resolve解析後之值', async function() {
        await fetchWithRetry(svr.url('/flaky/reset'))
        let t = await run('/flaky/503?n=2', { maxRetries: 5, baseDelayMs: 10, maxDelayMs: 100, useShowLog: false }, '/flaky/503')
        let r = [t.n, t.waits, t.value, t.error]
        let rr = [3, [10, 20], { ok: true, failed: 2 }, null]
        assert.strict.deepEqual(r, rr)
    })

    it('網路層錯誤(連線被拒)亦重試, 共maxRetries+1次', async function() {
        //取一個已關閉之本機埠(fetch對少數固定埠如1直接拒絕而不連線, 不算連線被拒)
        let s = await serverForTest()
        let url = s.url('/x')
        await s.close()
        let of = offlineFetch()
        let e = null
        try {
            await fetchWithRetry(url, { maxRetries: 2, baseDelayMs: 10, maxDelayMs: 10, useShowLog: false })
                .catch((err) => {
                    e = err
                })
        }
        finally {
            of.restore()
        }
        let r = [of.urls.length, e.cause.code]
        let rr = [3, 'ECONNREFUSED']
        assert.strict.deepEqual(r, rr)
    })

})
