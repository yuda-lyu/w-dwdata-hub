import assert from 'assert'
import fetchWithRetry from '../src/fetchWithRetry.mjs'
import fetchTaifex from '../src/fetchTaifex.mjs'
import fetchTpex3insti from '../src/fetchTpex3insti.mjs'
import fetchTpexMargin from '../src/fetchTpexMargin.mjs'
import fetchTpexStock from '../src/fetchTpexStock.mjs'
import fetchTwseMargin from '../src/fetchTwseMargin.mjs'
import fetchTwseStock from '../src/fetchTwseStock.mjs'
import fetchTwseT86 from '../src/fetchTwseT86.mjs'
import fetchTwDataHoliday from '../src/fetchTwDataHoliday.mjs'
import { fetchAuthorArticles as aisixiangAuthor, fetchTopicArticles as aisixiangTopic, fetchArticle as aisixiangArticle } from '../src/fetchAisixiang.mjs'
import { KNOWN_TOPICS, fetchAuthorArticles as guanchaAuthor, fetchTopicArticles as guanchaTopic } from '../src/fetchGuancha.mjs'
import serverForTest from './tools/serverForTest.mjs'
import serveWith from './tools/serveWith.mjs'
import offlineFetch from './tools/offlineFetch.mjs'


//對應: dspec V19(參數無效訊息固定為invalid <name>: must be <kind>)、V20(訊息不帶輸入值)、K3例外(資料口徑之鍵給了而無效即拋)
//盤查F-DH-7~11、F-DH-13、DH-18、DH-19、DH-20


//msgOf, 取得reject之訊息; resolve者回固定字串
async function msgOf(p) {
    try {
        await p
        return 'resolved'
    }
    catch (err) {
        return err.message
    }
}


