import assert from 'assert'
import { spawn } from 'child_process'
import wpw from 'w-playwright'
import getOptReader from 'wsemi/src/getOptReader.mjs'
import getOptFetch from '../src/getOptFetch.mjs'
import fetchWithRetry from '../src/fetchWithRetry.mjs'
import htmlToMarkdown from '../src/htmlToMarkdown.mjs'
import fetchAiNewsAggregator from '../src/fetchAiNewsAggregator.mjs'
import { fetchAuthorsList, fetchTopicArticles } from '../src/fetchAisixiang.mjs'
import fetchCnyes from '../src/fetchCnyes.mjs'
import { fetchAuthorArticles as guanchaAuthor, fetchArticle as guanchaArticle } from '../src/fetchGuancha.mjs'
import fetchHackerNews from '../src/fetchHackerNews.mjs'
import fetchMoneydj from '../src/fetchMoneydj.mjs'
import fetchMops from '../src/fetchMops.mjs'
import fetchRSS from '../src/fetchRSS.mjs'
import fetchStatementdog from '../src/fetchStatementdog.mjs'
import fetchTaifex from '../src/fetchTaifex.mjs'
import fetchTpex3insti from '../src/fetchTpex3insti.mjs'
import fetchTpexMargin from '../src/fetchTpexMargin.mjs'
import fetchTpexStock from '../src/fetchTpexStock.mjs'
import fetchTwDataHoliday from '../src/fetchTwDataHoliday.mjs'
import fetchTwseMargin from '../src/fetchTwseMargin.mjs'
import fetchTwseStock from '../src/fetchTwseStock.mjs'
import fetchTwseT86 from '../src/fetchTwseT86.mjs'
import serverForTest from './tools/serverForTest.mjs'
import offlineFetch from './tools/offlineFetch.mjs'
import spyTimers from './tools/spyTimers.mjs'


//對應: dspec K3(給了而無效之opt視為未給, 超出範圍亦同)、V4(opt須為一般物件且只讀自有屬性); 盤查F-DH-1~3、DH-3、DH-4、DH-9


//quiet, 執行期間關閉主控台與stderr之過程訊息
async function quiet(fn) {
    let log = console.log
    let warn = console.warn
    let error = console.error
    let write = process.stderr.write
    console.log = () => {}
    console.warn = () => {}
    console.error = () => {}
    process.stderr.write = () => true
    try {
        return await fn()
    }
    finally {
        console.log = log
        console.warn = warn
        console.error = error
        process.stderr.write = write
    }
}


//defOpt, getOptFetch於無任何設定時之全域預設
let defOpt = { timeout: 30000, maxRetries: 10, baseDelayMs: 5000, maxDelayMs: 30000, useShowLog: true }


//ClassOpt, 類別實例非一般物件, 其鍵一律視為未給(V4)
class ClassOpt {
    constructor(o) {
        Object.assign(this, o)
    }
}


