import assert from 'assert/strict'
import net from 'net'
import util from 'util'
import WDwdataHub from '../src/WDwdataHub.mjs'
import fetchWithRetry from '../src/fetchWithRetry.mjs'
import serveWith from './tools/serveWith.mjs'
import captureLogs from './tools/captureLogs.mjs'


//對應: README〈Errors〉失敗之錯誤物件與訊息不含呼叫端網址內之密碼與查詢參數值, 錯誤之url欄只含來源與路徑
//網址內之秘密值: 名稱(zq)不在任何遮罩規則之名稱清單內, 值僅為英數
let PASS = 'Pw9xQzAAsd'
let TOKEN = 'Vh7Qm2LpX9'
let SECRETS = [PASS, TOKEN]


//回傳結果物件之函數, 其url、resolved、query為呼叫端所給輸入之回顯欄位, 不屬錯誤內容
let ECHO_KEYS = ['url', 'resolved', 'query']


let {
    fetchRSS,
    fetchHackerNews,
    fetchAiNewsAggregator,
    fetchCnyes,
    fetchMoneydj,
    fetchStatementdog,
    fetchTwseStock,
    fetchTpexStock,
    fetchTwseMargin,
    fetchTpexMargin,
    fetchTwseT86,
    fetchTpex3insti,
    fetchTaifex,
    fetchTwDataHoliday,
    fetchAisixiang,
    fetchGuancha,
} = WDwdataHub


//CALLS, 全部經fetchWithRetry或fetchRSS(及curl抓取)之公開函數, u為含秘密之網址
let CALLS = [
    ['fetchWithRetry', (u, o) => fetchWithRetry(u, { ...o, responseType: 'text' })],
    ['fetchRSS(fetch)', (u, o) => fetchRSS(u, { ...o, method: 'fetch' })],
    ['fetchRSS(curl)', (u, o) => fetchRSS(u, { ...o, method: 'curl' })],
    ['fetchRSS(auto)', (u, o) => fetchRSS(u, { ...o, method: 'auto' })],
    ['fetchHackerNews', (u, o) => fetchHackerNews(1, { ...o, apiBase: u })],
    ['fetchAiNewsAggregator', (u, o) => fetchAiNewsAggregator({ ...o, url: u })],
    ['fetchCnyes', (u, o) => fetchCnyes({ ...o, url: u })],
    ['fetchStatementdog', (u, o) => fetchStatementdog({ ...o, url: u })],
    ['fetchTwseStock', (u, o) => fetchTwseStock('20260102', '2330', { ...o, baseUrl: u })],
    ['fetchTpexStock', (u, o) => fetchTpexStock('20260102', ['5347'], { ...o, baseUrl: u })],
    ['fetchTwseMargin', (u, o) => fetchTwseMargin('20260102', ['2330'], { ...o, baseUrl: u })],
    ['fetchTpexMargin', (u, o) => fetchTpexMargin('20260102', ['5347'], { ...o, baseUrl: u })],
    ['fetchTwseT86', (u, o) => fetchTwseT86('20260102', ['2330'], { ...o, baseUrl: u })],
    ['fetchTpex3insti', (u, o) => fetchTpex3insti('20260102', ['5347'], { ...o, baseUrl: u })],
    ['fetchTaifex', (u, o) => fetchTaifex('20260102', { ...o, baseUrl: u, interRequestDelayMs: 0 })],
    ['fetchTwDataHoliday', (u, o) => fetchTwDataHoliday('20260102', { ...o, url: u })],
    ['fetchAisixiang.fetchAuthorsList', (u, o) => fetchAisixiang.fetchAuthorsList({ ...o, baseUrl: u })],
    ['fetchAisixiang.fetchTopicsList', (u, o) => fetchAisixiang.fetchTopicsList({ ...o, baseUrl: u })],
    ['fetchAisixiang.fetchAuthorArticles', (u, o) => fetchAisixiang.fetchAuthorArticles({ ...o, baseUrl: u, slug: 'x' })],
    ['fetchAisixiang.fetchKeywordArticles', (u, o) => fetchAisixiang.fetchKeywordArticles('a', { ...o, baseUrl: u })],
    ['fetchAisixiang.fetchTitleArticles', (u, o) => fetchAisixiang.fetchTitleArticles('a', { ...o, baseUrl: u })],
    ['fetchAisixiang.fetchTopicArticles', (u, o) => fetchAisixiang.fetchTopicArticles({ ...o, baseUrl: u, id: '1' })],
    ['fetchAisixiang.fetchArticle', (u, o) => fetchAisixiang.fetchArticle({ ...o, url: u })],
    ['fetchGuancha.fetchAuthorsList', (u, o) => fetchGuancha.fetchAuthorsList({ ...o, baseUrl: u })],
    ['fetchGuancha.fetchAuthorArticles', (u, o) => fetchGuancha.fetchAuthorArticles({ ...o, baseUrl: u, slug: 'x' })],
    ['fetchGuancha.fetchTopicArticles', (u, o) => fetchGuancha.fetchTopicArticles({ ...o, baseUrl: u, slug: 'x' })],
    ['fetchGuancha.fetchArticle', (u, o) => fetchGuancha.fetchArticle({ ...o, url: u })],
]


