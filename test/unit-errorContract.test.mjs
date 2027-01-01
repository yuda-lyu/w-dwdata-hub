import assert from 'assert/strict'
import * as ax from '../src/fetchAisixiang.mjs'
import * as gc from '../src/fetchGuancha.mjs'
import serveWith from './tools/serveWith.mjs'
import captureLogs from './tools/captureLogs.mjs'
import spyTimers from './tools/spyTimers.mjs'


//對應: README〈Error contract〉(抓取或解析失敗回{status:'error'}, 查無資料回success且count為0)、〈Failed pages of fetchGuancha〉
//頁面片段依兩站實際頁面之結構縮寫(標籤與class名稱照原頁, 內容為虛構)


//curl對小於100字元之回應判為empty-response, 故各頁補長
let pad = `<p>${'補長'.repeat(60)}</p>`

//愛思想
let axAuthors = '<a href="/thinktank/zhangsan.html">张三</a>'
let axTopics = '<h3>学科关键词</h3><a href="/zhuanti/301.html">[大数据]</a>'
let axAuthorBox = (s) => `<div class="thinktank-author-avatar"></div><div class="thinktank-author-description-box"></div>${s}`
let axSearch = (s) => `<div class="search_list">${s}</div>`
let axTips = '<div class="tips"><h2>大数据</h2></div>'

