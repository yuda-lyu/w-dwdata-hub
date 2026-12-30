import assert from 'assert/strict'
import { fetchTopicArticles as aisixiangTopic } from '../src/fetchAisixiang.mjs'
import fetchCnyes from '../src/fetchCnyes.mjs'
import { fetchAuthorArticles as guanchaAuthor } from '../src/fetchGuancha.mjs'
import fetchMoneydj from '../src/fetchMoneydj.mjs'
import fetchTpex3insti from '../src/fetchTpex3insti.mjs'
import fetchTpexMargin from '../src/fetchTpexMargin.mjs'
import fetchTpexStock from '../src/fetchTpexStock.mjs'
import fetchTwseMargin from '../src/fetchTwseMargin.mjs'
import fetchTwseT86 from '../src/fetchTwseT86.mjs'
import serveWith from './tools/serveWith.mjs'
import * as fx from './tools/fixtures.mjs'


//對應: 規則帳本 R-DWH-FT-06(翻頁結果逐筆加入既有陣列, 代號比對以Set查詢)
//以工作量(複製之元素數、比對次數)而非耗時斷言, 不受機器負載影響
describe('unit-大量資料之工作量', function() {

    let opt = { maxRetries: 0, useShowLog: false }
    let svr = null
    let handler = null

    before(async function() {
        svr = await serveWith((req, res, path) => handler(path))
    })

    after(async function() {
        await svr.close()
    })

    //watch, 執行期間以替身取代陣列之一個方法並累計工作量
    let watch = async (name, count, fn) => {
        let orig = Array.prototype[name]
        let n = 0
        // eslint-disable-next-line no-extend-native
        Array.prototype[name] = function(...args) {
            n += count(this, args)
            return orig.apply(this, args)
        }
        try {
            let r = await fn()
            return [r, n]
        }
        finally {
            // eslint-disable-next-line no-extend-native
            Array.prototype[name] = orig
        }
    }

    //pageOf, 由路徑取頁碼
    let pageOf = (path) => Number(/[?&](?:page|index1)=(\d+)/.exec(path)?.[1] ?? /\/(\d+)$/.exec(path)?.[1] ?? 1)

    //[名稱, 各頁之回應(n為總頁數), 以n頁呼叫而回傳結果陣列, 每頁筆數]
    let paged = [
        ['fetchCnyes', () => ({ items: { data: [{ newsId: 1, title: 't', publishAt: 1786000000 }, { newsId: 2, title: 'u', publishAt: 1786000000 }] } }),
            (n) => fetchCnyes({ ...opt, url: svr.url('/c'), targetTotal: n * 2, pageLimit: 2, pageDelayMs: 0 })],
        ['fetchMoneydj', () => '<table><tr><td>09:01</td><td><a href="/a">甲</a></td></tr><tr><td>09:02</td><td><a href="/b">乙</a></td></tr></table>',
            (n) => fetchMoneydj({ ...opt, baseUrl: svr.url('/m?index1='), totalPages: n, pageDelayMs: 0 })],
        ['fetchAisixiang', (path) => `<title>甲_爱思想</title><a href="/data/${pageOf(path)}1.html">作者：甲</a><a href="/data/${pageOf(path)}2.html">作者：乙</a><div class="list_page"><a href="?page=1">1</a><a href="?page=40">40</a></div>`,
            async (n) => (await aisixiangTopic({ ...opt, baseUrl: svr.url(''), id: '301', maxPages: n, pageDelayMs: 0 })).items],
    ]

    for (let [name, respond, call] of paged) {

        it(`${name}: 翻頁合併時不重複複製先前各頁之結果, 亦不以引數一次加入整頁`, async function() {
            handler = respond
            let r = []
            for (let n of [5, 20]) {
                //concat之工作量為既有陣列長度
                let [items, copied] = await watch('concat', (self) => (typeof self[0]?.title === 'string' ? self.length : 0), () => call(n))
                r.push([items.length, copied])
            }
            assert.deepEqual(r, [[10, 0], [40, 0]])
            let [, spread] = await watch('push', (self, args) => (args.length > 1 && typeof args[0]?.title === 'string' ? 1 : 0), () => call(5))
            assert.equal(spread, 0)
        })

    }

    it('fetchGuancha: 翻頁合併時不以引數一次加入整頁', async function() {
        handler = (path) => (path.endsWith('/1') ? fx.guanchaListPage1Html : (path.endsWith('/2') ? fx.guanchaListPage2Html : fx.guanchaListEmptyHtml))
        let [t, spread] = await watch('push', (self, args) => (args.length > 1 && typeof args[0]?.title === 'string' ? 1 : 0),
            () => guanchaAuthor({ ...opt, baseUrl: svr.url(''), slug: 'AnSheng', pageDelayMs: 0 }))
        assert.deepEqual([t.items.length, spread], [3, 0])
    })

    //各股票函數以大量代號過濾: [名稱, 函數, 原始回應, 換入各列之函數]
    let codes = Array.from({ length: 1000 }, (v, i) => String(10000 + i))
    let widen = (rows) => codes.map((c) => [c, ...rows[0].slice(1)])
    let withRows = (o, i) => {
        let r = structuredClone(o)
        let t = i === null ? r : r.tables[i]
        t.data = widen(t.data)
        return r
    }
    let stocks = [
        ['fetchTwseMargin', fetchTwseMargin, withRows(fx.twseMargin, 1)],
        ['fetchTwseT86', fetchTwseT86, withRows(fx.twseT86, null)],
        ['fetchTpexStock', fetchTpexStock, withRows(fx.tpexStock, 1)],
        ['fetchTpexMargin', fetchTpexMargin, withRows(fx.tpexMargin, 0)],
        ['fetchTpex3insti', fetchTpex3insti, withRows(fx.tpex3insti, 0)],
    ]

    for (let [name, fn, body] of stocks) {

        it(`${name}: 以代號過濾時不逐列走訪整份代號清單`, async function() {
            handler = () => body
            let call = (vs) => fn('20260807', vs, { ...opt, baseUrl: svr.url('') })
            let [t, scans] = await watch('includes', (self) => (self.length === codes.length ? 1 : 0), () => call(codes))
            assert.equal(scans, 0)
            assert.equal((Array.isArray(t) ? t : t.data).length, codes.length)
            let one = await call(['10999', '0', '010999'])
            assert.equal((Array.isArray(one) ? one : one.data).length, 1)
        })

    }

})