describe('unit-inputGuards', function() {

    let svr = null
    let opt = null

    before(async function() {
        svr = await serverForTest()
        opt = { baseUrl: svr.url(''), maxRetries: 0, useShowLog: false }
    })

    after(async function() {
        if (svr) {
            await svr.close()
        }
    })

    describe('stockCodes(五處)', function() {

        let msg = 'invalid stockCodes: must be an array of non-empty strings'

        //中間有空缺之陣列
        let holey = ['2330', '2331', '2317']
        delete holey[1]

        //給了而無效之值: 字串、空字串元素、null元素、數字元素、混入空字串、陣列有空缺、物件、0、false、空字串
        let bad = ['2330', [''], [null], [2330], ['2330', ''], new Array(1), holey, {}, 0, false, '']

        let fns = [
            ['fetchTpex3insti', fetchTpex3insti],
            ['fetchTpexMargin', fetchTpexMargin],
            ['fetchTpexStock', fetchTpexStock],
            ['fetchTwseMargin', fetchTwseMargin],
            ['fetchTwseT86', fetchTwseT86],
        ]

        for (let [name, fn] of fns) {

            it(`${name}: 給了而無效即拋固定訊息, 且不發出任何請求`, async function() {
                let of = offlineFetch()
                let r = []
                try {
                    for (let v of bad) {
                        r.push(await msgOf(fn('20260807', v, opt)))
                    }
                }
                finally {
                    of.restore()
                }
                assert.strict.deepEqual(r, bad.map(() => msg))
                assert.strict.deepEqual(of.urls.length, 0)
            })

            it(`${name}: 未給(undefined、null、空陣列)抓全市場`, async function() {
                let r = []
                for (let v of [undefined, null, []]) {
                    let t = await fn('20260807', v, opt)
                    r.push(JSON.stringify(t))
                }
                let rr = [r[2], r[2], r[2]]
                assert.strict.deepEqual(r, rr)
                assert.ok(r[2].length > 2, '全市場結果不得為空')
            })

        }

    })

    describe('fetchTwseStock之stockCode', function() {

        let msg = 'invalid stockCode: must be a stock code of 1 to 10 letters or digits, or all'

        it('非代號格式者拋固定訊息, 且不發出任何請求', async function() {
            let bad = ['2330&x=1', '2330 ', '', 2330, '2330/..', '23 30', '台積電', '12345678901', {}, 0, false]
            let of = offlineFetch()
            let r = []
            try {
                for (let v of bad) {
                    r.push(await msgOf(fetchTwseStock('20260807', v, opt)))
                }
            }
            finally {
                of.restore()
            }
            assert.strict.deepEqual(r, bad.map(() => msg))
            assert.strict.deepEqual(of.urls.length, 0)
        })

        it('代號、all與未給照常抓取', async function() {
            let of = offlineFetch()
            let r = []
            try {
                for (let v of ['2330', '00878', '2881A', '1234567890', 'all', 'ALL', null, undefined]) {
                    await msgOf(fetchTwseStock('20260807', v, opt))
                    let u = of.urls[of.urls.length - 1]
                    r.push(new URL(u).pathname + ':' + (new URL(u).searchParams.get('stockNo') || ''))
                }
            }
            finally {
                of.restore()
            }
            let single = '/exchangeReport/STOCK_DAY'
            let market = '/exchangeReport/MI_INDEX:'
            let rr = [`${single}:2330`, `${single}:00878`, `${single}:2881A`, `${single}:1234567890`, market, market, market, market]
            assert.strict.deepEqual(r, rr)
        })

    })

    describe('slug、aid、id接入網址路徑前驗格式', function() {

        it('fetchAisixiang: aid與id非純數字、slug含路徑分隔或相對段者拋固定訊息, 且不發出請求', async function() {
            let of = offlineFetch()
            let r = []
            try {
                for (let aid of ['../x', '1/2', '12a', '１２', ' 12', '1.5']) {
                    r.push(await msgOf(aisixiangArticle({ ...opt, aid })))
                }
                for (let id of ['301/..', '3 01', '-1']) {
                    r.push(await msgOf(aisixiangTopic({ ...opt, id })))
                }
                for (let slug of ['../zhuanti/301', 'a/b', 'a\\b', 'x?y', 'x#y', '%2e%2e', '.\n.', 'a..b', '..']) {
                    r.push(await msgOf(aisixiangAuthor({ ...opt, slug })))
                }
            }
            finally {
                of.restore()
            }
            let rr = [
                ...Array(6).fill('invalid opt.aid: must be a string of digits'),
                ...Array(3).fill('invalid opt.id: must be a string of digits'),
                ...Array(9).fill('invalid opt.slug: must be a slug of letters, digits, _, - or . without ..'),
            ]
            assert.strict.deepEqual(r, rr)
            assert.strict.deepEqual(of.urls.length, 0)
        })

        it('fetchAisixiang: 合法之slug照常請求; 非字串者視為未給', async function() {
            let of = offlineFetch()
            try {
                await msgOf(aisixiangAuthor({ ...opt, slug: 'li.ming-2_x' }))
            }
            finally {
                of.restore()
            }
            assert.strict.deepEqual(of.urls.map((u) => new URL(u).pathname), ['/thinktank/li.ming-2_x.html'])
            let r = [
                await msgOf(aisixiangArticle({ ...opt, aid: 146669 })),
                await msgOf(aisixiangAuthor({ ...opt, slug: 5 })),
                await msgOf(aisixiangTopic({ ...opt, id: 301 })),
            ]
            let rr = [
                'invalid opt.aid: must be a string of digits when opt.url is not given',
                'invalid opt.name: must be a non-empty string when opt.slug is not given',
                'invalid opt.keyword: must be a non-empty string when opt.id is not given',
            ]
            assert.strict.deepEqual(r, rr)
        })

        it('fetchGuancha: slug不符格式者拋固定訊息, 且不發出請求', async function() {
            let c0 = svr.getCount('/')
            let r = []
            for (let slug of ['../x', 'a/b', 'a.b', 'x?y', 'x#y', '%2e', 'a  b', ' a', 'a ', '.\n.', '台灣']) {
                r.push(await msgOf(guanchaAuthor({ ...opt, pageDelayMs: 0, slug })))
                r.push(await msgOf(guanchaTopic({ ...opt, pageDelayMs: 0, slug })))
            }
            let rr = Array(22).fill('invalid opt.slug: must be a string of letters, digits, _, - or ·, words may be separated by one space')
            assert.strict.deepEqual(r, rr)
            assert.strict.deepEqual(svr.getCount('/') - c0, 0)
        })

        it('fetchGuancha: 主題對照表之slug皆符合格式', function() {
            let r = KNOWN_TOPICS.filter((t) => !/^[A-Za-z0-9_·-]+$/.test(t.slug))
            assert.strict.deepEqual(r, [])
        })

    })

    describe('二擇一之識別選項同時給', function() {

        //[名稱, 函數, 兩鍵之有效值, 訊息]
        let cases = [
            ['fetchAisixiang.fetchAuthorArticles', aisixiangAuthor, { name: '葛兆光', slug: 'gezhaoguang' }, 'invalid opt.name: must not be given together with opt.slug'],
            ['fetchAisixiang.fetchTopicArticles', aisixiangTopic, { keyword: '大数据', id: '301' }, 'invalid opt.keyword: must not be given together with opt.id'],
            ['fetchAisixiang.fetchArticle', aisixiangArticle, { aid: '146669', url: 'http://127.0.0.1:1/data/1.html' }, 'invalid opt.aid: must not be given together with opt.url'],
            ['fetchGuancha.fetchAuthorArticles', guanchaAuthor, { name: '安生', slug: 'AnSheng' }, 'invalid opt.name: must not be given together with opt.slug'],
            ['fetchGuancha.fetchTopicArticles', guanchaTopic, { name: '军事', slug: 'CaiJing' }, 'invalid opt.name: must not be given together with opt.slug'],
        ]

        for (let [name, fn, ids, msg] of cases) {

            it(`${name}: 兩者皆為有效字串時reject固定訊息, 且不發出請求; 其一非有效字串者視為未給`, async function() {
                let sv = await serveWith(() => '<html></html>')
                try {
                    let o = { ...opt, baseUrl: sv.url(''), pageDelayMs: 0, maxPages: 1 }
                    let [k1, k2] = Object.keys(ids)
                    let r = [await msgOf(fn({ ...o, ...ids }))]
                    //格式不符之識別同時給者亦以同時給為先
                    r.push(await msgOf(fn({ ...o, ...ids, [k2]: '../x' })))
                    assert.strict.deepEqual(r, [msg, msg])
                    assert.strict.deepEqual(sv.paths, [])
                    for (let v of ['', null, undefined, 5]) {
                        assert.ok(await msgOf(fn({ ...o, ...ids, [k1]: v, url: k2 === 'url' ? sv.url('/x') : undefined })) !== msg)
                        if (k2 !== 'url') {
                            assert.ok(await msgOf(fn({ ...o, ...ids, [k2]: v })) !== msg)
                        }
                    }
                    assert.ok(sv.paths.length > 0, '前提: 只給一種者會發出請求')
                }
                finally {
                    await sv.close()
                }
            })

        }

    })

    describe('錯誤訊息不帶輸入值或遠端回應內容', function() {

        it('dateStr無效時為固定訊息(七處)', async function() {
            let msg = 'invalid dateStr: must be a date string YYYYMMDD'
            let bad = ['', null, undefined, '2026-08-07', '20260230', 'abcdefgh', 20260807]
            let calls = [
                (d) => fetchTaifex(d, opt),
                (d) => fetchTpex3insti(d, [], opt),
                (d) => fetchTpexMargin(d, [], opt),
                (d) => fetchTpexStock(d, [], opt),
                (d) => fetchTwseMargin(d, [], opt),
                (d) => fetchTwseStock(d, '2330', opt),
                (d) => fetchTwseT86(d, [], opt),
            ]
            let of = offlineFetch()
            let r = []
            try {
                for (let call of calls) {
                    for (let d of bad) {
                        r.push(await msgOf(call(d)))
                    }
                }
            }
            finally {
                of.restore()
            }
            assert.strict.deepEqual(r, Array(calls.length * bad.length).fill(msg))
            assert.strict.deepEqual(of.urls.length, 0)
        })

        it('查無資料之訊息不含代號與日期', async function() {
            let r = [
                await msgOf(fetchTpexStock('20260807', ['9999'], opt)),
                await msgOf(fetchTwseStock('20260808', '2330', opt)),
                await msgOf(fetchTpexMargin('20260807', ['9999'], opt)),
                await msgOf(fetchTwseMargin('20260807', ['9999'], opt)),
            ]
            let rr = [
                '指定個股在該日之上櫃資料中查無資料（可能為上市股、代碼有誤、或當日無交易）',
                'TWSE 個股於該日無交易資料（可能為假日或停盤）',
                '指定個股不在上櫃融資融券資料中（可能為上市股或代碼有誤）',
                '指定個股不在上市融資融券資料中（可能為上櫃股或代碼有誤）',
            ]
            assert.strict.deepEqual(r, rr)
        })

        it('fetchGuancha之slug不存在訊息不含slug, 仍帶reason', async function() {
            let t = await guanchaAuthor({ ...opt, pageDelayMs: 0, slug: 'NotExistSlug' })
            let r = [t.status, t.reason, t.error]
            let rr = ['error', 'redirected-to-homepage', 'slug 不存在：請求 list 頁被觀察者網 302 導向首頁。']
            assert.strict.deepEqual(r, rr)
        })

        it('fetchWithRetry之url無效訊息固定, 非JSON回應之訊息不含回應內容', async function() {
            let bad = [null, undefined, '', 123, {}]
            let r = []
            for (let url of bad) {
                r.push(await msgOf(fetchWithRetry(url)))
            }
            assert.strict.deepEqual(r, bad.map(() => 'invalid url: must be a non-empty string'))

            let of = offlineFetch((u) => new Response('<html>SECRET-MARKER-0123456789</html>', { status: 200 }))
            let m = ''
            try {
                m = await msgOf(fetchWithRetry('http://127.0.0.1:1/x', { maxRetries: 0, useShowLog: false }))
            }
            finally {
                of.restore()
            }
            assert.strict.deepEqual(m, '回傳非JSON格式(可能為維護頁面或網路中介)')
        })

    })

    describe('fetchTwDataHoliday之民國日期', function() {

        //call, 以固定回應替代遠端(不連外), 回傳訊息或日期陣列
        async function call(entries) {
            let of = offlineFetch(() => new Response(JSON.stringify(entries), { status: 200 }))
            try {
                let t = await fetchTwDataHoliday(undefined, { url: 'http://127.0.0.1:1/h', maxRetries: 0, useShowLog: false })
                return t.holidays.map((v) => v.date)
            }
            catch (err) {
                return err.message
            }
            finally {
                of.restore()
            }
        }

        it('年份非正整數、月日非4碼數字或非字串者拋固定訊息, 不產出NaN日期', async function() {
            let bad = ['abc0101', '', '0101', '0000101', '1150A01', '115 101', '-1150101', 1150101, null, undefined, '１１５0101', '12.00101', '1e30101', ' 120101', '+120101']
            let r = []
            for (let d of bad) {
                r.push(await call([{ Date: d, Name: 'x' }]))
            }
            assert.strict.deepEqual(r, bad.map(() => 'API 回傳之民國日期格式異常'))
        })

        it('年份可為任意位數之正整數', async function() {
            let r = [await call([{ Date: '990101', Name: 'x' }]), await call([{ Date: '1150101', Name: 'x' }])]
            assert.strict.deepEqual(r, [['20100101'], ['20260101']])
        })

    })

})
