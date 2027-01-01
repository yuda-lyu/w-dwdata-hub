import assert from 'assert/strict'
import fetchRSS from '../src/fetchRSS.mjs'
import fetchStatementdog from '../src/fetchStatementdog.mjs'
import fetchTaifex from '../src/fetchTaifex.mjs'
import fetchTpex3insti from '../src/fetchTpex3insti.mjs'
import fetchTpexMargin from '../src/fetchTpexMargin.mjs'
import fetchTpexStock from '../src/fetchTpexStock.mjs'
import fetchTwseMargin from '../src/fetchTwseMargin.mjs'
import fetchTwseStock from '../src/fetchTwseStock.mjs'
import fetchTwseT86 from '../src/fetchTwseT86.mjs'
import serverForTest from './tools/serverForTest.mjs'
import serveWith from './tools/serveWith.mjs'
import captureLogs from './tools/captureLogs.mjs'
import spyTimers from './tools/spyTimers.mjs'


//對應: README〈Common options〉useShowLog: 過程訊息之網址只留通訊協定, 代號清單只印筆數; 為false時不印任何訊息
describe('unit-過程訊息', function() {

    let svr = null

    before(async function() {
        svr = await serverForTest()
    })

    after(async function() {
        await svr.close()
    })

    let opt = () => ({ baseUrl: svr.url(''), maxRetries: 0 })

    //名稱, 呼叫, 期望之訊息
    let cases = [
        ['fetchTwseStock單股', (o) => fetchTwseStock('20260807', '2330', { ...opt(), ...o }), [
            'Fetching TWSE data: 20260807', 'Target: 1 stock(s)', 'URL: http://***',
        ]],
        ['fetchTwseStock全市場', (o) => fetchTwseStock('20260807', undefined, { ...opt(), ...o }), [
            'Fetching TWSE data: 20260807', 'Target: All Market', 'URL: http://***',
        ]],
        ['fetchTwseMargin指定代號', (o) => fetchTwseMargin('20260807', ['2330', '2317'], { ...opt(), ...o }), [
            'Fetching TWSE margin data: 20260807', 'Target: 2 stock(s)', 'URL: http://***', 'Fetched 2 records.',
        ]],
        ['fetchTwseMargin全市場', (o) => fetchTwseMargin('20260807', [], { ...opt(), ...o }), [
            'Fetching TWSE margin data: 20260807', 'Target: All Market', 'URL: http://***', 'Fetched 2 records.',
        ]],
        ['fetchTwseT86指定代號', (o) => fetchTwseT86('20260807', ['2330'], { ...opt(), ...o }), [
            'Fetching from: http://***', 'Target: 1 stock(s)', 'Fetched 1 records.',
        ]],
        ['fetchTwseT86全市場', (o) => fetchTwseT86('20260807', [], { ...opt(), ...o }), [
            'Fetching from: http://***', 'Target: All Market', 'Fetched 2 records.',
        ]],
        ['fetchTpexStock指定代號', (o) => fetchTpexStock('20260807', ['6488'], { ...opt(), ...o }), [
            'Fetching TPEX data: 20260807 (115/08/07)', 'Target: 1 stock(s)', 'URL: http://***',
        ]],
        ['fetchTpexStock全市場', (o) => fetchTpexStock('20260807', [], { ...opt(), ...o }), [
            'Fetching TPEX data: 20260807 (115/08/07)', 'Target: All Market', 'URL: http://***',
        ]],
        ['fetchTpexMargin指定代號', (o) => fetchTpexMargin('20260807', ['6488'], { ...opt(), ...o }), [
            'Fetching TPEX margin data: 20260807 (115/08/07)', 'Target: 1 stock(s)', 'URL: http://***', 'Fetched 1 records.',
        ]],
        ['fetchTpexMargin全市場', (o) => fetchTpexMargin('20260807', [], { ...opt(), ...o }), [
            'Fetching TPEX margin data: 20260807 (115/08/07)', 'Target: All Market', 'URL: http://***', 'Fetched 2 records.',
        ]],
        ['fetchTpex3insti指定代號', (o) => fetchTpex3insti('20260807', ['6488'], { ...opt(), ...o }), [
            'Fetching from: http://***', 'Target: 1 stock(s)', 'Fetched 1 records.',
        ]],
        ['fetchTpex3insti全市場', (o) => fetchTpex3insti('20260807', [], { ...opt(), ...o }), [
            'Fetching from: http://***', 'Target: All Market', 'Fetched 2 records.',
        ]],
        ['fetchStatementdog', (o) => fetchStatementdog({ url: svr.url('/statementdog/news/latest'), maxRetries: 0, ...o }), [
            'Fetching http://***...', 'Extracted News Items: 2',
        ]],
    ]

    for (let [name, call, lines] of cases) {
        it(`${name}: 網址遮罩、代號只印筆數; useShowLog為false時不印`, async function() {
            let t = await captureLogs(() => call({}))
            assert.equal(t.error, null)
            assert.deepEqual(t.lines, lines)
            let t2 = await captureLogs(() => call({ useShowLog: false }))
            assert.deepEqual([t2.lines, t2.value], [[], t.value])
        })
    }

    it('fetchTaifex: 三支CSV之網址遮罩, 失敗之訊息亦同; useShowLog為false時不印', async function() {
        let t = await captureLogs(() => fetchTaifex('20260807', { ...opt(), interRequestDelayMs: 0 }))
        assert.deepEqual(t.lines.filter((v) => v.includes('http') || v.includes('***')), [
            'Fetching futures data: http://***',
            'Fetching institutional data: http://***',
            'Fetching P/C ratio: http://***',
        ])
        let of = globalThis.fetch
        globalThis.fetch = async () => {
            throw new Error('boom http://u:p@host.example/a')
        }
        try {
            let t2 = await captureLogs(() => fetchTaifex('20260807', { ...opt(), interRequestDelayMs: 0 }))
            assert.deepEqual(t2.lines.filter((v) => v.includes('boom')), [
                '台指期行情: boom http://***',
                '三大法人: boom http://***',
                'Put/Call Ratio: boom http://***',
            ])
            //交給呼叫端之錯誤訊息亦不含網址之帳密段
            assert.deepEqual(t2.error.errors[0], '台指期行情: boom http://***@host.example/a')
            let t3 = await captureLogs(() => fetchTaifex('20260807', { ...opt(), interRequestDelayMs: 0, useShowLog: false }))
            assert.deepEqual(t3.lines, [])
        }
        finally {
            globalThis.fetch = of
        }
    })

    it('fetchRSS: useShowLog傳至curl層, 為false時重試期間不印任何訊息', async function() {
        let s2 = await serveWith((req, res) => {
            res.writeHead(503)
            res.end('x')
        })
        let sp = spyTimers((t) => t >= 1000 && t <= 15000)
        try {
            for (let method of ['curl', 'auto']) {
                let o = { method, maxRetries: 1, baseDelayMs: 1, maxDelayMs: 1 }
                let t = await captureLogs(() => fetchRSS(s2.url('/feed.xml'), { ...o, useShowLog: false }))
                assert.ok(t.error !== null)
                assert.deepEqual(t.lines, [], method)
                let t2 = await captureLogs(() => fetchRSS(s2.url('/feed.xml'), o))
                assert.ok(t2.lines.some((v) => v.includes('[fetchWebByCurl]')), t2.lines.join('\n'))
            }
        }
        finally {
            sp.restore()
            await s2.close()
        }
    })

})
