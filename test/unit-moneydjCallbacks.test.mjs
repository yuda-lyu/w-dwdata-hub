import assert from 'assert/strict'
import fetchMoneydj from '../src/fetchMoneydj.mjs'
import serveWith from './tools/serveWith.mjs'
import captureLogs from './tools/captureLogs.mjs'


//對應: README〈Options for fetchMoneydj〉onPageDone、onPageFail
describe('unit-fetchMoneydj之回呼', function() {

    let svr = null
    let opt = null

    //第2頁一律404(重試規則不納入, 即失敗), 其餘各頁一筆
    before(async function() {
        svr = await serveWith((req, res, path) => {
            let i = path.split('index1=')[1]
            if (i === '2') {
                res.writeHead(404)
                res.end('x')
                return undefined
            }
            return `<table><tr><td>09:0${i}</td><td><a href="/n${i}" title="t${i}">x</a></td></tr></table>`
        })
        opt = { baseUrl: svr.url('/list?index1='), totalPages: 3, pageDelayMs: 0, maxRetries: 0, useShowLog: false }
    })

    after(async function() {
        await svr.close()
    })

    let titles = (rs) => rs.map((v) => v.title)

    it('onPageFail於單頁失敗時以頁碼與錯誤呼叫一次, 該頁仍跳過且不呼叫onPageDone', async function() {
        let fails = []
        let dones = []
        let rs = await fetchMoneydj({
            ...opt,
            onPageFail: (...a) => {
                fails.push(a)
            },
            onPageDone: (...a) => {
                dones.push(a)
            },
        })
        assert.deepEqual(titles(rs), ['t1', 't3'])
        assert.deepEqual(fails.map(([i, err]) => [i, err instanceof Error, err.statusCode]), [[2, true, 404]])
        assert.equal(fails[0].length, 2)
        assert.deepEqual(dones, [[1, 1, 3], [3, 1, 3]])
    })

    it('未給回呼或給非函數者視為未給, 失敗之頁照舊跳過', async function() {
        for (let v of [undefined, null, 'x', {}, 1]) {
            assert.deepEqual(titles(await fetchMoneydj({ ...opt, onPageFail: v, onPageDone: v })), ['t1', 't3'])
        }
    })

    for (let key of ['onPageDone', 'onPageFail']) {

        //該回呼第一次被呼叫時已請求之頁數
        let nPage = key === 'onPageDone' ? 1 : 2

        it(`${key}同步拋錯、回傳被拒之Promise與thenable皆使整個呼叫以該錯誤reject, 不再續抓, 且無未處理之拒絕`, async function() {
            let e = new Error('cb')
            let cbs = [
                () => {
                    throw e
                },
                async () => {
                    throw e
                },
                () => Promise.reject(e),
                () => ({ then: (resolve, reject) => reject(e) }),
            ]
            for (let cb of cbs) {
                let n0 = svr.paths.length
                let t = await captureLogs(() => fetchMoneydj({ ...opt, [key]: cb }))
                assert.equal(t.error, e)
                assert.deepEqual(t.unhandled, [])
                assert.equal(svr.paths.length - n0, nPage)
            }
        })

        it(`${key}回傳Promise者等待其完成才續抓下一頁`, async function() {
            let n0 = svr.paths.length
            let seen = []
            await fetchMoneydj({
                ...opt,
                [key]: async () => {
                    await new Promise((resolve) => setTimeout(resolve, 60))
                    seen.push(svr.paths.length - n0)
                },
            })
            assert.deepEqual(seen, key === 'onPageDone' ? [1, 3] : [2])
        })

    }

    //revoked, 已撤銷之代理物件; 目標為函數者typeof仍為function, 呼叫即拋TypeError
    let revoked = (target) => {
        let r = Proxy.revocable(target, {})
        r.revoke()
        return r.proxy
    }

    for (let key of ['onPageDone', 'onPageFail']) {

        it(`${key}為已撤銷之代理函數者呼叫時拋TypeError使整個呼叫reject, 無未處理之拒絕; 為已撤銷之代理物件者視為未給`, async function() {
            let t = await captureLogs(() => fetchMoneydj({ ...opt, [key]: revoked(() => {}) }))
            assert.ok(t.error instanceof TypeError)
            assert.deepEqual(t.unhandled, [])
            let t2 = await captureLogs(() => fetchMoneydj({ ...opt, [key]: revoked({}) }))
            assert.equal(t2.error, null)
            assert.deepEqual([titles(t2.value), t2.unhandled], [['t1', 't3'], []])
        })

    }

    it('onPageFail為已撤銷之代理函數而各頁皆成功者不呼叫, 結果照常回傳', async function() {
        let t = await captureLogs(() => fetchMoneydj({ ...opt, totalPages: 1, onPageFail: revoked(() => {}) }))
        assert.deepEqual([t.error, titles(t.value), t.unhandled], [null, ['t1'], []])
    })

    it('useShowLog為true時失敗之頁印出一列, 訊息內之網址遮罩', async function() {
        let t = await captureLogs(() => fetchMoneydj({ ...opt, useShowLog: true }))
        assert.deepEqual(t.lines, ['[Page 2] 抓取失敗，已跳過：HTTP 404 Not Found'])
        let of = globalThis.fetch
        globalThis.fetch = async () => {
            throw new Error('boom http://u:p@host.example/x?k=1 end')
        }
        try {
            let t2 = await captureLogs(() => fetchMoneydj({ ...opt, totalPages: 1, useShowLog: true }))
            assert.deepEqual(t2.lines, ['[Page 1] 抓取失敗，已跳過：boom http://*** end'])
        }
        finally {
            globalThis.fetch = of
        }
    })

})
