import assert from 'assert'
import http from 'http'
import fetchRSS from '../src/fetchRSS.mjs'
import serverForTest from './tools/serverForTest.mjs'
import serveWith from './tools/serveWith.mjs'
import encodeBig5 from './tools/encodeBig5.mjs'
import captureLogs from './tools/captureLogs.mjs'


describe('fetchRSS', function() {

    let svr = null

    before(async function() {
        svr = await serverForTest()
    })

    after(async function() {
        if (svr) {
            await svr.close()
        }
    })

    it('非http與https網址拋錯', async function() {
        let r = []
        for (let url of [null, undefined, '', 123, 'abc', 'ftp://a.com/feed.xml']) {
            await fetchRSS(url)
                .then(() => {
                    r.push('resolved')
                })
                .catch((err) => {
                    r.push(err.message)
                })
        }
        let rr = [
            'invalid rssUrl: must be a valid http or https url',
            'invalid rssUrl: must be a valid http or https url',
            'invalid rssUrl: must be a valid http or https url',
            'invalid rssUrl: must be a valid http or https url',
            'invalid rssUrl: must be a valid http or https url',
            'invalid rssUrl: must be a valid http or https url',
        ]
        assert.strict.deepEqual(r, rr)
    })

    it('解析RSS並轉為統一格式, from優先取creator否則退回訂閱源標題', async function() {
        let r = await fetchRSS(svr.url('/rss/feed.xml'), { useShowLog: false })
        let rr = [
            {
                url: 'https://rss.example/1',
                time: '2026-08-07 09:02:03',
                title: 'RSS標題一',
                description: '描述一',
                from: '作者甲',
            },
            {
                url: 'https://rss.example/2',
                time: '2026-08-07 10:03:04',
                title: 'RSS標題二',
                description: '描述二',
                from: '測試訂閱源',
            },
        ]
        assert.strict.deepEqual(r, rr)
    })

    it('項目缺標題、作者、描述與時間, 且訂閱源缺標題者, 各欄為空字串', async function() {
        let sv = await serveWith((req, res) => {
            res.end('<rss version="2.0"><channel><item><link>https://rss.example/1</link></item></channel></rss>')
        })
        try {
            let r = await fetchRSS(sv.url('/feed.xml'), { maxRetries: 0, useShowLog: false })
            assert.strict.deepEqual(r, [{ url: 'https://rss.example/1', time: '', title: '', description: '', from: '' }])
        }
        finally {
            await sv.close()
        }
    })

    it('HTTP 404納入重試範圍, 含初始共執行maxRetries+1次', async function() {
        let c0 = svr.getCount('/status/404')
        await fetchRSS(svr.url('/status/404'), { maxRetries: 2, baseDelayMs: 10, maxDelayMs: 10, useShowLog: false })
            .catch(() => {})
        let r = svr.getCount('/status/404') - c0
        let rr = 3
        assert.strict.deepEqual(r, rr)
    })

    it('內容非XML時reject', async function() {
        let r = null
        await fetchRSS(svr.url('/json/ok'), { maxRetries: 0, useShowLog: false })
            .then(() => {
                r = 'resolved'
            })
            .catch(() => {
                r = 'rejected'
            })
        let rr = 'rejected'
        assert.strict.deepEqual(r, rr)
    })

    it('預設不附content欄, 回傳形狀維持五欄不變', async function() {
        let t = await fetchRSS(svr.url('/rss/feed-content.xml'), { useShowLog: false })
        let r = Object.keys(t[0])
        let rr = ['url', 'time', 'title', 'description', 'from']
        assert.strict.deepEqual(r, rr)
    })

    it('withContent為true時附content欄, 取content:encoded去標籤與實體且顯著長於description', async function() {
        let t = await fetchRSS(svr.url('/rss/feed-content.xml'), { withContent: true, useShowLog: false })
        let r = [
            Object.keys(t[0]),
            t[0].description,
            t[0].content,
            t[0].content.length > t[0].description.length * 4,
            t[0].content.includes('<'),
            t[0].content.includes('bad()'),
        ]
        let rr = [
            ['url', 'time', 'title', 'description', 'from', 'content'],
            '摘要開頭',
            '第一段完整全文，含粗體與&實體。\n第二段 內容，長度遠大於摘要，供斷言withContent顯著長於description。',
            true,
            false,
            false,
        ]
        assert.strict.deepEqual(r, rr)
    })

    it('withContent對無content:encoded之feed(arXiv系)退取content, 全文與description一致', async function() {
        let t = await fetchRSS(svr.url('/rss/feed-desc.xml'), { withContent: true, useShowLog: false })
        let r = [t[0].content, t[0].content === t[0].description]
        let rr = ['arXiv:2608.01234 Announce Type: new Abstract: 這是一段完整摘要，不含HTML標籤，長度足以代表全文內容本體。', true]
        assert.strict.deepEqual(r, rr)
    })

    it('method為curl時走系統curl抓取, 解析結果與fetch相同', async function() {
        let t = await fetchRSS(svr.url('/rss/feed.xml'), { method: 'curl', maxRetries: 0, useShowLog: false })
        let r = [t.length, t[0].title, t[0].from, t[1].from]
        let rr = [2, 'RSS標題一', '作者甲', '測試訂閱源']
        assert.strict.deepEqual(r, rr)
    })

    it('curl模式對極短feed判empty-response而reject, 證明分派確實走curl路徑', async function() {
        //同一網址fetch模式可正常解析(見下一測試), 故此reject即為curl路徑之行為證據
        let r = null
        await fetchRSS(svr.url('/rss/feed-tiny.xml'), { method: 'curl', maxRetries: 0, useShowLog: false })
            .then(() => {
                r = 'resolved'
            })
            .catch((err) => {
                r = err.reason
            })
        let rr = 'empty-response'
        assert.strict.deepEqual(r, rr)
    })

    it('fetch模式對極短feed正常解析為0項, 與curl模式行為對照', async function() {
        let r = await fetchRSS(svr.url('/rss/feed-tiny.xml'), { maxRetries: 0, useShowLog: false })
        let rr = []
        assert.strict.deepEqual(r, rr)
    })

    it('auto模式於curl失敗時退回fetch, 極短feed不reject而回0項', async function() {
        let r = await fetchRSS(svr.url('/rss/feed-tiny.xml'), { method: 'auto', maxRetries: 0, useShowLog: false })
        let rr = []
        assert.strict.deepEqual(r, rr)
    })

    it('公開網址轉址至內網者: curl與auto皆以internal-address拒絕, auto不退回fetch', async function() {
        //以本機代理模擬公開網域回302(不連外); 內網目標之伺服器與全域fetch皆須為0次
        let hits = []
        let inner = http.createServer((req, res) => {
            hits.push('inner')
            res.end('<rss></rss>')
        })
        await new Promise((resolve) => inner.listen(0, '127.0.0.1', resolve))
        let proxy = http.createServer((req, res) => {
            hits.push(`proxy ${req.url}`)
            res.writeHead(302, { location: `http://127.0.0.1:${inner.address().port}/feed.xml` })
            res.end()
        })
        await new Promise((resolve) => proxy.listen(0, '127.0.0.1', resolve))
        let names = ['http_proxy', 'HTTP_PROXY', 'https_proxy', 'HTTPS_PROXY', 'all_proxy', 'ALL_PROXY', 'no_proxy', 'NO_PROXY']
        let env0 = names.map((k) => [k, process.env[k]])
        let fetch0 = globalThis.fetch
        let r = []
        try {
            for (let k of names) {
                delete process.env[k]
            }
            process.env.http_proxy = `http://127.0.0.1:${proxy.address().port}`
            process.env.no_proxy = '127.0.0.1'
            globalThis.fetch = async () => {
                hits.push('fetch')
                return new Response('<rss version="2.0"><channel><title>t</title></channel></rss>')
            }
            for (let method of ['curl', 'auto']) {
                await fetchRSS('http://feed.invalid/rss', { method, maxRetries: 0, useShowLog: false })
                    .then(() => {
                        r.push('resolved')
                    })
                    .catch((err) => {
                        r.push(err.reason)
                    })
            }
        }
        finally {
            globalThis.fetch = fetch0
            for (let [k, v] of env0) {
                if (v === undefined) {
                    delete process.env[k]
                }
                else {
                    process.env[k] = v
                }
            }
            inner.close()
            proxy.close()
        }
        assert.strict.deepEqual(r, ['internal-address', 'internal-address'])
        assert.strict.deepEqual(hits, ['proxy http://feed.invalid/rss', 'proxy http://feed.invalid/rss'])
    })

    describe('訂閱源之編碼(method為fetch)', function() {

        //feed, 以指定之宣告與「標題」位元組組成RSS
        let feed = (decl, title) => Buffer.concat([
            Buffer.from(`${decl}<rss version="2.0"><channel><title>`, 'latin1'), title,
            Buffer.from('</title><item><title>'), title,
            Buffer.from('</title><link>http://a.example/1</link></item></channel></rss>'),
        ])
        let decl = (label) => `<?xml version="1.0" encoding="${label}"?>`
        let GBK = Buffer.from([0xD6, 0xD0, 0xCE, 0xC4])
        let SJIS = Buffer.from([0x93, 0xFA, 0x96, 0x7B])

        //utf16, 帶BOM之UTF-16
        let utf16 = (text, isBig) => {
            let b = Buffer.from(`\uFEFF${text}`, 'utf16le')
            return isBig ? b.swap16() : b
        }

        //get, 由本機伺服器回應指定內容與標頭後抓取, 回傳[各篇標題與來源, 提示]
        let get = async (body, contentType, opt = {}) => {
            let sv = await serveWith((req, res) => {
                res.writeHead(200, contentType ? { 'Content-Type': contentType } : {})
                res.end(body)
            })
            try {
                let msgs = []
                let t = await fetchRSS(sv.url('/feed.xml'), { maxRetries: 0, useShowLog: false, funLog: (m) => msgs.push(m), ...opt })
                return [t.map((v) => [v.title, v.from]), msgs]
            }
            finally {
                await sv.close()
            }
        }

        //[說明, 內容, Content-Type, 標題]
        let cases = [
            ['GBK, 標頭與宣告皆標示', feed(decl('GBK'), GBK), 'application/xml; charset=GBK', '中文'],
            ['GBK, 只有宣告', feed(decl('gb2312'), GBK), 'application/xml', '中文'],
            ['Big5, 只有標頭', feed('<?xml version="1.0"?>', encodeBig5('標題')), 'text/xml; charset=big5', '標題'],
            ['Shift_JIS, 只有宣告且無Content-Type', feed(decl('Shift_JIS'), SJIS), '', '日本'],
            ['UTF-16LE帶BOM', utf16(feed(decl('UTF-16'), Buffer.from('標題')).toString('utf8'), false), 'application/xml', '標題'],
            ['UTF-16BE帶BOM', utf16(feed(decl('UTF-16'), Buffer.from('標題')).toString('utf8'), true), 'application/xml; charset=utf-8', '標題'],
            ['標頭與宣告不一致時以標頭為準', feed(decl('UTF-8'), GBK), 'text/xml; charset=gbk', '中文'],
            ['已為UTF-8而宣告為其他編碼者, 剖析器不再轉一次', feed(decl('GBK'), Buffer.from('標題')), 'text/xml; charset=utf-8', '標題'],
            ['皆未標示者為UTF-8', feed('', Buffer.from('標題')), 'application/xml', '標題'],
        ]

        for (let [title, body, contentType, rr] of cases) {
            it(title, async function() {
                assert.strict.deepEqual(await get(body, contentType, { debug: true }), [[[rr, rr]], []])
            })
        }

        it('標籤無法辨認者以UTF-8處理, opt.debug為true時提示固定詞彙而不含該標籤, 輸出函數拋錯者不影響結果', async function() {
            let body = feed(decl('x-secret'), Buffer.from('標題'))
            let msg = '[w-dwdata-hub fetchRSS] unknown charset in response, using utf-8'
            assert.strict.deepEqual(await get(body, '', { debug: true }), [[['標題', '標題']], [msg]])
            assert.strict.deepEqual(await get(body, '', {}), [[['標題', '標題']], []])
            let n = 0
            let t = await captureLogs(() => get(body, '', {
                debug: true,
                funLog: () => {
                    n++
                    throw new Error('log-x')
                },
            }))
            assert.strict.deepEqual([t.error, t.value[0], n], [null, [['標題', '標題']], 1])
            let infos = []
            await get(body, '', { debug: true, funLog: (m, info) => infos.push(info) })
            assert.strict.deepEqual(infos, [{ fn: 'w-dwdata-hub fetchRSS', reason: 'unknown', key: 'charset' }])
            let t2 = await captureLogs(() => get(body, '', { debug: true, funLog: undefined }))
            assert.strict.deepEqual([t2.error, t2.lines], [null, [msg]])
            let t3 = await captureLogs(() => get(body, '', { debug: true, funLog: () => Promise.reject(new Error('log-y')) }))
            assert.strict.deepEqual([t3.error, t3.unhandled], [null, []])
        })

        it('method為auto而退回fetch者亦依編碼解碼', async function() {
            //小於100字元之內容使curl路徑判為空回應而退回fetch
            let body = Buffer.concat([Buffer.from('<rss version="2"><channel><item><title>'), GBK, Buffer.from('</title></item></channel></rss>')])
            assert.ok(body.length < 100)
            let [t] = await get(body, 'text/xml; charset=gbk', { method: 'auto' })
            assert.strict.deepEqual(t.map((v) => v[0]), ['中文'])
        })

    })

    it('method非法值一律退回預設fetch行為', async function() {
        let r = []
        for (let method of ['FETCH', 'wget', 123, null, {}]) {
            let t = await fetchRSS(svr.url('/rss/feed.xml'), { method, useShowLog: false })
            r.push(t.length)
        }
        let rr = [2, 2, 2, 2, 2]
        assert.strict.deepEqual(r, rr)
    })

})