//dumpOf, 遞迴取出全部自有屬性(含不可列舉與Symbol鍵)之值, 錯誤之stack、cause、errors一併在內
function dumpOf(v, seen = new Set()) {
    if (v === null || (typeof v !== 'object' && typeof v !== 'function')) {
        return String(v)
    }
    if (seen.has(v)) {
        return ''
    }
    seen.add(v)
    let parts = Reflect.ownKeys(v).map((k) => {
        let x = Reflect.get(v, k)
        return `${String(k)}=${dumpOf(x, seen)}`
    })
    return parts.join('\n')
}


//textOf, 錯誤或結果物件之全部可見文字
let textOf = (v) => `${dumpOf(v)}\n${util.inspect(v, { showHidden: true, depth: 10, breakLength: Infinity, maxStringLength: Infinity })}`


//leaksIn, 回傳text所含之秘密值
let leaksIn = (text) => SECRETS.filter((s) => text.includes(s))


//errorPart, 結果物件去除回顯欄位後之內容
let errorPart = (r) => Object.fromEntries(Object.entries(r).filter(([k]) => !ECHO_KEYS.includes(k)))


describe('api-錯誤物件不含網址內之憑證', function() {

    //mode決定本機服務之回應
    let mode = ''
    let svr = null
    let refusedPort = 0

    //可解析之RSS, 長度足供curl模式之最短長度檢核
    let XML = `<?xml version="1.0"?><rss version="2.0"><channel><title>t</title><item><title>標題</title><link>https://example.com/a</link><description>${'x'.repeat(200)}</description></item></channel></rss>`

    before(async function() {
        svr = await serveWith((req, res) => {
            if (mode === 'notFound') {
                res.writeHead(404)
                res.end('x'.repeat(200))
            }
            else if (mode === 'disconnect') {
                req.socket.destroy()
            }
            else if (mode === 'success') {
                res.writeHead(200, { 'Content-Type': 'application/rss+xml; charset=utf-8' })
                res.end(XML)
            }
            //mode為timeout者不回應
            return undefined
        })
        let s = net.createServer()
        await new Promise((resolve) => s.listen(0, '127.0.0.1', resolve))
        refusedPort = s.address().port
        await new Promise((resolve) => s.close(resolve))
    })

    after(async function() {
        await svr.close()
    })

    //urlOf, 含帳密或含查詢權杖之網址; unparseable者主機之中括號不成對
    let urlOf = (kind, scenario) => {
        let auth = kind === 'cred' ? `Vu5kRt8NwB:${PASS}@` : ''
        let query = kind === 'token' ? `?zq=${TOKEN}` : ''
        if (scenario === 'unparseable') {
            return `http://${auth}[bad/x${query}`
        }
        let port = scenario === 'refused' ? refusedPort : new URL(svr.url('/')).port
        return `http://${auth}127.0.0.1:${port}/x${query}`
    }

    let SCENARIOS = ['success', 'notFound', 'refused', 'disconnect', 'timeout', 'unparseable']

    for (let scenario of SCENARIOS) {
        for (let kind of ['cred', 'token']) {

            it(`${scenario} × ${kind === 'cred' ? '網址含帳密' : '網址含查詢權杖'}: 全部公開函數之錯誤與過程訊息皆不含該值`, async function() {
                mode = scenario
                //逾時以短時限觸發, 其餘給足時限使失敗原因不被逾時取代
                let opt = { maxRetries: 0, timeout: scenario === 'timeout' ? 300 : 8000, pageDelayMs: 0, maxPages: 1, useShowLog: true }
                let u = urlOf(kind, scenario)
                let failPages = []
                let calls = [
                    ...CALLS,
                    ['fetchMoneydj', (x, o) => fetchMoneydj({ ...o, baseUrl: x, totalPages: 1, onPageFail: (i, err) => failPages.push(err) })],
                ]

                let t = await captureLogs(() => Promise.all(calls.map(async ([name, call]) => {
                    try {
                        return { name, value: await call(u, opt), error: null }
                    }
                    catch (error) {
                        return { name, value: null, error }
                    }
                })))
                assert.equal(t.error, null)
                assert.deepEqual(t.unhandled, [])

                let leaks = []
                for (let { name, value, error } of t.value) {
                    let isResult = value !== null && typeof value === 'object' && typeof value.status === 'string'
                    let target = error === null ? (isResult ? errorPart(value) : value) : error
                    let found = leaksIn(textOf(target))
                    if (found.length > 0) {
                        leaks.push(`${name}: ${found.join(',')}`)
                    }
                    //失敗情境下每一案皆須確實失敗, 否則本案沒有測到錯誤路徑
                    if (scenario !== 'success') {
                        assert.ok(error !== null || value.status === 'error', `${name} 應失敗`)
                    }
                }
                for (let err of failPages) {
                    let found = leaksIn(textOf(err))
                    if (found.length > 0) {
                        leaks.push(`fetchMoneydj onPageFail: ${found.join(',')}`)
                    }
                }
                let logFound = leaksIn(t.lines.join('\n'))
                if (logFound.length > 0) {
                    leaks.push(`過程訊息: ${logFound.join(',')}`)
                }
                assert.deepEqual(leaks, [])

                //fetch與fetchRSS於success情境且網址可解析、無帳密時確實成功(本案非空跑)
                if (scenario === 'success' && kind === 'token') {
                    let ok = t.value.filter((r) => ['fetchWithRetry', 'fetchRSS(fetch)', 'fetchRSS(curl)', 'fetchRSS(auto)'].includes(r.name))
                    assert.deepEqual(ok.map((r) => r.error), [null, null, null, null])
                }
            })

        }
    }

    it('fetchWithRetry與fetchRSS之HTTP錯誤: url欄只含來源與路徑, statusCode與訊息同原值', async function() {
        mode = 'notFound'
        let u = urlOf('token', 'notFound') + '#frag'
        let origin = new URL(svr.url('/')).origin
        for (let call of [
            () => fetchWithRetry(u, { maxRetries: 0, useShowLog: false }),
            () => fetchRSS(u, { method: 'fetch', maxRetries: 0, useShowLog: false }),
            () => fetchRSS(u, { method: 'curl', maxRetries: 0, useShowLog: false }),
            () => fetchRSS(u, { method: 'auto', maxRetries: 0, useShowLog: false }),
        ]) {
            let t = await captureLogs(call)
            assert.equal(t.error.url, `${origin}/x`)
            assert.equal(t.error.statusCode, 404)
        }
    })

    it('網址含帳密者fetch拒收之錯誤仍為TypeError, 訊息保留失敗原因而網址以***代之', async function() {
        mode = 'success'
        let t = await captureLogs(() => fetchWithRetry(urlOf('cred', 'success'), { maxRetries: 0, useShowLog: false }))
        assert.ok(t.error instanceof TypeError)
        assert.match(t.error.message, /includes credentials/)
        assert.deepEqual(leaksIn(textOf(t.error)), [])
    })

    it('fetchMoneydj之baseUrl無法解析時於任何請求之前拋錯, 錯誤物件不含該值', async function() {
        let n0 = svr.paths.length
        let t = await captureLogs(() => fetchMoneydj({ baseUrl: urlOf('cred', 'unparseable') + `?zq=${TOKEN}`, useShowLog: false }))
        assert.ok(t.error instanceof TypeError)
        assert.equal(t.error.code, 'ERR_INVALID_URL')
        assert.deepEqual(leaksIn(textOf(t.error)), [])
        assert.equal(svr.paths.length, n0)
    })

})