//觀察者網
let gcHome = `${pad}${['A', 'B', 'C', 'D', 'E'].map((v) => `<dl><dt>${v}</dt><dd><a href="/author/${v}San">${v}三</a></dd></dl>`).join('')}`
let gcHomeNoAuthor = gcHome.replace(/\/author\//g, '/index/')
let gcList = (s) => `<ul class="column-list fix" data-total="300" data-page="1">${s}</ul>${pad}`
let gcItem = (n) => `<li><a href="/xx/2026_08_07_${n}.shtml" title="t${n}">t${n}</a></li>`


//status, 供處理函數回指定狀態碼
let status = (code) => (res) => {
    res.writeHead(code)
    res.end('x')
}


describe('unit-fetchAisixiang與fetchGuancha之錯誤契約', function() {

    let svr = null
    let routes = {}
    let axOpt = null
    let gcOpt = null

    before(async function() {
        svr = await serveWith((req, res, path) => {
            let p = path.split('?')[0]
            let r = path in routes ? routes[path] : routes[p]
            if (r === undefined) {
                r = status(404)
            }
            return typeof r === 'function' ? r(res) : r
        })
        axOpt = { baseUrl: svr.url(''), maxRetries: 0, pageDelayMs: 0, useShowLog: false }
        gcOpt = { ...axOpt }
    })

    after(async function() {
        await svr.close()
    })

    beforeEach(function() {
        routes = {}
    })

    //pick, 去除每次不同之fetched_at並確認其為ISO時刻
    let pick = (t) => {
        let { fetched_at, ...r } = t
        assert.match(fetched_at, /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/)
        return r
    }

    describe('fetchAisixiang', function() {

        let calls = {
            authors: (o) => ax.fetchAuthorsList({ ...axOpt, ...o }),
            topics: (o) => ax.fetchTopicsList({ ...axOpt, ...o }),
            authorByName: (o) => ax.fetchAuthorArticles({ ...axOpt, name: '张三', ...o }),
            authorBySlug: (o) => ax.fetchAuthorArticles({ ...axOpt, slug: 'zhangsan', ...o }),
            keyword: (o) => ax.fetchKeywordArticles('k', { ...axOpt, ...o }),
            title: (o) => ax.fetchTitleArticles('k', { ...axOpt, ...o }),
            topicByName: (o) => ax.fetchTopicArticles({ ...axOpt, keyword: '大数据', ...o }),
            topicById: (o) => ax.fetchTopicArticles({ ...axOpt, id: '301', ...o }),
            article: (o) => ax.fetchArticle({ ...axOpt, aid: '1', ...o }),
        }

        let resolvedOf = {
            authorBySlug: () => ({ slug: 'zhangsan', url: svr.url('/thinktank/zhangsan.html') }),
            keyword: () => ({ search_url: svr.url('/data/search?searchfield=keywords&keywords=k&page=1') }),
            title: () => ({ search_url: svr.url('/data/search?searchfield=title&keywords=k&page=1') }),
            topicById: () => ({ id: '301', url: svr.url('/zhuanti/301.html') }),
        }

        let infoOf = (k) => ({
            authors: () => ({ mode: 'authors' }),
            topics: () => ({ mode: 'topics' }),
            authorByName: () => ({ mode: 'author', query: '张三' }),
            authorBySlug: () => ({ mode: 'author', query: 'zhangsan', resolved: resolvedOf.authorBySlug() }),
            keyword: () => ({ mode: 'keyword', query: 'k', resolved: resolvedOf.keyword() }),
            title: () => ({ mode: 'title', query: 'k', resolved: resolvedOf.title() }),
            topicByName: () => ({ mode: 'topic', query: '大数据' }),
            topicById: () => ({ mode: 'topic', query: '301', resolved: resolvedOf.topicById() }),
            article: () => ({ mode: 'fetch', url: svr.url('/data/1.html') }),
        })[k]()

        it('各公開函數於抓取失敗時一律回status為error, 不reject', async function() {
            for (let k of Object.keys(calls)) {
                assert.deepEqual(pick(await calls[k]()), { status: 'error', site: 'aisixiang', ...infoOf(k), statusCode: 404, error: 'HTTP 404 Not Found' }, k)
            }
        })

        it('頁面缺必要結構(站方對不存在之作者與主題回HTTP 200與空白內容)時回status為error且reason為structure-mismatch', async function() {
            for (let html of ['', '<html><body><p>維護中</p><a href="/data/9.html" title="側邊">x</a></body></html>']) {
                routes = { '/thinktank/': html, '/zhuanti/': html, '/thinktank/zhangsan.html': html, '/data/search': html, '/zhuanti/301.html': '', '/data/1.html': html }
                for (let k of Object.keys(calls)) {
                    let t = pick(await calls[k]())
                    let { error, ...r } = t
                    assert.deepEqual(r, { status: 'error', site: 'aisixiang', ...infoOf(k), reason: 'structure-mismatch' }, k)
                    assert.match(error, /^(頁面缺少.+，可能網站改版或該頁不存在|解析失敗：title=false, content=false)$/)
                }
            }
        })

        it('由名稱查得作者或主題後之抓取失敗, 結果帶resolved', async function() {
            routes = { '/thinktank/': axAuthors, '/zhuanti/': axTopics }
            assert.deepEqual(pick(await calls.authorByName()).resolved, { slug: 'zhangsan', url: svr.url('/thinktank/zhangsan.html'), name: '张三' })
            assert.deepEqual(pick(await calls.topicByName()).resolved, { id: '301', name: '大数据', category: '学科', url: svr.url('/zhuanti/301.html') })
        })

        it('頁面結構仍在而確實沒有資料者, 為success且count為0', async function() {
            routes = {
                '/thinktank/zhangsan.html': axAuthorBox('<div class="thinktank-author-article-list"></div>'),
                '/data/search': axSearch(''),
                '/zhuanti/301.html': axTips,
            }
            for (let k of ['authorBySlug', 'keyword', 'title', 'topicById']) {
                let t = await calls[k]()
                assert.deepEqual([t.status, t.count, t.items], ['success', 0, []], k)
            }
            routes['/zhuanti/301.html'] = '<div class="list_page"></div>'
            assert.equal((await calls.topicById()).status, 'success')
            routes['/thinktank/zhangsan.html'] = axAuthorBox('<h3>论文</h3>')
            assert.equal((await calls.authorBySlug()).status, 'success')
            //有標題而無作者頁區塊者(如站方之訊息頁)不當作0篇
            routes['/thinktank/zhangsan.html'] = '<h3>页面不存在</h3>'
            assert.deepEqual(await calls.authorBySlug().then((t) => [t.status, t.reason]), ['error', 'structure-mismatch'])
        })

        it('清單內仍有文章連結而解析得0筆者, 為解析失敗而非0篇', async function() {
            routes = {
                '/thinktank/zhangsan.html': axAuthorBox('<h4>论文</h4><div class="thinktank-author-article-list"><a href="/data/1.html">x</a></div>'),
                '/data/search': axSearch('<a class="n" href="/article/1">x</a>'),
                '/zhuanti/301.html': `${axTips}<a class="n" href="/data/1.html">x</a>`,
            }
            for (let k of ['authorBySlug', 'keyword', 'title', 'topicById']) {
                let t = await calls[k]()
                assert.deepEqual([t.status, t.reason], ['error', 'structure-mismatch'], k)
            }
        })

        it('翻頁途中某頁抓取失敗或缺必要結構時, 整體為error而不以不完整之清單視為成功', async function() {
            let p1 = `${axTips}<a href="/data/1.html">a：b</a><div class="list_page"><a href="?page=1">1</a><a href="?page=2">2</a></div>`
            routes = { '/zhuanti/301.html?page=1': p1, '/zhuanti/301.html?page=2': '' }
            assert.equal((await calls.topicById()).reason, 'structure-mismatch')
            routes = { '/zhuanti/301.html?page=1': p1, '/zhuanti/301.html?page=2': status(500) }
            assert.deepEqual([(await calls.topicById()).status, (await calls.topicById()).statusCode], ['error', 500])
        })

        it('頁間延遲只在還要抓下一頁時等待', async function() {
            let page = (n) => `${axTips}<a href="/data/${n}.html">a：t${n}</a><div class="list_page"><a href="?page=3">3</a></div>`
            routes = { '/zhuanti/301.html?page=1': page(1), '/zhuanti/301.html?page=2': page(2), '/zhuanti/301.html?page=3': page(3) }
            let go = async (maxPages) => {
                let sp = spyTimers((t) => t === 4321)
                try {
                    let t = await calls.topicById({ pageDelayMs: 4321, maxPages })
                    return [t.count, sp.ms.filter((v) => v === 4321).length]
                }
                finally {
                    sp.restore()
                }
            }
            assert.deepEqual([await go(1), await go(2), await go(50)], [[1, 0], [2, 1], [3, 2]])
        })

        it('作者、主題與文章之名稱及標題解HTML實體且只解一趟, 先解再切出作者與標題', async function() {
            routes = {
                '/thinktank/': '<a href="/thinktank/zhangsan.html">张&middot;三&#xFF0C;某大学</a>',
                '/zhuanti/': '<h3>学科关键词</h3><a href="/zhuanti/301.html">[A &amp;amp; B]</a>',
                '/thinktank/zhangsan.html': '<h3>论文</h3><a href="/data/1.html"><b>&lt;甲&gt;</b> &amp;amp; 乙&nbsp;</a>',
                '/data/search': axSearch('<a href="/data/2.html" title="李四&#65306;&quot;丙&quot; &amp;lt; 丁">x</a><a href="/data/3.html" title=" A &amp; B ">x</a>'),
                '/zhuanti/301.html': `${axTips}<a href="/data/4.html"> 王五&#65306; C &amp; D </a><a href="/data/5.html"> E &amp; F </a>`,
            }
            assert.deepEqual(await calls.authors(), [{ slug: 'zhangsan', name: '张·三' }])
            assert.deepEqual(await calls.topics(), [{ id: '301', name: 'A &amp; B', category: '学科' }])
            assert.deepEqual((await calls.authorBySlug()).items.map((v) => v.title), ['<甲> &amp; 乙'])
            assert.deepEqual((await calls.keyword()).items.map((v) => [v.author, v.title]), [['李四', '"丙" &lt; 丁'], ['', 'A & B']])
            assert.deepEqual((await calls.topicById()).items.map((v) => [v.author, v.title]), [['王五', 'C & D'], ['', 'E & F']])
        })

        it('message為固定詞彙, 不含呼叫端所給之名稱與網址', async function() {
            routes = {
                '/thinktank/': axAuthors,
                '/zhuanti/': axTopics,
                '/thinktank/zhangsan.html': axAuthorBox('<h3>论文</h3>'),
                '/data/search': axSearch(''),
                '/zhuanti/301.html': axTips,
            }
            let q = '秘密名稱'
            let ts = [
                await ax.fetchAuthorArticles({ ...axOpt, name: q }),
                await calls.authorBySlug(),
                await ax.fetchKeywordArticles(q, axOpt),
                await ax.fetchTitleArticles(q, axOpt),
                await ax.fetchTopicArticles({ ...axOpt, keyword: q }),
                await calls.topicById(),
            ]
            assert.deepEqual(ts.map((t) => [t.status, t.count, t.authors_count, t.topics_count]), [
                ['success', 0, 1, undefined],
                ['success', 0, undefined, undefined],
                ['success', 0, undefined, undefined],
                ['success', 0, undefined, undefined],
                ['success', 0, undefined, 1],
                ['success', 0, undefined, undefined],
            ])
            assert.deepEqual(ts.map((t) => t.message), [
                '此名稱不在愛思想專欄作者清單中，尚無此作者文章（此為查詢成功的真實結果、0 筆，非抓取失敗）。提醒：本函數不轉簡繁，呼叫端負責用站方登錄字形（通常是簡體）。',
                '已命中愛思想作者欄頁，但該欄頁目前 0 篇文章。此為查詢成功的真實結果（非抓取失敗）；若 slug 為手動指定，請確認 slug 是否正確。',
                '此關鍵字在愛思想無相關文章。提醒：站方搜尋只認簡體，呼叫端負責簡體化；若已是簡體仍 0 筆，該主題可能無 tag 索引。',
                '此標題關鍵字在愛思想無相關文章。提醒：站方搜尋只認簡體，呼叫端負責簡體化。',
                '此名稱不在愛思想策展主題清單中。建議改用 fetchKeywordArticles 查 keyword tag 結果。本函數不自動轉向，請呼叫端決定是否重試。',
                '已命中愛思想策展主題，但該主題頁目前 0 篇文章。此為查詢成功的真實結果（非抓取失敗）；若需更多結果可改用 fetchKeywordArticles 查 keyword tag。',
            ])
            assert.equal(ts[0].query, q)
        })

        it('查詢成功且有文章者之完整結果: 作者帶分類, 搜尋與主題帶總頁數與已抓頁數', async function() {
            let two = '<div class="list_page"><a href="?page=1">1</a><a href="?page=2">2</a></div>'
            routes = {
                '/thinktank/': axAuthors,
                '/zhuanti/': axTopics,
                '/thinktank/zhangsan.html': '<h3>随笔</h3><a href="/data/1.html">甲</a><h3>论文</h3><a href="/data/2.html">乙</a><h3>时评</h3><a href="/data/3.html">丙</a>',
                '/data/search': axSearch('<a href="/data/4.html" title="李四：丁">x</a>'),
                '/zhuanti/301.html?page=1': `${axTips}<a href="/data/5.html">王五：戊</a>${two}`,
                '/zhuanti/301.html?page=2': `${axTips}<a href="/data/6.html">己</a>${two}`,
            }
            let art = (n, o) => ({ aid: `${n}`, url: svr.url(`/data/${n}.html`), ...o })
            let arts = {
                author: [art(1, { title: '甲', category: '随笔' }), art(2, { title: '乙', category: '论文' }), art(3, { title: '丙', category: '时评' })],
                search: [art(4, { title: '丁', author: '李四' })],
                topic: [art(5, { title: '戊', author: '王五' }), art(6, { title: '己', author: '' })],
            }
            let author = { slug: 'zhangsan', url: svr.url('/thinktank/zhangsan.html') }
            let topic = { id: '301', url: svr.url('/zhuanti/301.html') }
            let expects = {
                authorByName: [{ ...author, name: '张三' }, arts.author],
                authorBySlug: [author, arts.author],
                keyword: [{ ...resolvedOf.keyword(), total_pages: 1, pages_fetched: 1 }, arts.search],
                title: [{ ...resolvedOf.title(), total_pages: 1, pages_fetched: 1 }, arts.search],
                topicByName: [{ ...topic, name: '大数据', category: '学科', total_pages: 2, pages_fetched: 2 }, arts.topic],
                topicById: [{ ...topic, total_pages: 2, pages_fetched: 2 }, arts.topic],
            }
            for (let k of Object.keys(expects)) {
                let [resolved, items] = expects[k]
                assert.deepEqual(pick(await calls[k]()), { status: 'success', site: 'aisixiang', ...infoOf(k), resolved, count: items.length, items }, k)
            }
        })

        it('作者頁之文章分類取自頁內h3標題之文字, 不限定清單, 空白標題略過', async function() {
            let a = (n) => `<a href="/data/${n}.html">t${n}</a>`
            routes = {
                '/thinktank/zhangsan.html': `<h3>论文</h3>${a(1)}<h3 class="k"> 译作\n</h3>${a(2)}${a(3)}<h3>诗歌 &amp;amp; 散文</h3>${a(4)}<h3> </h3>${a(5)}<h3>书信</h3><h3>未分类文章</h3>${a(6)}`,
            }
            let t = await calls.authorBySlug()
            assert.deepEqual(t.items.map((v) => [v.aid, v.category]), [['1', '论文'], ['2', '译作'], ['3', '译作'], ['4', '诗歌 &amp; 散文'], ['5', '诗歌 &amp; 散文'], ['6', '未分类文章']])
        })

        it('查詢成功而0筆者之完整結果: 另帶message, 查無作者或主題者帶清單筆數而不帶resolved', async function() {
            routes = {
                '/thinktank/': axAuthors,
                '/zhuanti/': axTopics,
                '/thinktank/zhangsan.html': axAuthorBox('<h3>论文</h3>'),
                '/data/search': axSearch(''),
                '/zhuanti/301.html': axTips,
            }
            let expects = {
                authorBySlug: {},
                keyword: {},
                title: {},
                topicById: { resolved: { ...resolvedOf.topicById(), total_pages: 1, pages_fetched: 1 } },
                authorByName: { query: '無', authors_count: 1 },
                topicByName: { query: '無', topics_count: 1 },
            }
            for (let k of Object.keys(expects)) {
                let { message, ...r } = pick(await calls[k](expects[k].query ? { name: '無', keyword: '無' } : {}))
                assert.deepEqual(r, { status: 'success', site: 'aisixiang', ...infoOf(k), ...expects[k], count: 0, items: [] }, k)
                assert.ok(message.length > 10, k)
            }
        })

        it('作者與主題清單: 名稱過長或為空者不收, 重複者取第一筆, 主題歸於其所在之分類', async function() {
            let s = (n) => '字'.repeat(n)
            let a = (slug, name) => `<a href="/thinktank/${slug}.html">${name}</a>`
            let t = (id, name) => `<a href="/zhuanti/${id}.html">[${name}]</a>`
            routes = {
                '/thinktank/': [a('a1', s(30)), a('a2', s(31)), a('a3', '，某大学'), a('a4', '甲'), a('A4', '乙')].join(''),
                '/zhuanti/': [
                    t(1, '標題之前'),
                    '<h3>人物关键词</h3>', t(2, s(50)), t(3, s(51)), t(4, ' '),
                    '<h3> 学科关键词 </h3>', t(5, '甲'), t(5, '乙'),
                    '<h3>事件关键词</h3>', t(6, '丙'), t(2, '丁'),
                ].join(''),
            }
            assert.deepEqual(await calls.authors(), [{ slug: 'a1', name: s(30) }, { slug: 'a4', name: '甲' }])
            assert.deepEqual(await calls.topics(), [
                { id: '2', name: s(50), category: '人物' },
                { id: '5', name: '甲', category: '学科' },
                { id: '6', name: '丙', category: '事件' },
            ])
        })

        it('過程訊息只印固定詞彙與頁碼; useShowLog為false時不印', async function() {
            let page = (n) => `${axTips}<a href="/data/${n}.html">a：t</a><div class="list_page"><a href="?page=3">3</a></div>`
            routes = {
                '/thinktank/': axAuthors,
                '/zhuanti/': axTopics,
                '/thinktank/zhangsan.html': axAuthorBox('<h3>论文</h3>'),
                '/zhuanti/301.html?page=1': page(1),
                '/zhuanti/301.html?page=2': page(1),
            }
            let logs = {
                authorByName: ['[info] fetching authors list from /thinktank/ ...'],
                topicByName: [
                    '[info] fetching topics list from /zhuanti/ ...',
                    '[info] fetching page 1 ...',
                    '[info] fetching page 2/3 ...',
                    '[info] page 2 無新項目，停止翻頁',
                ],
            }
            for (let k of Object.keys(logs)) {
                let t1 = await captureLogs(() => calls[k]({ useShowLog: true }))
                assert.deepEqual([t1.value.status, t1.lines], ['success', logs[k]])
                let t2 = await captureLogs(() => calls[k]())
                assert.deepEqual([t2.value.status, t2.lines], ['success', []])
            }
        })

        it('失敗值取得到文字者以該文字為error, 取不到者為固定之後備文字', async function() {
            let of = globalThis.fetch
            let r = []
            try {
                for (let v of [new Error(''), null, 'boom', { code: 1 }, new Error('', { cause: new Error('socket hang up') })]) {
                    globalThis.fetch = async () => {
                        throw v
                    }
                    r.push(pick(await calls.authors()))
                }
            }
            finally {
                globalThis.fetch = of
            }
            let e = { status: 'error', site: 'aisixiang', mode: 'authors' }
            assert.deepEqual(r, ['fetch failed', 'fetch failed', 'boom', '{"code":1}', 'socket hang up'].map((error) => ({ ...e, error })))
        })

        it('參數不合法者照舊reject, 不回error物件, 且不發出請求', async function() {
            let n0 = svr.paths.length
            await assert.rejects(ax.fetchAuthorArticles({ ...axOpt, slug: 'a/b' }), { message: 'invalid opt.slug: must be a slug of letters, digits, _, - or . without ..' })
            await assert.rejects(ax.fetchTopicArticles({ ...axOpt, id: 'x' }), { message: 'invalid opt.id: must be a string of digits' })
            await assert.rejects(ax.fetchArticle({ ...axOpt, aid: 'x' }), { message: 'invalid opt.aid: must be a string of digits' })
            await assert.rejects(ax.fetchKeywordArticles('', axOpt), { message: 'invalid keyword: must be a non-empty string' })
            assert.equal(svr.paths.length, n0)
        })

    })

    describe('fetchGuancha', function() {

        it('各公開函數於抓取失敗時一律回status為error, 不reject', async function() {
            let e = { status: 'error', site: 'guancha' }
            let f = { reason: 'http-error', error: 'HTTP 404' }
            let resolved = (dir) => ({ slug: 'ASan', url: svr.url(`${dir}/ASan`), name: '' })
            assert.deepEqual(pick(await gc.fetchAuthorsList(gcOpt)), { ...e, mode: 'authors', ...f })
            assert.deepEqual(pick(await gc.fetchAuthorArticles({ ...gcOpt, name: 'A三' })), { ...e, mode: 'author', query: 'A三', ...f })
            assert.deepEqual(pick(await gc.fetchAuthorArticles({ ...gcOpt, slug: 'ASan' })), { ...e, mode: 'author', query: 'ASan', resolved: resolved('/author'), ...f })
            assert.deepEqual(pick(await gc.fetchTopicArticles({ ...gcOpt, slug: 'ASan' })), { ...e, mode: 'topic', query: 'ASan', resolved: resolved(''), ...f })
        })

        it('首頁解析不出任何作者時, 作者清單與依名稱查作者皆為error, 不當作查無此作者', async function() {
            for (let html of [gcHomeNoAuthor, pad]) {
                routes = { '/': html }
                let f = { reason: 'structure-mismatch', error: '頁面缺少作者索引，可能網站改版' }
                assert.deepEqual(pick(await gc.fetchAuthorsList(gcOpt)), { status: 'error', site: 'guancha', mode: 'authors', ...f })
                assert.deepEqual(pick(await gc.fetchAuthorArticles({ ...gcOpt, name: 'A三' })), { status: 'error', site: 'guancha', mode: 'author', query: 'A三', ...f })
            }
        })

        it('第1頁0筆時, 清單區塊仍在者為success且count為0, 不在者為error', async function() {
            for (let html of [gcList(''), `<ul class="list-wrap"></ul>${pad}`, `<ul class="auther-column-list fix"></ul>${pad}`]) {
                routes = { '/author/ASan/1': html }
                let t = await gc.fetchAuthorArticles({ ...gcOpt, slug: 'ASan' })
                assert.deepEqual([t.status, t.count, t.items, 'failedPages' in t], ['success', 0, [], false])
            }
            for (let html of [pad, gcList('<li><a href="/article/1">x</a></li>'), `<ul class="list-wrap"><li><a href="/article/1">x</a></li></ul>${pad}`, `<ul class="auther-column-list fix"><li><a href="/article/1">x</a></li></ul>${pad}`]) {
                routes = { '/ASan/list_1.shtml': html, '/author/ASan/1': html }
                for (let f of [gc.fetchAuthorArticles, gc.fetchTopicArticles]) {
                    let t = await f({ ...gcOpt, slug: 'ASan' })
                    assert.deepEqual([t.status, t.reason, t.error], ['error', 'structure-mismatch', '頁面缺少可解析之文章清單，可能網站改版'])
                }
            }
        })

        //list, 以頁碼對應內容之列表頁路由, 主題與作者之路徑各一
        let list = (o) => Object.fromEntries(Object.entries(o).flatMap(([k, v]) => [[`/ASan/list_${k}.shtml`, v], [`/author/ASan/${k}`, v]]))
        let go = async (o, opt = {}, f = gc.fetchTopicArticles) => {
            routes = list(o)
            let n0 = svr.paths.length
            let t = await f({ ...gcOpt, slug: 'ASan', ...opt })
            return [t.status, t.items && t.items.map((v) => v.title), t.failedPages, t.resolved.pages_fetched, svr.paths.length - n0]
        }

        it('第2頁以後為404、轉回首頁或結構在而0筆者為到底, 不帶failedPages', async function() {
            let p1 = gcList(gcItem(1))
            assert.deepEqual(await go({ 1: p1 }), ['success', ['t1'], undefined, 1, 2])
            assert.deepEqual(await go({ 1: p1, 2: gcHome }), ['success', ['t1'], undefined, 1, 2])
            assert.deepEqual(await go({ 1: p1, 2: gcList('') }), ['success', ['t1'], undefined, 2, 2])
            assert.deepEqual(await go({ 1: p1, 2: p1 }), ['success', ['t1'], undefined, 2, 2])
        })

        it('第2頁以後之其他失敗記入failedPages並續抓下一頁, 作者與主題皆同', async function() {
            let o = { 1: gcList(gcItem(1)), 2: status(500), 3: gcList(gcItem(3)), 4: pad, 5: gcList(gcItem(5)), 6: gcList('') }
            for (let f of [gc.fetchTopicArticles, gc.fetchAuthorArticles]) {
                assert.deepEqual(await go(o, {}, f), ['success', ['t1', 't3', 't5'], [2, 4], 4, 6])
            }
            assert.deepEqual(await go({ 1: gcList(gcItem(1)), 2: status(403) }, { maxPages: 2 }), ['success', ['t1'], [2], 1, 2])
        })

        it('連續2頁失敗即停止翻頁; 中間有成功之頁者重新計', async function() {
            assert.deepEqual(await go({ 1: gcList(gcItem(1)), 2: status(500), 3: status(500), 4: gcList(gcItem(4)) }), ['success', ['t1'], [2, 3], 1, 3])
            assert.deepEqual(await go({ 1: gcList(gcItem(1)), 2: status(500), 3: gcList(gcItem(3)), 4: status(500), 5: status(500), 6: gcList(gcItem(6)) }), ['success', ['t1', 't3'], [2, 4, 5], 2, 5])
        })

        it('第1頁失敗者整體為error, 不續抓', async function() {
            assert.deepEqual(await go({ 1: status(500), 2: gcList(gcItem(2)) }), ['error', undefined, undefined, undefined, 1])
        })

        it('頁間延遲於每次抓下一頁之前各等待一次', async function() {
            let sp = spyTimers((t) => t === 4321)
            try {
                let o = { 1: gcList(gcItem(1)), 2: status(500), 3: gcList(gcItem(3)), 4: gcList(gcItem(4)) }
                assert.deepEqual((await go(o, { pageDelayMs: 4321, maxPages: 3 }))[1], ['t1', 't3'])
                assert.equal(sp.ms.filter((v) => v === 4321).length, 2)
            }
            finally {
                sp.restore()
            }
        })

        it('lookupTopic與KNOWN_TOPICS皆為副本, 改寫後查表結果不變', async function() {
            let t = gc.lookupTopic('财经')
            assert.deepEqual(t, { slug: 'CaiJing', name: '财经' })
            t.slug = 'mutated'
            let olds = gc.KNOWN_TOPICS.map((v) => ({ ...v }))
            try {
                gc.KNOWN_TOPICS[0].slug = 'mutated'
                gc.KNOWN_TOPICS.length = 1
                assert.deepEqual(gc.lookupTopic('财经'), { slug: 'CaiJing', name: '财经' })
                let r = await gc.fetchTopicArticles({ ...gcOpt, name: '不存在之主題' })
                assert.equal(r.topics_count, olds.length)
            }
            finally {
                gc.KNOWN_TOPICS.splice(0, gc.KNOWN_TOPICS.length, ...olds)
            }
        })

        it('清單標題與作者署名解HTML實體且只解一趟; 內文標題之角括號不因解碼而被當作標籤去除', async function() {
            let html = gcList('<li><a href="/xx/2026_08_07_1.shtml">&lt;甲&gt; &amp;amp; 乙</a></li><li><a href="/xx/2026_08_07_2.shtml" title="A &amp; B">x</a></li>')
            assert.deepEqual(gc.parseListPage(html, '').map((v) => v.title), ['<甲> &amp; 乙', 'A & B'])
            routes = { '/a.shtml': `<title>C &amp; D_观察者网</title><div class="content all-txt"><p>【文/<b>王&middot;五</b> &amp;amp; 李四&nbsp;】內文</p></div>${pad}` }
            let t = await gc.fetchArticle({ ...gcOpt, url: svr.url('/a.shtml') })
            assert.deepEqual([t.status, t.title, t.author], ['success', 'C & D', '文/王·五 &amp; 李四'])
            assert.ok(t.markdown.includes('author: "文/王·五 &amp; 李四"\n'), t.markdown)
        })

        it('message為固定詞彙, 不含呼叫端所給之名稱與遠端標題', async function() {
            routes = { '/': gcHome, '/a.shtml': `<title>秘密標題</title>${pad}` }
            let ts = [
                await gc.fetchAuthorArticles({ ...gcOpt, name: '秘密名稱' }),
                await gc.fetchTopicArticles({ ...gcOpt, name: '秘密名稱' }),
                await gc.fetchArticle({ ...gcOpt, url: svr.url('/a.shtml') }),
                await gc.fetchKeywordArticles('秘密名稱', gcOpt),
                await gc.fetchTitleArticles('秘密名稱', gcOpt),
            ]
            assert.deepEqual([ts[0].status, ts[0].count, ts[0].authors_count, ts[1].error, ts[2].error], ['success', 0, 5, 'topic-not-in-table', 'article-not-found'])
            assert.deepEqual(ts.slice(0, 3).map((t) => t.message), [
                '此名稱不在觀察者網作者索引中，尚無此作者文章。提醒：本函數不轉繁簡，呼叫端負責用站方登錄字形（簡體）。',
                '此主題不在已知主題對照表中。觀察者網無公開主題清單頁，本函數採手工對照。建議直接傳 slug（拼音 slug）。本函數不自動轉向，請呼叫端決定是否重試。',
                '無此文章（可能已下架或 URL 不正確）。',
            ])
            assert.ok(ts.every((t) => !t.message.includes('秘密')))
        })

        it('查詢成功者之完整結果: 依名稱或slug、有缺頁、查無作者或主題', async function() {
            let art = (n) => ({ url: svr.url(`/xx/2026_08_07_${n}.shtml`), title: `t${n}`, slug: 'xx' })
            routes = { '/': gcHome, ...list({ 1: gcList(gcItem(1)), 2: status(500), 3: gcList(gcItem(3)) }), '/CaiJing/list_1.shtml': gcList(gcItem(5)) }
            let o = { ...gcOpt, maxPages: 3 }
            let e = { status: 'success', site: 'guancha' }
            let resolved = (name, pages_fetched, slug = 'ASan', dir = '') => ({ slug, url: svr.url(`${dir}/${slug}`), name, pages_fetched })
            let two = { count: 2, items: [art(1), art(3)], failedPages: [2] }
            assert.deepEqual(pick(await gc.fetchAuthorArticles({ ...o, name: 'A三' })), { ...e, mode: 'author', query: 'A三', resolved: resolved('A三', 2, 'ASan', '/author'), ...two })
            assert.deepEqual(pick(await gc.fetchAuthorArticles({ ...o, slug: 'ASan' })), { ...e, mode: 'author', query: 'ASan', resolved: resolved('', 2, 'ASan', '/author'), ...two })
            assert.deepEqual(pick(await gc.fetchTopicArticles({ ...o, slug: 'ASan' })), { ...e, mode: 'topic', query: 'ASan', resolved: resolved('', 2), ...two })
            assert.deepEqual(pick(await gc.fetchTopicArticles({ ...o, name: '财经' })), { ...e, mode: 'topic', query: '财经', resolved: resolved('财经', 1, 'CaiJing'), count: 1, items: [art(5)] })
            let { message: m1, ...r1 } = pick(await gc.fetchAuthorArticles({ ...o, name: '無' }))
            assert.deepEqual(r1, { ...e, mode: 'author', query: '無', authors_count: 5, count: 0, items: [] })
            let { message: m2, ...r2 } = pick(await gc.fetchTopicArticles({ ...o, name: '無' }))
            assert.deepEqual(r2, { status: 'error', site: 'guancha', mode: 'topic', query: '無', topics_count: gc.KNOWN_TOPICS.length, error: 'topic-not-in-table' })
            assert.ok(m1.length > 10 && m2.length > 10)
        })

        it('請求帶referer標頭, 其值為網站根網址', async function() {
            let refs = []
            routes = {
                '/': (res) => {
                    refs.push(res.req.headers.referer)
                    return gcHome
                },
            }
            assert.equal((await gc.fetchAuthorsList(gcOpt)).length, 5)
            assert.deepEqual(refs, [gcOpt.baseUrl])
        })

        it('停止翻頁之過程訊息依原因而異, 只印固定詞彙與頁碼; useShowLog為false時不印', async function() {
            let p1 = gcList(gcItem(1))
            let logs = [
                [undefined, '[info] page 2 不存在，視為到底，停止翻頁'],
                [gcHome, '[info] page 2 被導向首頁，視為到底，停止翻頁'],
                [p1, '[info] page 2 無新項目，停止翻頁'],
            ]
            for (let [p2, line] of logs) {
                routes = { '/': gcHome, ...list({ 1: p1, ...(p2 && { 2: p2 }) }) }
                let t1 = await captureLogs(() => gc.fetchAuthorArticles({ ...gcOpt, name: 'A三', useShowLog: true }))
                assert.deepEqual([t1.value.count, t1.lines.filter((v) => v.startsWith('[info]'))], [1, [
                    '[info] fetching authors index from / ...',
                    '[info] fetching list page 1 ...',
                    '[info] fetching list page 2 ...',
                    line,
                ]])
                let t2 = await captureLogs(() => gc.fetchAuthorArticles({ ...gcOpt, name: 'A三' }))
                assert.deepEqual([t2.value.count, t2.lines], [1, []])
            }
        })

        it('useShowLog傳至curl層: 為false時重試期間不印任何訊息, 為true時印出重試與翻頁訊息', async function() {
            routes = list({ 1: gcList(gcItem(1)), 2: status(503) })
            let o = { ...gcOpt, slug: 'ASan', maxRetries: 1, maxPages: 2 }
            let sp = spyTimers((t) => t >= 1000 && t <= 15000)
            let t1 = null
            let t2 = null
            try {
                t1 = await captureLogs(() => gc.fetchTopicArticles({ ...o, useShowLog: false }))
                t2 = await captureLogs(() => gc.fetchTopicArticles({ ...o, useShowLog: true }))
            }
            finally {
                sp.restore()
            }
            assert.deepEqual([t1.value.failedPages, t1.lines], [[2], []])
            assert.deepEqual(t2.value.failedPages, [2])
            assert.deepEqual(t2.lines.filter((v) => v.startsWith('[info]')), [
                '[info] fetching list page 1 ...',
                '[info] fetching list page 2 ...',
                '[info] page 2 抓取失敗（http-error），記為缺頁',
            ])
            assert.ok(t2.lines.length > 3, '前提: curl層(w-fetch-web)自身之重試訊息有印出')
        })

    })

})
