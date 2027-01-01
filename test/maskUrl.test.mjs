import assert from 'assert/strict'
import maskUrl, { maskUrlInText, toErrUrl, maskErrByUrl, maskTextByUrl } from '../src/maskUrl.mjs'


//對應: README〈Common options〉useShowLog, 過程訊息之網址只留通訊協定
describe('maskUrl', function() {

    it('http與https網址只留通訊協定, 其餘一律為***', function() {
        let r = [
            'https://www.example.com/a?b=1',
            'http://u:p@127.0.0.1:8080/x#y',
            'ftp://example.com/a',
            'abc',
            '',
        ].map((v) => maskUrl(v))
        assert.deepEqual(r, ['https://***', 'http://***', '***', '***', '***'])
    })

    it('maskUrlInText逐一取代文字內之網址, 其餘文字與引號不變, 非字串者轉為文字', function() {
        let r = [
            'a http://u:p@x/y?z=1 b HTTPS://q.example/w, c',
            'at "https://x/y", waiting',
            'at \'https://x/y\' <http://x>',
            'HTTP 503 Service Unavailable',
            undefined,
        ].map((v) => maskUrlInText(v))
        assert.deepEqual(r, [
            'a http://*** b https://*** c',
            'at "https://***", waiting',
            'at \'https://***\' <http://***>',
            'HTTP 503 Service Unavailable',
            'undefined',
        ])
    })

    //對應: README〈Errors〉錯誤之url欄只含來源與路徑
    it('toErrUrl只留來源與路徑, 無法解析者為固定字樣', function() {
        let r = [
            'http://u:p@127.0.0.1:8080/a/b?tok=xyz#frag',
            'https://example.com?q=1',
            'http://u:p@[bad/x?tok=xyz',
        ].map((v) => toErrUrl(v))
        assert.deepEqual(r, ['http://127.0.0.1:8080/a/b', 'https://example.com/', '(invalid-url)'])
    })

    it('maskErrByUrl移除本次網址帶入之憑證, 主機不遮, url欄回復為來源與路徑', function() {
        let url = 'http://u:Pw9xQzAAsd@127.0.0.1:1/Vh7Qm2LpX9?zq=Vh7Qm2LpX9'
        let err = new TypeError(`cannot open ${url}`)
        err.url = toErrUrl(url)
        let r = maskErrByUrl(err, url)
        assert.ok(r instanceof TypeError)
        assert.match(r.message, /^cannot open http:\/\/\*\*\*@127\.0\.0\.1:1\//)
        //訊息與stack皆不含帳密與查詢值(路徑與查詢值同字者一併遮)
        assert.ok(!`${r.message}\n${r.stack}`.includes('Pw9xQzAAsd'))
        assert.ok(!`${r.message}\n${r.stack}`.includes('Vh7Qm2LpX9'))
        //url欄由來源與路徑組成, 不因路徑與查詢值同字而被改寫
        assert.equal(r.url, 'http://127.0.0.1:1/Vh7Qm2LpX9')
    })

    it('maskErrByUrl於錯誤不含憑證者回原物件, 無url欄者不新增', function() {
        let url = 'http://u:Pw9xQzAAsd@127.0.0.1:1/x?zq=Vh7Qm2LpX9'
        let err = new Error('fetch failed')
        let r = maskErrByUrl(err, url)
        assert.ok(r === err)
        assert.ok(!('url' in r))
    })

    it('maskErrByUrl只還原本套件所加之url欄: 他處來源者不改寫原物件, 副本中維持遮罩結果; 讀取即拋錯者不拋錯', function() {
        let url = 'http://u:Pw9xQzAAsd@127.0.0.1:1/x?zq=Vh7Qm2LpX9'
        //不含本次網址之憑證: 原物件原樣交回
        let own = 'http://own.example/z?keep=1'
        let a = Object.assign(new Error('boom'), { url: own })
        assert.ok(maskErrByUrl(a, url) === a)
        assert.equal(a.url, own)
        //含本次網址之憑證而url欄來自他處: 副本之url欄遮掉該值而不換成本次網址, 原物件不動
        let bUrl = 'http://own.example/z?k=Vh7Qm2LpX9'
        let b = Object.assign(new Error('boom'), { url: bUrl })
        let rb = maskErrByUrl(b, url)
        assert.ok(rb !== b)
        assert.deepEqual([rb.url.startsWith('http://own.example/'), rb.url.includes('Vh7Qm2LpX9'), b.url], [true, false, bUrl])
        //url欄讀取即拋錯、已撤銷之代理物件
        let c = Object.defineProperty(new Error('g'), 'url', {
            get() {
                throw new Error('getter')
            },
            enumerable: true,
        })
        assert.equal(maskErrByUrl(c, url).message, 'g')
        let rv = Proxy.revocable({}, {})
        rv.revoke()
        assert.doesNotThrow(() => maskErrByUrl(rv.proxy, url))
    })

    it('maskTextByUrl與maskErrByUrl可給網址陣列, 各網址帶入之值皆遮; maskTextByUrl不含者原文', function() {
        let urls = ['http://u:Pw9xQzAAsd@127.0.0.1:1/p', 'http://127.0.0.1:1/api?zq=Vh7Qm2LpX9']
        assert.equal(maskTextByUrl('a Pw9xQzAAsd b Vh7Qm2LpX9 c', urls), 'a *** b *** c')
        assert.equal(maskTextByUrl('HTTP 500', urls), 'HTTP 500')
        assert.equal(maskTextByUrl('bad token Vh7Qm2LpX9', urls[1]), 'bad token ***')
        assert.equal(maskErrByUrl(new Error('a Pw9xQzAAsd b Vh7Qm2LpX9'), urls).message, 'a *** b ***')
    })

})