describe('unit-optReading', function() {

    let svr = null
    let optFast = null

    before(async function() {
        svr = await serverForTest()
        optFast = { baseDelayMs: 1, maxDelayMs: 1, useShowLog: false }
    })

    after(async function() {
        if (svr) {
            await svr.close()
        }
    })

    describe('getOptFetch', function() {

        it('timeout、baseDelayMs、maxDelayMs超出計時器範圍或非十進位者視為未給', function() {
            let bad = [3000000000, 2147483648, Infinity, '0x10', '0b11']
            let r = bad.map((v) => getOptFetch({ timeout: v, baseDelayMs: v, maxDelayMs: v }))
            let rr = bad.map(() => defOpt)
            assert.strict.deepEqual(r, rr)
        })

        it('opt無效時取各函數預設, 各函數預設亦無效時取全域預設', function() {
            let r = [
                getOptFetch({ timeout: '0x10' }, { timeout: 15000, maxRetries: 5 }),
                getOptFetch({}, { timeout: 3000000000, maxRetries: Infinity }),
            ]
            let rr = [
                { ...defOpt, timeout: 15000, maxRetries: 5 },
                defOpt,
            ]
            assert.strict.deepEqual(r, rr)
        })

        it('maxRetries之Infinity、十六進位與超出計數範圍者視為未給', function() {
            let r = [Infinity, '0x10', 4294967296].map((v) => getOptFetch({ maxRetries: v }, { maxRetries: 5 }).maxRetries)
            let rr = [5, 5, 5]
            assert.strict.deepEqual(r, rr)
        })

        it('邊界值、數字字串與0次重試照常採用', function() {
            let r = [
                getOptFetch({ timeout: 2147483647, baseDelayMs: '1500', maxDelayMs: 1, maxRetries: 0, useShowLog: false }),
                getOptFetch({ maxRetries: '3' }).maxRetries,
                getOptFetch({ useShowLog: 'false' }).useShowLog,
            ]
            let rr = [
                { timeout: 2147483647, maxRetries: 0, baseDelayMs: 1500, maxDelayMs: 1, useShowLog: false },
                3,
                true,
            ]
            assert.strict.deepEqual(r, rr)
        })

        it('opt非一般物件時各鍵視為未給', function() {
            let r = getOptFetch(new ClassOpt({ maxRetries: 0, timeout: 5 }))
            let rr = defOpt
            assert.strict.deepEqual(r, rr)
        })

    })

    describe('fetchWithRetry', function() {

        it('逾時超出範圍或非十進位者採用預設30000毫秒, 邊界2147483647與數字字串照常採用', async function() {
            let r = []
            for (let timeout of [3000000000, Infinity, '0x10', 2147483647, '1500']) {
                let sp = spyTimers()
                try {
                    await fetchWithRetry(svr.url('/json/ok'), { timeout, maxRetries: 0, useShowLog: false })
                        .catch(() => {})
                }
                finally {
                    sp.restore()
                }
                r.push(sp.ms.filter((v) => v >= 1000))
            }
            let rr = [[30000], [30000], [30000], [2147483647], [1500]]
            assert.strict.deepEqual(r, rr)
        })

        it('maxRetries給Infinity或十六進位字串時採用預設10次重試(共11次請求)', async function() {
            let r = []
            for (let maxRetries of [Infinity, '0x10']) {
                await fetchWithRetry(svr.url('/flaky/reset'), optFast)
                let c0 = svr.getCount('/flaky/503')
                let status = 'resolved'
                await fetchWithRetry(svr.url('/flaky/503?n=30'), { ...optFast, maxRetries })
                    .catch((err) => {
                        status = err.statusCode
                    })
                r.push([status, svr.getCount('/flaky/503') - c0])
            }
            let rr = [[503, 11], [503, 11]]
            assert.strict.deepEqual(r, rr)
        })

        it('opt非一般物件時method取預設GET', async function() {
            let t = await fetchWithRetry(svr.url('/echo'), new ClassOpt({ method: 'POST' }))
            let r = t.method
            let rr = 'GET'
            assert.strict.deepEqual(r, rr)
        })

    })

    describe('各抓取函數之網址鍵', function() {

        //[名稱, 以類別實例之opt呼叫(鍵指向本機), 預期實際請求之預設主機]
        let cases = [
            ['fetchAiNewsAggregator', (u) => fetchAiNewsAggregator(new ClassOpt({ url: u })), 'raw.githubusercontent.com'],
            ['fetchAisixiang', (u) => fetchAuthorsList(new ClassOpt({ baseUrl: u })), 'www.aisixiang.com'],
            ['fetchCnyes', (u) => fetchCnyes(new ClassOpt({ url: u })), 'api.cnyes.com'],
            ['fetchHackerNews', (u) => fetchHackerNews(5, new ClassOpt({ apiBase: u })), 'hacker-news.firebaseio.com'],
            ['fetchMoneydj', (u) => fetchMoneydj(new ClassOpt({ baseUrl: `${u}/moneydj/newsreallist.aspx?index1=` })), 'www.moneydj.com'],
            ['fetchStatementdog', (u) => fetchStatementdog(new ClassOpt({ url: u })), 'statementdog.com'],
            ['fetchTaifex', (u) => fetchTaifex('20260807', new ClassOpt({ baseUrl: u })), 'www.taifex.com.tw'],
            ['fetchTpex3insti', (u) => fetchTpex3insti('20260807', [], new ClassOpt({ baseUrl: u })), 'www.tpex.org.tw'],
            ['fetchTpexMargin', (u) => fetchTpexMargin('20260807', [], new ClassOpt({ baseUrl: u })), 'www.tpex.org.tw'],
            ['fetchTpexStock', (u) => fetchTpexStock('20260807', [], new ClassOpt({ baseUrl: u })), 'www.tpex.org.tw'],
            ['fetchTwDataHoliday', (u) => fetchTwDataHoliday('20260101', new ClassOpt({ url: u })), 'openapi.twse.com.tw'],
            ['fetchTwseMargin', (u) => fetchTwseMargin('20260807', [], new ClassOpt({ baseUrl: u })), 'www.twse.com.tw'],
            ['fetchTwseStock', (u) => fetchTwseStock('20260807', '2330', new ClassOpt({ baseUrl: u })), 'www.twse.com.tw'],
            ['fetchTwseT86', (u) => fetchTwseT86('20260807', [], new ClassOpt({ baseUrl: u })), 'www.twse.com.tw'],
        ]

        for (let [name, call, host] of cases) {
            it(`${name}: opt非一般物件時不採用其網址, 改請求預設網址`, async function() {
                let of = offlineFetch()
                try {
                    await quiet(() => call(svr.url('')).catch(() => {}))
                }
                finally {
                    of.restore()
                }
                //全部請求皆指向預設主機(本機伺服器未被請求); 防護使其不連外
                let r = [...new Set(of.urls.map((u) => new URL(u).hostname))]
                let rr = [host]
                assert.strict.deepEqual(r, rr)
            })
        }

        it('fetchMops: opt非一般物件時pageUrl取預設', async function() {
            let urls = []
            let restore = wpw.setBrowserTypeForTest({
                launch: async () => {
                    return {
                        newPage: async () => {
                            return {
                                goto: async (u) => {
                                    urls.push(u)
                                },
                                waitForTimeout: async () => {},
                                evaluate: async () => {
                                    return { json: { code: 200, result: [] }, raw: '' }
                                },
                            }
                        },
                        close: async () => {},
                    }
                },
            })
            try {
                await quiet(() => fetchMops(new ClassOpt({ pageUrl: 'http://127.0.0.1:1/mops' })))
            }
            finally {
                restore()
            }
            let r = urls
            let rr = ['https://mops.twse.com.tw/mops/#/web/t146sb10']
            assert.strict.deepEqual(r, rr)
        })

        it('fetchRSS: opt非一般物件時method取預設fetch、withContent取預設false', async function() {
            let of = offlineFetch()
            let t = null
            try {
                t = await fetchRSS(svr.url('/rss/feed-content.xml'), new ClassOpt({ method: 'curl', withContent: true }))
            }
            finally {
                of.restore()
            }
            let r = [of.urls.length, Object.keys(t[0]).includes('content')]
            let rr = [1, false]
            assert.strict.deepEqual(r, rr)
        })

    })

    describe('各抓取函數之數值鍵', function() {

        it('fetchCnyes: 十六進位值取預設, 有效字串照常採用', async function() {
            let of = offlineFetch()
            let sp = spyTimers((v) => v === 500)
            let t = null
            try {
                t = await fetchCnyes({ url: svr.url('/cnyes/newslist'), pageLimit: '0x2', targetTotal: '0x1', daysBack: '0x10', pageDelayMs: '0x10', useShowLog: false })
            }
            finally {
                sp.restore()
                of.restore()
            }
            let q = new URL(of.urls[0]).searchParams
            let r = [t.length, q.get('limit'), Number(q.get('endAt')) - Number(q.get('startAt')), sp.ms.filter((v) => v === 500 || v === 16)]
            let rr = [2, '30', 10 * 86400, [500]]
            assert.strict.deepEqual(r, rr)

            let of2 = offlineFetch()
            let t2 = null
            try {
                t2 = await fetchCnyes({ url: svr.url('/cnyes/newslist'), pageLimit: '7', targetTotal: '1', daysBack: '2', pageDelayMs: 0, useShowLog: false })
            }
            finally {
                of2.restore()
            }
            let q2 = new URL(of2.urls[0]).searchParams
            let r2 = [t2.length, q2.get('limit'), Number(q2.get('endAt')) - Number(q2.get('startAt')), of2.urls.length]
            let rr2 = [1, '7', 2 * 86400, 1]
            assert.strict.deepEqual(r2, rr2)
        })

        it('fetchHackerNews: 位置參數limit之十六進位值取預設30', async function() {
            let r = []
            for (let limit of ['0x1', '1']) {
                let t = await fetchHackerNews(limit, { apiBase: svr.url('/hn'), maxRetries: 0, useShowLog: false })
                r.push(t.length)
            }
            let rr = [2, 1]
            assert.strict.deepEqual(r, rr)
        })

        it('fetchMoneydj: totalPages之十六進位值取預設, pageDelayMs之十六進位值取隨機1至3秒', async function() {
            let sp = spyTimers((v) => v >= 1000 && v <= 3000)
            let c0 = svr.getCount('/moneydj/newsreallist.aspx')
            try {
                await fetchMoneydj({ baseUrl: svr.url('/moneydj/newsreallist.aspx?index1='), totalPages: '0x1', pageDelayMs: '0x10', useShowLog: false })
            }
            finally {
                sp.restore()
            }
            let waits = sp.ms.filter((v) => v === 16 || (v >= 1000 && v <= 3000))
            let r = [svr.getCount('/moneydj/newsreallist.aspx') - c0, waits.length, waits.includes(16)]
            let rr = [50, 49, false]
            assert.strict.deepEqual(r, rr)

            let sp2 = spyTimers()
            let c1 = svr.getCount('/moneydj/newsreallist.aspx')
            try {
                await fetchMoneydj({ baseUrl: svr.url('/moneydj/newsreallist.aspx?index1='), totalPages: '2', pageDelayMs: 0, useShowLog: false })
            }
            finally {
                sp2.restore()
            }
            let r2 = [svr.getCount('/moneydj/newsreallist.aspx') - c1, sp2.ms.filter((v) => v >= 1000 && v < 30000)]
            let rr2 = [2, []]
            assert.strict.deepEqual(r2, rr2)
        })

        it('fetchTaifex: interRequestDelayMs之十六進位值取預設1000', async function() {
            let sp = spyTimers((v) => v === 1000)
            try {
                await fetchTaifex('20260807', { baseUrl: svr.url(''), interRequestDelayMs: '0x10', maxRetries: 0, useShowLog: false })
            }
            finally {
                sp.restore()
            }
            let r = sp.ms.filter((v) => v === 1000 || v === 16)
            let rr = [1000, 1000]
            assert.strict.deepEqual(r, rr)
        })

        it('fetchAisixiang: maxPages與pageDelayMs之十六進位值取預設', async function() {
            let sp = spyTimers((v) => v === 1000)
            let t = null
            try {
                t = await fetchTopicArticles({ baseUrl: svr.url(''), id: '301', maxPages: '0x1', pageDelayMs: '0x10', maxRetries: 0, useShowLog: false })
            }
            finally {
                sp.restore()
            }
            let r = [t.resolved.pages_fetched, sp.ms.filter((v) => v === 1000 || v === 16)]
            let rr = [2, [1000]]
            assert.strict.deepEqual(r, rr)

            let t2 = await fetchTopicArticles({ baseUrl: svr.url(''), id: '301', maxPages: '1', pageDelayMs: 0, maxRetries: 0, useShowLog: false })
            assert.strict.deepEqual(t2.resolved.pages_fetched, 1)
        })

        it('fetchGuancha: maxPages與pageDelayMs之十六進位值取預設', async function() {
            let sp = spyTimers((v) => v === 1000)
            let t = null
            try {
                t = await guanchaAuthor({ baseUrl: svr.url(''), slug: 'AnSheng', maxPages: '0x1', pageDelayMs: '0x10', maxRetries: 0, timeout: '120000', useShowLog: false })
            }
            finally {
                sp.restore()
            }
            let r = [t.resolved.pages_fetched, sp.ms.filter((v) => v === 1000 || v === 16)]
            let rr = [3, [1000, 1000]]
            assert.strict.deepEqual(r, rr)

            let t2 = await guanchaAuthor({ baseUrl: svr.url(''), slug: 'AnSheng', maxPages: '1', pageDelayMs: 0, maxRetries: 0, useShowLog: false })
            assert.strict.deepEqual(t2.resolved.pages_fetched, 1)
        })

        it('fetchGuancha: maxRetries之十六進位值取預設5次重試(共6次請求)', async function() {
            let sp = spyTimers((v) => [3000, 6000, 9000, 12000, 15000].includes(v))
            let c0 = svr.getCount('/status/503')
            try {
                await guanchaArticle({ url: svr.url('/status/503'), maxRetries: '0x1', timeout: '120000', useShowLog: false })
            }
            finally {
                sp.restore()
            }
            let r = svr.getCount('/status/503') - c0
            let rr = 6
            assert.strict.deepEqual(r, rr)
        })

        it('fetchMops: maxRetries之十六進位值取預設10次重試(page.goto共11次)', async function() {
            let n = 0
            let restore = wpw.setBrowserTypeForTest({
                launch: async () => {
                    return {
                        newPage: async () => {
                            return {
                                goto: async () => {
                                    n++
                                    throw new Error('goto failed')
                                },
                                waitForTimeout: async () => {},
                                evaluate: async () => {
                                    return { json: { code: 200, result: [] }, raw: '' }
                                },
                            }
                        },
                        close: async () => {},
                    }
                },
            })
            let sp = spyTimers((v) => v >= 5000 && v <= 30000 && v % 5000 === 0)
            try {
                await quiet(() => fetchMops({ maxRetries: '0x10', useShowLog: false }).catch(() => {}))
            }
            finally {
                sp.restore()
                restore()
            }
            let r = n
            let rr = 11
            assert.strict.deepEqual(r, rr)
        })


        it('fetchAisixiang: maxPages為0、pageDelayMs超出計時器範圍或為負者取預設', async function() {
            //K3超出範圍亦同: 超界或低於下限之值不照用
            for (let pageDelayMs of [2147483648, -1]) {
                let sp = spyTimers((v) => v === 1000)
                let t = null
                try {
                    t = await fetchTopicArticles({ baseUrl: svr.url(''), id: '301', maxPages: 0, pageDelayMs, maxRetries: 0, useShowLog: false })
                }
                finally {
                    sp.restore()
                }
                let r = [t.resolved.pages_fetched, sp.ms.filter((v) => v === 1000 || v === pageDelayMs)]
                let rr = [2, [1000]]
                assert.strict.deepEqual(r, rr)
            }
        })

        it('fetchGuancha: maxPages為0、pageDelayMs超出計時器範圍或為負者取預設', async function() {
            for (let pageDelayMs of [2147483648, -1]) {
                let sp = spyTimers((v) => v === 1000)
                let t = null
                try {
                    t = await guanchaAuthor({ baseUrl: svr.url(''), slug: 'AnSheng', maxPages: 0, pageDelayMs, maxRetries: 0, timeout: '120000', useShowLog: false })
                }
                finally {
                    sp.restore()
                }
                let r = [t.resolved.pages_fetched, sp.ms.filter((v) => v === 1000 || v === pageDelayMs)]
                let rr = [3, [1000, 1000]]
                assert.strict.deepEqual(r, rr)
            }
        })

        it('fetchGuancha: maxRetries超出計數範圍或為負者取預設5次重試(共6次請求)', async function() {
            for (let maxRetries of [4294967296, -1]) {
                let sp = spyTimers((v) => [3000, 6000, 9000, 12000, 15000].includes(v))
                let c0 = svr.getCount('/status/503')
                try {
                    await guanchaArticle({ url: svr.url('/status/503'), maxRetries, timeout: '120000', useShowLog: false }).catch(() => {})
                }
                finally {
                    sp.restore()
                }
                let r = svr.getCount('/status/503') - c0
                let rr = 6
                assert.strict.deepEqual(r, rr)
            }
        })

        it('fetchCnyes: targetTotal、pageLimit、daysBack為0或超出計數範圍、pageDelayMs超界者取預設', async function() {
            for (let v of [0, 4294967296]) {
                let of = offlineFetch()
                let sp = spyTimers((ms) => ms === 500)
                try {
                    await fetchCnyes({ url: svr.url('/cnyes/newslist'), pageLimit: v, targetTotal: v, daysBack: v, pageDelayMs: 2147483648, useShowLog: false })
                }
                finally {
                    sp.restore()
                    of.restore()
                }
                let q = new URL(of.urls[0]).searchParams
                let r = [q.get('limit'), Number(q.get('endAt')) - Number(q.get('startAt')), sp.ms.filter((ms) => ms === 500 || ms === 2147483648)]
                let rr = ['30', 10 * 86400, [500]]
                assert.strict.deepEqual(r, rr)
            }
        })

        it('fetchMoneydj: totalPages為0取預設50頁, pageDelayMs超出計時器範圍取隨機1至3秒', async function() {
            let sp = spyTimers((v) => v >= 1000 && v <= 3000)
            let c0 = svr.getCount('/moneydj/newsreallist.aspx')
            try {
                await fetchMoneydj({ baseUrl: svr.url('/moneydj/newsreallist.aspx?index1='), totalPages: 0, pageDelayMs: 2147483648, useShowLog: false })
            }
            finally {
                sp.restore()
            }
            let waits = sp.ms.filter((v) => v === 2147483648 || (v >= 1000 && v <= 3000))
            let r = [svr.getCount('/moneydj/newsreallist.aspx') - c0, waits.length, waits.includes(2147483648)]
            let rr = [50, 49, false]
            assert.strict.deepEqual(r, rr)
        })

        it('fetchTaifex: interRequestDelayMs超出計時器範圍或為負者取預設1000', async function() {
            for (let interRequestDelayMs of [2147483648, -1]) {
                let sp = spyTimers((v) => v === 1000)
                try {
                    await fetchTaifex('20260807', { baseUrl: svr.url(''), interRequestDelayMs, maxRetries: 0, useShowLog: false })
                }
                finally {
                    sp.restore()
                }
                let r = sp.ms.filter((v) => v === 1000 || v === interRequestDelayMs)
                let rr = [1000, 1000]
                assert.strict.deepEqual(r, rr)
            }
        })
    })

    describe('數值與字串鍵之界線值確實生效', function() {

        it('fetchWithRetry: timeout、baseDelayMs、maxDelayMs為0(低於下限1)者取預設', async function() {
            //K3超出範圍亦同; 以計時接縫觀察採用之值: 逾時30000、第1次重試等5000、再逾時30000
            let sp = spyTimers((v) => v === 5000)
            try {
                await fetchWithRetry(svr.url('/status/503'), { timeout: 0, baseDelayMs: 0, maxDelayMs: 0, maxRetries: 1, useShowLog: false }).catch(() => {})
            }
            finally {
                sp.restore()
            }
            let r = sp.ms.filter((v) => v === 0 || v === 5000 || v === 30000)
            let rr = [30000, 5000, 30000]
            assert.strict.deepEqual(r, rr)
        })

        it('fetchWithRetry: maxRetries為負者(低於下限0)取預設10次重試', async function() {
            //K3超出範圍亦同
            let c0 = svr.getCount('/status/503')
            await fetchWithRetry(svr.url('/status/503'), { maxRetries: -1, baseDelayMs: 1, maxDelayMs: 1, useShowLog: false }).catch(() => {})
            let r = svr.getCount('/status/503') - c0
            let rr = 11
            assert.strict.deepEqual(r, rr)
        })

        it('getOptFetch: timeout、baseDelayMs、maxDelayMs為0(低於下限1)者取預設', function() {
            //K3超出範圍亦同
            let r = getOptFetch({ timeout: 0, baseDelayMs: 0, maxDelayMs: 0 })
            let rr = defOpt
            assert.strict.deepEqual(r, rr)
        })

        it('getOptFetch: maxRetries為負者(低於下限0)取預設10', function() {
            //K3超出範圍亦同
            let r = getOptFetch({ maxRetries: -1 })
            let rr = defOpt
            assert.strict.deepEqual(r, rr)
        })

        it('fetchHackerNews: limit超出計數範圍者取預設30篇', async function() {
            //limit之JSDoc: 非正整數(含超出計數範圍)改用預設30; ID清單給35筆, 以篇數分辨是否照用
            let ids = Array.from({ length: 35 }, (v, k) => k + 1)
            let json = (d) => new Response(JSON.stringify(d), { status: 200 })
            let of = offlineFetch((u) => {
                if (u.endsWith('/newstories.json')) {
                    return json(ids)
                }
                let m = u.match(/\/item\/(\d+)\.json$/)
                return m ? json({ id: Number(m[1]), type: 'story', title: `t${m[1]}`, time: 1786000000 }) : null
            })
            let r = []
            try {
                for (let limit of [35, 4294967296]) {
                    let t = await fetchHackerNews(limit, { apiBase: 'http://127.0.0.1:1/hn', maxRetries: 0, useShowLog: false })
                    r.push(t.length)
                }
            }
            finally {
                of.restore()
            }
            let rr = [35, 30]
            assert.strict.deepEqual(r, rr)
        })

        it('fetchMoneydj: totalPages超出計數範圍者取預設50頁', async function() {
            //K3超出範圍亦同; 以onPageDone取得實際採用之總頁數後即中止, 不跑完全部頁
            let total = null
            await fetchMoneydj({
                baseUrl: svr.url('/moneydj/newsreallist.aspx?index1='),
                totalPages: 4294967296,
                pageDelayMs: 0,
                useShowLog: false,
                onPageDone: (i, n, t) => {
                    total = t
                    throw new Error('stop')
                },
            }).catch(() => {})
            let r = total
            let rr = 50
            assert.strict.deepEqual(r, rr)
        })

        it('fetchTwDataHoliday: 民國元年(年份1位)之日期照常轉西元', async function() {
            //rocToWestern之JSDoc: 年份位數不限(須為正整數), 其後4碼為月日數字
            let of = offlineFetch((u) => new Response(JSON.stringify([{ Date: '10101', Name: '開國紀念日', Description: '' }]), { status: 200 }))
            let t = null
            try {
                t = await fetchTwDataHoliday(undefined, { url: 'http://127.0.0.1:1/holiday', maxRetries: 0, useShowLog: false })
            }
            finally {
                of.restore()
            }
            let r = t.holidays.map((h) => h.date)
            let rr = ['19120101']
            assert.strict.deepEqual(r, rr)
        })

        it('fetchRSS: method為curl或auto時以curl抓取(不經全域fetch), 預設經全域fetch', async function() {
            //opt.method之JSDoc: 'curl'走系統curl, 'auto'先curl失敗再退回fetch, 預設'fetch'
            let r = []
            for (let method of ['curl', 'auto', undefined]) {
                let of = offlineFetch()
                let t = null
                try {
                    t = await fetchRSS(svr.url('/rss/feed.xml'), { method, maxRetries: 0, useShowLog: false })
                }
                finally {
                    of.restore()
                }
                r.push([of.urls.length, t.length])
            }
            let rr = [[0, 2], [0, 2], [1, 2]]
            assert.strict.deepEqual(r, rr)
        })

        it('fetchMops: 給定之pageUrl與apiUrl確實用於導航與請求, 未給useShowLog時顯示過程訊息', async function() {
            let seen = []
            let restore = wpw.setBrowserTypeForTest({
                launch: async () => {
                    return {
                        newPage: async () => {
                            return {
                                goto: async (u) => {
                                    seen.push(u)
                                },
                                waitForTimeout: async () => {},
                                evaluate: async (fn, t) => {
                                    seen.push(t.url)
                                    return { json: { code: 200, result: [] }, raw: '' }
                                },
                            }
                        },
                        close: async () => {},
                    }
                },
            })
            let logs = 0
            let log = console.log
            let warn = console.warn
            console.log = () => {
                logs++
            }
            console.warn = () => {}
            try {
                await fetchMops({ pageUrl: 'http://127.0.0.1:1/page', apiUrl: 'http://127.0.0.1:1/api', maxRetries: 0 }).catch(() => {})
            }
            finally {
                console.log = log
                console.warn = warn
                restore()
            }
            let r = [seen[0], [...new Set(seen.slice(1))], logs > 0]
            let rr = ['http://127.0.0.1:1/page', ['http://127.0.0.1:1/api'], true]
            assert.strict.deepEqual(r, rr)
        })

    })

    describe('opt.debug之警告', function() {

        //對應: dspec K3〈opt.debug〉: 非預期之值改用預設; debug為true時另以funLog輸出固定詞彙(函數名、鍵名、種類描述、所採之預設), 不含傳入之值(K9)
        //同一函數之同一鍵每行程只警告一次, 故每案前重設已警告之紀錄(wsemi供測試用), 使各案不依賴執行順序
        beforeEach(function() {
            getOptReader.resetWarned()
        })

        //s, 供字串以外之鍵使用之非預期值; n, 供字串鍵使用之非預期值(非字串)
        let s = '§bad§'
        let n = 918273645

        //KIND, 各鍵之種類描述
        let KIND = {
            str: 'a non-empty string',
            bol: 'a boolean',
            timer: 'an integer from 1 to 2147483647',
            timer0: 'an integer from 0 to 2147483647',
            count: 'an integer from 0 to 4294967295',
            count1: 'an integer from 1 to 4294967295',
            pos: 'a positive integer',
        }

        //w, 組一則預期警告
        let w = (fn, key, kind, def) => `[w-dwdata-hub ${fn}] invalid opt.${key}: must be ${kind}, using default ${def}`

        //collect, 以debug與funLog呼叫(不連外), 回傳收到之警告(已排序)
        async function collect(call) {
            let msgs = []
            let of = offlineFetch()
            try {
                await quiet(() => call({ debug: true, funLog: (msg) => msgs.push(msg) }).catch(() => {}))
            }
            finally {
                of.restore()
            }
            return msgs.sort()
        }

        //[名稱, 呼叫(o為含debug與funLog之物件), 預期警告]
        let cases = [
            ['getOptFetch', async (o) => getOptFetch({ ...o, timeout: s, maxRetries: s, baseDelayMs: s, maxDelayMs: s, useShowLog: s }), [
                w('getOptFetch', 'baseDelayMs', KIND.timer, '5000'),
                w('getOptFetch', 'maxDelayMs', KIND.timer, '30000'),
                w('getOptFetch', 'maxRetries', KIND.count, '10'),
                w('getOptFetch', 'timeout', KIND.timer, '30000'),
                w('getOptFetch', 'useShowLog', KIND.bol, 'true'),
            ]],
            ['fetchWithRetry', (o) => fetchWithRetry(svr.url('/json/ok'), { ...o, method: n, headers: n, body: n, responseType: s, encoding: n, decode: s, timeout: s, maxRetries: s, baseDelayMs: s, maxDelayMs: s, retryStatus: s, label: n, useShowLog: s }), [
                w('fetchWithRetry', 'baseDelayMs', KIND.timer, '5000'),
                w('fetchWithRetry', 'body', KIND.str, 'null'),
                w('fetchWithRetry', 'decode', 'a function', 'null'),
                w('fetchWithRetry', 'encoding', KIND.str, 'utf-8'),
                w('fetchWithRetry', 'headers', 'an object', '{}'),
                w('fetchWithRetry', 'label', KIND.str, 'fetchWithRetry'),
                w('fetchWithRetry', 'maxDelayMs', KIND.timer, '30000'),
                w('fetchWithRetry', 'maxRetries', KIND.count, '10'),
                w('fetchWithRetry', 'method', KIND.str, 'GET'),
                w('fetchWithRetry', 'responseType', 'one of json, text or arrayBuffer', '\'json\''),
                w('fetchWithRetry', 'retryStatus', 'a non-empty array', '[]'),
                w('fetchWithRetry', 'timeout', KIND.timer, '30000'),
                w('fetchWithRetry', 'useShowLog', KIND.bol, 'true'),
            ]],
            ['fetchAiNewsAggregator', (o) => fetchAiNewsAggregator({ ...o, url: n, maxRetries: 0, useShowLog: false }), [
                w('fetchAiNewsAggregator', 'url', KIND.str, 'https://raw.githubusercontent.com/SuYxh/ai-news-aggregator/refs/heads/main/data/latest-24h.json'),
            ]],
            ['fetchAisixiang', (o) => fetchAuthorsList({ ...o, baseUrl: n, pageDelayMs: -1, maxPages: 4294967296, maxRetries: 0, useShowLog: false }), [
                w('fetchAisixiang', 'baseUrl', KIND.str, 'https://www.aisixiang.com'),
                w('fetchAisixiang', 'maxPages', KIND.pos, '50'),
                w('fetchAisixiang', 'pageDelayMs', KIND.timer0, '1000'),
            ]],
            ['fetchCnyes', (o) => fetchCnyes({ ...o, url: n, targetTotal: s, pageLimit: s, daysBack: s, pageDelayMs: s, maxRetries: 0, useShowLog: false }), [
                w('fetchCnyes', 'daysBack', KIND.count1, '10'),
                w('fetchCnyes', 'pageDelayMs', KIND.timer0, '500'),
                w('fetchCnyes', 'pageLimit', KIND.count1, '30'),
                w('fetchCnyes', 'targetTotal', KIND.count1, '100'),
                w('fetchCnyes', 'url', KIND.str, 'https://api.cnyes.com/media/api/v1/newslist/category/tw_stock'),
            ]],
            //guancha之baseUrl於抓單篇時只作Referer, 實際請求為url所指之本機
            ['fetchGuancha', (o) => guanchaArticle({ ...o, url: svr.url('/json/ok'), baseUrl: n, maxRetries: s, timeout: 2147483648, useShowLog: s, pageDelayMs: s, maxPages: 4294967296 }), [
                w('fetchGuancha', 'baseUrl', KIND.str, 'https://www.guancha.cn'),
                w('fetchGuancha', 'maxPages', KIND.pos, '150'),
                w('fetchGuancha', 'maxRetries', KIND.count, '5'),
                w('fetchGuancha', 'pageDelayMs', KIND.timer0, '1000'),
                w('fetchGuancha', 'timeout', KIND.timer, 'null'),
                w('fetchGuancha', 'useShowLog', KIND.bol, 'true'),
            ]],
            ['fetchHackerNews', (o) => fetchHackerNews(1, { ...o, apiBase: n, maxRetries: 0, useShowLog: false }), [
                w('fetchHackerNews', 'apiBase', KIND.str, 'https://hacker-news.firebaseio.com/v0'),
            ]],
            ['fetchRSS', (o) => fetchRSS(svr.url('/rss/feed-content.xml'), { ...o, method: s, withContent: s, maxRetries: 0, useShowLog: false }), [
                w('fetchRSS', 'method', 'one of fetch, curl or auto', '\'fetch\''),
                w('fetchRSS', 'withContent', KIND.bol, 'false'),
            ]],
            ['fetchStatementdog', (o) => fetchStatementdog({ ...o, url: n, maxRetries: 0, useShowLog: false }), [
                w('fetchStatementdog', 'url', KIND.str, 'https://statementdog.com/news/latest'),
            ]],
            ['fetchTaifex', (o) => fetchTaifex('20260807', { ...o, baseUrl: n, interRequestDelayMs: s, maxRetries: 0, useShowLog: false }), [
                w('fetchTaifex', 'baseUrl', KIND.str, 'https://www.taifex.com.tw'),
                w('fetchTaifex', 'interRequestDelayMs', KIND.timer0, '1000'),
            ]],
            ['fetchTpex3insti', (o) => fetchTpex3insti('20260807', [], { ...o, baseUrl: n, maxRetries: 0, useShowLog: false }), [
                w('fetchTpex3insti', 'baseUrl', KIND.str, 'https://www.tpex.org.tw'),
            ]],
            ['fetchTpexMargin', (o) => fetchTpexMargin('20260807', [], { ...o, baseUrl: n, maxRetries: 0, useShowLog: false }), [
                w('fetchTpexMargin', 'baseUrl', KIND.str, 'https://www.tpex.org.tw'),
            ]],
            ['fetchTpexStock', (o) => fetchTpexStock('20260807', [], { ...o, baseUrl: n, maxRetries: 0, useShowLog: false }), [
                w('fetchTpexStock', 'baseUrl', KIND.str, 'https://www.tpex.org.tw'),
            ]],
            ['fetchTwDataHoliday', (o) => fetchTwDataHoliday('20260101', { ...o, url: n, maxRetries: 0, useShowLog: false }), [
                w('fetchTwDataHoliday', 'url', KIND.str, 'https://openapi.twse.com.tw/v1/holidaySchedule/holidaySchedule'),
            ]],
            ['fetchTwseMargin', (o) => fetchTwseMargin('20260807', [], { ...o, baseUrl: n, maxRetries: 0, useShowLog: false }), [
                w('fetchTwseMargin', 'baseUrl', KIND.str, 'https://www.twse.com.tw'),
            ]],
            ['fetchTwseStock', (o) => fetchTwseStock('20260807', '2330', { ...o, baseUrl: n, maxRetries: 0, useShowLog: false }), [
                w('fetchTwseStock', 'baseUrl', KIND.str, 'https://www.twse.com.tw'),
            ]],
            ['fetchTwseT86', (o) => fetchTwseT86('20260807', [], { ...o, baseUrl: n, maxRetries: 0, useShowLog: false }), [
                w('fetchTwseT86', 'baseUrl', KIND.str, 'https://www.twse.com.tw'),
            ]],
            ['htmlToMarkdown', async (o) => htmlToMarkdown('<p>a</p>', { ...o, image: s }), [
                w('htmlToMarkdown', 'image', KIND.bol, 'false'),
            ]],
        ]

        for (let [name, call, rr] of cases) {
            it(`${name}: 非預期之鍵各輸出一則固定詞彙警告, 不含傳入值`, async function() {
                let r = await collect(call)
                assert.strict.deepEqual(r, [...rr].sort())
            })
        }

        it('fetchMoneydj: 非預期之鍵各輸出一則固定詞彙警告, 不含傳入值', async function() {
            let msgs = []
            let o = { debug: true, funLog: (msg) => msgs.push(msg), maxRetries: 0, useShowLog: false }
            let of = offlineFetch()
            try {
                //網址無效時各頁皆被防護擋下; 另以本機網址單頁取得pageDelayMs之警告
                await quiet(() => fetchMoneydj({ ...o, baseUrl: n, totalPages: s, pageDelayMs: 0, onPageDone: s, onPageFail: s }).catch(() => {}))
                await quiet(() => fetchMoneydj({ ...o, baseUrl: svr.url('/moneydj/newsreallist.aspx?index1='), totalPages: 1, pageDelayMs: s }).catch(() => {}))
            }
            finally {
                of.restore()
            }
            let r = msgs.sort()
            let rr = [
                w('fetchMoneydj', 'baseUrl', KIND.str, 'https://www.moneydj.com/kmdj/news/newsreallist.aspx?a=mb06&index1='),
                w('fetchMoneydj', 'onPageDone', 'a function', 'null'),
                w('fetchMoneydj', 'onPageFail', 'a function', 'null'),
                w('fetchMoneydj', 'pageDelayMs', KIND.timer0, 'null'),
                w('fetchMoneydj', 'totalPages', KIND.count1, '50'),
            ].sort()
            assert.strict.deepEqual(r, rr)
        })

        it('fetchMops: 非預期之鍵各輸出一則固定詞彙警告, 不含傳入值', async function() {
            let restore = wpw.setBrowserTypeForTest({
                launch: async () => {
                    return {
                        newPage: async () => {
                            return {
                                goto: async () => {},
                                waitForTimeout: async () => {},
                                evaluate: async () => {
                                    return { json: { code: 200, result: [] }, raw: '' }
                                },
                            }
                        },
                        close: async () => {},
                    }
                },
            })
            let r = null
            try {
                r = await collect((o) => fetchMops({ ...o, pageUrl: n, apiUrl: n, maxRetries: 4294967296, timeout: 0, baseDelayMs: s, maxDelayMs: 0, useShowLog: s }))
            }
            finally {
                restore()
            }
            let rr = [
                w('fetchMops', 'apiUrl', KIND.str, 'https://mops.twse.com.tw/mops/api/t146sb10'),
                w('fetchMops', 'baseDelayMs', KIND.timer, '5000'),
                w('fetchMops', 'maxDelayMs', KIND.timer, '30000'),
                w('fetchMops', 'maxRetries', KIND.count, '10'),
                w('fetchMops', 'pageUrl', KIND.str, 'https://mops.twse.com.tw/mops/#/web/t146sb10'),
                w('fetchMops', 'timeout', KIND.timer, '30000'),
                w('fetchMops', 'useShowLog', KIND.bol, 'true'),
            ].sort()
            assert.strict.deepEqual(r, rr)
        })

        it('共用之抓取鍵(timeout等)之警告指名所呼叫之函數, 每函數每鍵一次', async function() {
            //[名稱, 呼叫, 該函數之預設(timeout、baseDelayMs、maxDelayMs)]
            let fns = [
                ['fetchAiNewsAggregator', (o) => fetchAiNewsAggregator(o), [30000, 3000, 15000]],
                ['fetchAisixiang', (o) => fetchAuthorsList(o), [30000, 5000, 30000]],
                ['fetchCnyes', (o) => fetchCnyes(o), [30000, 5000, 30000]],
                ['fetchHackerNews', (o) => fetchHackerNews(1, o), [30000, 3000, 15000]],
                ['fetchMoneydj', (o) => fetchMoneydj({ ...o, totalPages: 1 }), [30000, 5000, 30000]],
                ['fetchRSS', (o) => fetchRSS('http://feed.invalid/rss', o), [30000, 3000, 15000]],
                ['fetchStatementdog', (o) => fetchStatementdog(o), [30000, 5000, 30000]],
                ['fetchTaifex', (o) => fetchTaifex('20260807', { ...o, interRequestDelayMs: 0 }), [15000, 5000, 30000]],
                ['fetchTpex3insti', (o) => fetchTpex3insti('20260807', [], o), [15000, 5000, 30000]],
                ['fetchTpexMargin', (o) => fetchTpexMargin('20260807', [], o), [15000, 5000, 30000]],
                ['fetchTpexStock', (o) => fetchTpexStock('20260807', [], o), [15000, 5000, 30000]],
                ['fetchTwDataHoliday', (o) => fetchTwDataHoliday('20260101', o), [30000, 5000, 30000]],
                ['fetchTwseMargin', (o) => fetchTwseMargin('20260807', [], o), [15000, 5000, 30000]],
                ['fetchTwseStock', (o) => fetchTwseStock('20260807', '2330', o), [10000, 5000, 30000]],
                ['fetchTwseT86', (o) => fetchTwseT86('20260807', [], o), [15000, 5000, 30000]],
            ]
            let msgs = []
            let of = offlineFetch(() => new Response('x', { status: 404 }))
            let sp = spyTimers(() => true)
            try {
                for (let k of [1, 2]) {
                    for (let [, call] of fns) {
                        await quiet(() => call({ debug: true, funLog: (m) => msgs.push(m), timeout: s, baseDelayMs: s, maxDelayMs: s, useShowLog: s, maxRetries: k }).catch(() => {}))
                    }
                }
            }
            finally {
                sp.restore()
                of.restore()
            }
            let rr = fns.flatMap(([name, , [timeout, baseDelayMs, maxDelayMs]]) => [
                w(name, 'timeout', KIND.timer, timeout),
                w(name, 'baseDelayMs', KIND.timer, baseDelayMs),
                w(name, 'maxDelayMs', KIND.timer, maxDelayMs),
                w(name, 'useShowLog', KIND.bol, 'true'),
            ])
            assert.strict.deepEqual(msgs.sort(), rr.sort())
        })

        it('以curl抓取者之baseDelayMs、maxDelayMs為生效之鍵, 有效值不提示, 無效值於fetchGuancha提示改用預設', async function() {
            let o = { maxRetries: 0, useShowLog: false }
            let calls = [
                (v) => guanchaArticle({ ...o, ...v, url: svr.url('/json/ok'), baseUrl: svr.url('') }),
                (v) => fetchRSS(svr.url('/rss/feed.xml'), { ...o, ...v, method: 'curl' }),
                (v) => fetchRSS(svr.url('/rss/feed.xml'), { ...o, ...v, method: 'fetch' }),
                (v) => fetchRSS(svr.url('/rss/feed.xml'), { ...o, ...v, method: 'auto' }),
            ]
            for (let call of calls) {
                getOptReader.resetWarned()
                assert.strict.deepEqual(await collect((d) => call({ ...d, baseDelayMs: 1, maxDelayMs: 2 })), [])
            }
            getOptReader.resetWarned()
            let r = await collect((d) => calls[0]({ ...d, baseDelayMs: 0, maxDelayMs: 'x' }))
            assert.strict.deepEqual(r, [
                w('fetchGuancha', 'baseDelayMs', KIND.timer, 'null'),
                w('fetchGuancha', 'maxDelayMs', KIND.timer, 'null'),
            ])
            //超出計時器範圍亦同
            getOptReader.resetWarned()
            let rOver = await collect((d) => calls[0]({ ...d, baseDelayMs: 2147483648, maxDelayMs: 2147483648 }))
            assert.strict.deepEqual(rOver, [
                w('fetchGuancha', 'baseDelayMs', KIND.timer, 'null'),
                w('fetchGuancha', 'maxDelayMs', KIND.timer, 'null'),
            ])
        })

        it('fetchGuancha: timeout低於下限(0)時提示改用預設', async function() {
            //本行程已提示過fetchGuancha之timeout, 同鍵不重複提示, 故於子行程驗之
            let code = `
                import { fetchArticle } from './src/fetchGuancha.mjs'
                let msgs = []
                let log = console.log
                console.log = () => {}
                await fetchArticle({ url: process.env.URL_TARGET, timeout: 0, debug: true, funLog: (msg) => msgs.push(msg) }).catch(() => {})
                log(JSON.stringify(msgs))
            `
            let out = await new Promise((resolve, reject) => {
                let cp = spawn(process.execPath, ['--input-type=module', '-e', code], { env: { ...process.env, URL_TARGET: svr.url('/json/ok') }, windowsHide: true })
                let buf = ''
                cp.stdout.on('data', (d) => {
                    buf += d
                })
                cp.on('error', reject)
                cp.on('close', () => resolve(buf))
            })
            let r = JSON.parse(out)
            let rr = [w('fetchGuancha', 'timeout', KIND.timer, 'null')]
            assert.strict.deepEqual(r, rr)
        })

        it('fetchGuancha: timeout為下限1毫秒時照常採用(請求逾時), 未給useShowLog時顯示過程訊息', async function() {
            let t = await quiet(() => guanchaArticle({ url: svr.url('/slow?ms=1500&type=article'), timeout: 1, maxRetries: 0 }).catch(() => null))
            let logs = 0
            let write = process.stderr.write
            process.stderr.write = (s) => {
                if (String(s).startsWith('[info] ')) {
                    logs++
                }
                return true
            }
            try {
                await guanchaAuthor({ baseUrl: svr.url(''), slug: 'AnSheng', maxPages: 1, pageDelayMs: 0, maxRetries: 0 })
            }
            finally {
                process.stderr.write = write
            }
            //照用1毫秒者請求逾時; 若改取預設, 本機端點會回應文章而得success
            let r = [t.status, logs > 0]
            let rr = ['error', true]
            assert.strict.deepEqual(r, rr)
        })

    })
    describe('htmlToMarkdown', function() {

        it('opt非一般物件時image取預設false, 恰為true才保留圖片', function() {
            let html = '<p>a<img src="https://example.com/p.png" />b</p>'
            let r = [
                htmlToMarkdown(html, new ClassOpt({ image: true })),
                htmlToMarkdown(html, { image: true }),
                htmlToMarkdown(html, { image: 'true' }),
            ]
            let rr = ['ab', 'a![](https://example.com/p.png)b', 'ab']
            assert.strict.deepEqual(r, rr)
        })

    })

})
