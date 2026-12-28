import assert from 'assert/strict'
import maskUrl, { maskUrlInText } from '../src/maskUrl.mjs'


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

})
