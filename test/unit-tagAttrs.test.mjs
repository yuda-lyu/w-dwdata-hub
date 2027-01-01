import assert from 'assert/strict'
import http from 'http'
import buildTagRe from '../src/buildTagRe.mjs'
import extractTitle from '../src/extractTitle.mjs'
import { fetchArticle as aisixiangArticle, fetchAuthorArticles, fetchTopicsList } from '../src/fetchAisixiang.mjs'
import { fetchArticle as guanchaArticle, isHomepageHtml, parseAuthorIndex } from '../src/fetchGuancha.mjs'
import { aisixiangAuthorHtml, aisixiangZhuantiListHtml, guanchaHomeHtml, guanchaArticleHtml } from './tools/fixtures.mjs'
import offlineFetch from './tools/offlineFetch.mjs'


//對應: 規則帳本 R-DWH-IN-04(標籤比對之單一實作 buildTagRe、標題抽取之單一實作 extractTitle)


//withAttr, 將頁面內指定標籤之開頭標籤一律改為帶屬性、尾隨空白或換行之寫法
let withAttr = (html, name, attr) => html.replaceAll(`<${name}>`, `<${name}${attr}>`)
let attrs = [' data-rh="true"', ' ', '\n  class="x"\n']


describe('標籤可帶屬性或空白', function() {

    it('buildTagRe: 帶屬性、尾隨空白與換行者皆命中, 名稱相近之標籤不誤中', function() {
        let re = buildTagRe('title', '([\\s\\S]*?)', 'i')
        let ok = ['<title>甲</title>', '<title data-rh="true">甲</title>', '<title >甲</title>', '<title\nid="a">甲</title>', '<TITLE lang="zh">甲</TITLE>', '<title>甲</title >']
        assert.deepEqual(ok.map((s) => s.match(re)[1]), ok.map(() => '甲'))
        assert.deepEqual(['<titlebar>甲</titlebar>', '<title-x>甲</title-x>', '<subtitle>甲</subtitle>'].map((s) => s.match(re)), [null, null, null])
    })

    it('extractTitle: 解碼並去首尾空白; 無title標籤回傳null', function() {
        assert.equal(extractTitle('<title data-rh="true">\n A &amp; B </title>'), 'A & B')
        assert.equal(extractTitle('<head></head>'), null)
    })

    it('extractTitle: 略過註解、script、style與svg內之title; 標題為空者回null', function() {
        let fakes = ['<!-- <title>假</title> -->', '<script>var s = "<title>假</title>"</script>', '<style>/* <title>假</title> */</style>', '<svg><title>假</title></svg>']
        assert.deepEqual(fakes.map((s) => extractTitle(`<head>${s}<title>真</title></head>`)), ['真', '真', '真', '真'])
        assert.deepEqual(['<title></title>', '<title> \n </title>'].map((s) => extractTitle(s)), [null, null])
    })

    it('fetchAisixiang.fetchAuthorArticles: h3帶屬性時文章仍歸於其分類', async function() {
        let base = null
        for (let attr of ['', ...attrs]) {
            let of = offlineFetch(() => new Response(withAttr(aisixiangAuthorHtml, 'h3', attr), { status: 200 }))
            try {
                let t = await fetchAuthorArticles({ slug: 'gezhaoguang', baseUrl: 'http://127.0.0.1:1', maxRetries: 0, useShowLog: false })
                base = base || t.items
                assert.deepEqual(t.items.map((v) => v.category), ['论文', '论文', '时评'], JSON.stringify(attr))
                assert.deepEqual(t.items, base, JSON.stringify(attr))
            }
            finally {
                of.restore()
            }
        }
    })

    it('fetchAisixiang.fetchTopicsList: h3帶屬性時三區塊之主題與分類不變', async function() {
        for (let attr of ['', ...attrs]) {
            let of = offlineFetch(() => new Response(withAttr(aisixiangZhuantiListHtml, 'h3', attr), { status: 200 }))
            try {
                let ts = await fetchTopicsList({ baseUrl: 'http://127.0.0.1:1', maxRetries: 0, useShowLog: false })
                assert.deepEqual(ts.map((v) => `${v.id}${v.category}`), ['301学科', '302学科', '401事件', '501人物'], JSON.stringify(attr))
            }
            finally {
                of.restore()
            }
        }
    })

    it('fetchAisixiang.fetchArticle: title帶屬性時取得標題; 無title標籤者回status為error並帶既有訊息', async function() {
        let run = async (head) => {
            let of = offlineFetch(() => new Response(`<html><head>${head}</head><body><div class="article-content"><p>內文</p></div></body></html>`, { status: 200 }))
            try {
                return await aisixiangArticle({ url: 'http://127.0.0.1:1/data/1.html', maxRetries: 0, useShowLog: false })
            }
            finally {
                of.restore()
            }
        }
        for (let attr of attrs) {
            assert.equal((await run(`<title${attr}>甲_爱思想</title>`)).title, '甲', JSON.stringify(attr))
        }
        let t = await run('')
        assert.deepEqual([t.status, t.error], ['error', '解析失敗：title=false, content=true'])
    })

    it('fetchGuancha: dt帶屬性時首頁辨識與作者索引不變', function() {
        let n = parseAuthorIndex(guanchaHomeHtml)
        assert.ok(n.length > 0, '前提: 索引內有作者')
        for (let attr of attrs) {
            let h = withAttr(guanchaHomeHtml, 'dt', attr)
            assert.notEqual(h, guanchaHomeHtml, '前提: 頁面內有dt標籤')
            assert.equal(isHomepageHtml(h), true, JSON.stringify(attr))
            assert.deepEqual(parseAuthorIndex(h), n, JSON.stringify(attr))
        }
    })

    it('fetchGuancha.fetchArticle: title帶屬性時取得標題; 有正文而無title標籤者回傳title-not-found, 不以空標題視為成功', async function() {
        let html = ''
        let svr = http.createServer((req, res) => {
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
            res.end(html)
        })
        await new Promise((resolve) => svr.listen(0, '127.0.0.1', resolve))
        let baseUrl = `http://127.0.0.1:${svr.address().port}`
        let run = (h) => {
            html = h
            return guanchaArticle({ url: `${baseUrl}/AnSheng/2026_08_07_800001.shtml`, baseUrl, maxRetries: 0, useShowLog: false })
        }
        try {
            let t0 = await run(guanchaArticleHtml)
            assert.equal(t0.status, 'success', '前提')
            assert.ok(t0.title.length > 0, '前提')
            for (let attr of attrs) {
                let t = await run(withAttr(guanchaArticleHtml, 'title', attr))
                assert.deepEqual([t.status, t.title], ['success', t0.title], JSON.stringify(attr))
            }
            let t = await run(guanchaArticleHtml.replace(/<title>[\s\S]*?<\/title>/, ''))
            assert.deepEqual([t.status, t.error, t.message], ['error', 'title-not-found', '頁面有正文但找不到標題（可能為網站改版）。'])
        }
        finally {
            svr.closeAllConnections()
            await new Promise((resolve) => svr.close(resolve))
        }
    })

})
