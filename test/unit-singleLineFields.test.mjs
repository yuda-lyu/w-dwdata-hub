import assert from 'assert/strict'
import extractTitle from '../src/extractTitle.mjs'
import { fetchArticle as aisixiangArticle, fetchAuthorArticles as aisixiangAuthor, fetchAuthorsList, fetchTopicsList, fetchTopicArticles, fetchTitleArticles } from '../src/fetchAisixiang.mjs'
import { fetchArticle as guanchaArticle, parseAuthorIndex, parseListPage } from '../src/fetchGuancha.mjs'
import fetchAiNewsAggregator from '../src/fetchAiNewsAggregator.mjs'
import fetchCnyes from '../src/fetchCnyes.mjs'
import fetchHackerNews from '../src/fetchHackerNews.mjs'
import fetchMoneydj from '../src/fetchMoneydj.mjs'
import fetchRSS from '../src/fetchRSS.mjs'
import fetchStatementdog from '../src/fetchStatementdog.mjs'
import offlineFetch from './tools/offlineFetch.mjs'
import serveWith from './tools/serveWith.mjs'
import * as fx from './tools/fixtures.mjs'


//對應: README〈Text fields〉標題、作者、分類、日期與來源等欄位皆為單行, 日期與時間之間固定一個空白;
//標題結尾之站名須有分隔符才去除, 標題恰為站名者維持原文
describe('unit-輸出欄位為單行與標題去站名', function() {

    let opt = { maxRetries: 0, useShowLog: false }

    //BASE, 替身回應者之網址, 不連線
    let BASE = 'http://127.0.0.1:1'

    //withFetch, 以固定回應取代fetch後執行
    let withFetch = async (respond, fn) => {
        let of = offlineFetch((u) => new Response(respond(u), { status: 200 }))
        try {
            return await fn()
        }
        finally {
            of.restore()
        }
    }

    //fold, 於各文字第二字之後插入折行與縮排
    let fold = (html, words) => {
        let r = html
        for (let w of words) {
            assert.ok(r.includes(w), `前提: 頁面內有「${w}」`)
            r = r.replaceAll(w, `${w.slice(0, 2)}\n    ${w.slice(2)}`)
        }
        return r
    }

    //spaced, 預期值: 折行處為一個空白
    let spaced = (w) => `${w.slice(0, 2)} ${w.slice(2)}`

    it('extractTitle: 標題內之折行收為一個空白', function() {
        assert.equal(extractTitle('<title>\n甲乙\n    丙&#10;丁\n</title>'), '甲乙 丙 丁')
    })

    it('fetchAisixiang: 作者、分類、主題與文章標題內之折行收為一個空白', async function() {
        let o = { ...opt, baseUrl: BASE, pageDelayMs: 0, maxPages: 1 }
        let authors = await withFetch(() => fold(fx.aisixiangThinktankHtml, ['葛兆光']), () => fetchAuthorsList(o))
        assert.equal(authors[0].name, spaced('葛兆光'))

        let html = fold(fx.aisixiangAuthorHtml, ['中国思想史']).replace('<h3>论文</h3>', '<h3>论\n文</h3>')
        let t = await withFetch(() => html, () => aisixiangAuthor({ ...o, slug: 'gezhaoguang' }))
        assert.deepEqual(t.items.slice(0, 2).map((v) => [v.category, v.title]), [['论 文', '禅宗与中国文化'], ['论 文', spaced('中国思想史')]])

        let topics = await withFetch(() => fold(fx.aisixiangZhuantiListHtml, ['大数据']), () => fetchTopicsList(o))
        assert.equal(topics[0].name, spaced('大数据'))

        let zt = await withFetch(() => fold(fx.aisixiangZhuantiPage1Html, ['大数据与治理', '作者一']), () => fetchTopicArticles({ ...o, id: '301' }))
        assert.deepEqual([zt.items[0].author, zt.items[0].title], [spaced('作者一'), spaced('大数据与治理')])

        let s = await withFetch(() => fold(fx.aisixiangSearchHitHtml, ['老庄之道', '老庄新解', '作者甲']), () => fetchTitleArticles('老庄', o))
        assert.deepEqual(s.items.map((v) => [v.author, v.title]), [[spaced('作者甲'), spaced('老庄之道')], ['', spaced('老庄新解')]])
    })

    it('fetchAisixiang.fetchTitleArticles: 以全形冒號拆出作者與標題, 作者僅一字者照拆, 冒號在開頭者不拆', async function() {
        let list = ['甲：標題一', '：標題二', '標題三', '作者乙：標題四：副題'].map((v, i) => `<a href="/data/${i + 1}.html" title="${v}">x</a>`)
        let s = await withFetch(() => `<div class="search_list">${list.join('')}</div>`, () => fetchTitleArticles('標題', { ...opt, baseUrl: BASE, pageDelayMs: 0, maxPages: 1 }))
        assert.deepEqual(s.items.map((v) => [v.author, v.title]), [['甲', '標題一'], ['', '：標題二'], ['', '標題三'], ['作者乙', '標題四：副題']])
    })

    it('fetchGuancha: 作者索引與文章清單之折行收為一個空白, 其餘欄位不受折行影響', function() {
        assert.deepEqual(parseAuthorIndex(fold(fx.guanchaHomeHtml, ['白彤东'])).find((v) => v.slug === 'BaiTong').name, spaced('白彤东'))
        let flat = parseListPage(fx.guanchaListPage1Html, BASE)
        let html = fold(fx.guanchaListPage1Html, ['觀察者網標題一', '觀察者網標題二']).replaceAll('<a href', '<a\nhref').replaceAll('.shtml" title', '.shtml"\ntitle')
        assert.deepEqual(parseListPage(html, BASE), flat.map((v) => ({ ...v, title: spaced(v.title) })))
        let inner = parseListPage(fold(fx.guanchaListDotHtml, ['標題甲']), BASE)
        assert.equal(inner[0].title, spaced('標題甲'))
    })

    it('fetchGuancha: 文章清單之標題以title屬性優先於連結文字, 只有其一者取有值者, 皆無者略過', function() {
        let html = [[' title="屬性一"', '文字一'], [' title="屬性二"', ''], ['', '文字三'], ['', '']]
            .map(([attr, text], i) => `<a href="/BaiTong/2026_08_07_${i + 1}.shtml"${attr}>${text}</a>`).join('')
        assert.deepEqual(parseListPage(html, BASE), ['屬性一', '屬性二', '文字三'].map((title, i) => ({ url: `${BASE}/BaiTong/2026_08_07_${i + 1}.shtml`, title, slug: 'BaiTong' })))
    })

    it('fetchGuancha.fetchArticle: 標題、作者與發布時間皆為單行, 日期與時間之間固定一個空白', async function() {
        let html = '<html><head><title>標題\n 二_观察者网</title></head><body><div class="time"><span>2026-08-07\n    12:00:00</span></div>' +
            `<div class="content all-txt"><p>【文/观察者网\n王五】${'內文'.repeat(80)}</p></div></body></html>`
        let svr = await serveWith(() => html)
        try {
            let t = await guanchaArticle({ ...opt, url: svr.url('/a/2026_08_07_1.shtml'), baseUrl: svr.url('') })
            assert.deepEqual([t.title, t.author, t.published], ['標題 二', '文/观察者网 王五', '2026-08-07 12:00:00'])
        }
        finally {
            await svr.close()
        }
    })

    it('fetchMoneydj: 時間與標題(取自title屬性或連結文字)皆為單行', async function() {
        let html = '<table><tr><td>08/07\n    09:02</td><td><a href="/a" title="標\n題一">連結</a></td></tr>' +
            '<tr><td>昨  23:59</td><td><a href="/b">標\n    題二</a></td></tr></table>'
        let r = await withFetch(() => html, () => fetchMoneydj({ ...opt, baseUrl: `${BASE}/?i=`, totalPages: 1, pageDelayMs: 0 }))
        assert.deepEqual(r.map((v) => [v.time, v.title]), [['08/07 09:02', '標 題一'], ['昨 23:59', '標 題二']])
    })

    it('fetchStatementdog: 時間與標題皆為單行', async function() {
        let html = fold(fx.statementdogHtml, ['財報狗標題一']).replace('2026-08-07', '2026-08-07\n    09:02')
        let r = await withFetch(() => html, () => fetchStatementdog({ ...opt, url: `${BASE}/` }))
        assert.deepEqual([r[0].title, r[0].time], [spaced('財報狗標題一'), '2026-08-07 09:02'])
    })

    it('fetchRSS: 標題與來源(取自creator或訂閱源標題)皆為單行', async function() {
        let html = fold(fx.rssXml, ['RSS標題一', '作者甲', '測試訂閱源'])
        let r = await withFetch(() => html, () => fetchRSS(`${BASE}/feed.xml`, opt))
        assert.deepEqual(r.map((v) => [v.title, v.from]), [[spaced('RSS標題一'), spaced('作者甲')], ['RSS標題二', spaced('測試訂閱源')]])
    })

    it('fetchCnyes、fetchHackerNews、fetchAiNewsAggregator: JSON內之標題與來源亦為單行, 缺標題者為空字串', async function() {
        let cnyes = JSON.stringify({ items: { data: [{ newsId: 1, publishAt: 1754550000, title: '鉅亨\n  標題' }, { newsId: 2, publishAt: 1754550000, title: null }, { newsId: 3, publishAt: 1754550000 }] } })
        let r = await withFetch(() => cnyes, () => fetchCnyes({ ...opt, url: `${BASE}/api`, targetTotal: 3, pageLimit: 3, pageDelayMs: 0 }))
        assert.deepEqual(r.map((v) => v.title), ['鉅亨 標題', '', ''])

        let titles = { 7: 'HN\r\n標題', 8: null }
        let story = (id) => JSON.stringify({ id, type: 'story', time: 1754550000, title: titles[id], url: `https://example.com/${id}` })
        let h = await withFetch((u) => (u.includes('/item/') ? story(Number(/item\/(\d+)/.exec(u)[1])) : '[7,8,9]'), () => fetchHackerNews(3, { ...opt, apiBase: BASE }))
        assert.deepEqual(h.map((v) => v.title), ['HN 標題', '', ''])

        let ai = JSON.stringify({ items: [{ url: 'https://example.com/', published_at: '2026-08-07T00:00:00Z', title: 'AI\n標題', source: '來源\n  甲' }, { title: null, source: null }, {}] })
        let a = await withFetch(() => ai, () => fetchAiNewsAggregator({ ...opt, url: `${BASE}/` }))
        assert.deepEqual(a.map((v) => [v.title, v.from]), [['AI 標題', '來源 甲'], ['', ''], ['', '']])
    })

    it('fetchAisixiang.fetchArticle: 標題結尾之站名須有分隔符才去除', async function() {
        let run = async (title) => {
            let html = `<html><head><title>${title}</title></head><body><div class="article-content"><p>內文</p></div></body></html>`
            return (await withFetch(() => html, () => aisixiangArticle({ ...opt, url: `${BASE}/data/1.html` }))).title
        }
        let r = []
        for (let v of ['甲_爱思想', '甲 - 愛思想', '甲｜爱思想', '甲 爱思想 ', '关于爱思想', '爱思想', '_爱思想']) {
            r.push(await run(v))
        }
        assert.deepEqual(r, ['甲', '甲', '甲', '甲', '关于爱思想', '爱思想', '_爱思想'])
    })

    it('fetchGuancha.fetchArticle: 標題結尾之站名須有分隔符才去除', async function() {
        //標題恰為站名者為文章不存在時轉到之首頁, 照既有規則回article-not-found
        let title = ''
        let svr = await serveWith(() => `<html><head><title>${title}</title></head><body><div class="content all-txt"><p>${'內文'.repeat(80)}</p></div></body></html>`)
        let r = []
        try {
            for (title of ['甲_观察者网', '甲 - 觀察者網', '甲｜观察者网', '我看观察者网', '观察者网', '_观察者网']) {
                let t = await guanchaArticle({ ...opt, url: svr.url('/a/1.shtml'), baseUrl: svr.url('') })
                r.push(t.title || t.error)
            }
        }
        finally {
            await svr.close()
        }
        assert.deepEqual(r, ['甲', '甲', '甲', '我看观察者网', 'article-not-found', '_观察者网'])
    })

})
