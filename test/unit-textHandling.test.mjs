import assert from 'assert'
import decodeEntities from '../src/decodeEntities.mjs'
import htmlToMarkdown from '../src/htmlToMarkdown.mjs'
import stripHtml from '../src/stripHtml.mjs'
import parseIntComma from '../src/parseIntComma.mjs'
import { parseNum } from '../src/fetchTaifex.mjs'
import { fetchArticle as aisixiangArticle } from '../src/fetchAisixiang.mjs'
import { fetchArticle as guanchaArticle } from '../src/fetchGuancha.mjs'
import serverForTest from './tools/serverForTest.mjs'
import offlineFetch from './tools/offlineFetch.mjs'


//對應: 盤查F-DH-4、F-DH-5(DH-7實體解碼改用htmlDecode, 單趟、完整實體表、超界碼點得U+FFFD)、
//F-DH-12(YAML frontmatter轉義)、F-DH-14(DH-15、DH-16數值字串判定)


describe('unit-textHandling', function() {

    let svr = null

    before(async function() {
        svr = await serverForTest()
    })

    after(async function() {
        if (svr) {
            await svr.close()
        }
    })

    describe('decodeEntities', function() {

        it('超界、代理區與0之數值實體得U+FFFD而不拋錯', function() {
            let r = ['a&#99999999;b', 'a&#x110000;b', 'a&#0;b', 'a&#xD800;b'].map(decodeEntities)
            let rr = ['a�b', 'a�b', 'a�b', 'a�b']
            assert.strict.deepEqual(r, rr)
        })

        it('只解一趟, 逸出後之實體字面保留', function() {
            let r = ['&amp;#60;', '&amp;lt;', '&#38;amp;', '&amp;amp;'].map(decodeEntities)
            let rr = ['&#60;', '&lt;', '&amp;', '&amp;']
            assert.strict.deepEqual(r, rr)
        })

        it('完整實體表: eacute、copy、彎引號等', function() {
            let r = decodeEntities('caf&eacute; &copy; &ldquo;q&rdquo; &lsquo;s&rsquo; &Alpha;&rarr;')
            let rr = 'café © “q” ‘s’ Α→'
            assert.strict.deepEqual(r, rr)
        })

        it('未以分號結尾之字串保留原樣(網址之查詢參數不被改寫)', function() {
            let r = ['http://x/p?a=1&reg=2&copy=3&lt=4', '&amp 無分號', 'a &ampfoo; b'].map(decodeEntities)
            let rr = ['http://x/p?a=1&reg=2&copy=3&lt=4', '&amp 無分號', 'a &ampfoo; b']
            assert.strict.deepEqual(r, rr)
        })

        it('htmlToMarkdown與stripHtml之解碼同上: 超界不拋錯、單趟', function() {
            let r = [
                htmlToMarkdown('<p>a&#99999999;b</p><p><a href="/s?a=1&amp;b=2">l</a></p>'),
                stripHtml('<p>&amp;#60;</p>'),
            ]
            let rr = ['a�b\n\n[l](/s?a=1&b=2)', '&#60;']
            assert.strict.deepEqual(r, rr)
        })

    })

    describe('parseIntComma與parseNum', function() {

        it('parseIntComma: 非十進位整數寫法者得0', function() {
            let r = ['12abc', '0x10', '0b11', 'Infinity', '12.5', '1,500.5', '9007199254740993', ' '].map(parseIntComma)
            let rr = [0, 0, 0, 0, 0, 0, 0, 0]
            assert.strict.deepEqual(r, rr)
        })

        it('parseIntComma: 有效整數字串照常轉換, 負零得0', function() {
            let r = ['1,234,567', '-1,500', '+5', ' 12 ', '12.0', '1e3', '-0'].map(parseIntComma)
            let rr = [1234567, -1500, 5, 12, 12, 1000, 0]
            assert.strict.deepEqual(r, rr)
            assert.ok(Object.is(r[6], 0), '負零須正規化為0')
        })

        it('parseNum: 非字串與非十進位寫法得null, 不拋TypeError', function() {
            let r = [123, {}, [], true, '0x10', '0b11', 'Infinity', '-Infinity', ' ', '12abc'].map(parseNum)
            let rr = Array(10).fill(null)
            assert.strict.deepEqual(r, rr)
        })

        it('parseNum: 有效數值字串照常轉換, 缺值得null', function() {
            let r = ['42,000.00', '-3.45', '1e3', ' 12 ', '+5', '0', '-', '', null, undefined, 'N/A'].map(parseNum)
            let rr = [42000, -3.45, 1000, 12, 5, 0, null, null, null, null, null]
            assert.strict.deepEqual(r, rr)
        })

    })

    describe('YAML frontmatter轉義', function() {

        //front, 取出frontmatter之各列
        let front = (md) => md.split('---\n')[1].split('\n')

        it('fetchAisixiang: title與source之雙引號與反斜線轉義, 換行併為空格', async function() {
            let html = '<html><head><title>甲"乙\\丙: 丁\n戊_爱思想</title></head><body><div class="article-content"><p>內文</p></div></body></html>'
            let url = 'http://127.0.0.1:1/data/1.html?x="a'
            let of = offlineFetch(() => new Response(html, { status: 200 }))
            let t = null
            try {
                t = await aisixiangArticle({ url, maxRetries: 0, useShowLog: false })
            }
            finally {
                of.restore()
            }
            let ls = front(t.markdown)
            let r = [ls[0], ls[1], t.title]
            let rr = ['title: "甲\\"乙\\\\丙: 丁 戊"', 'source: "http://127.0.0.1:1/data/1.html?x=\\"a"', '甲"乙\\丙: 丁\n戊']
            assert.strict.deepEqual(r, rr)
        })

        it('fetchGuancha: title、author與source轉義', async function() {
            let url = svr.url('/AnSheng/2026_08_07_800002.shtml?q="z')
            let t = await guanchaArticle({ url, baseUrl: svr.url(''), maxRetries: 0, useShowLog: false })
            let ls = front(t.markdown)
            let r = [ls[0], ls[1], ls[2], ls[3]]
            let rr = [
                'title: "甲\\"乙\\\\丙: 丁"',
                `source: "${url.replace(/"/g, '\\"')}"`,
                'author: "王\\"五\\\\"',
                'published: "2026-08-07 12:00:00"', //時間字串內之換行併為空格
            ]
            assert.strict.deepEqual(r, rr)
        })

    })

})
