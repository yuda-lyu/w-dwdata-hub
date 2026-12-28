import assert from 'assert/strict'
import fetchAiNewsAggregator from '../src/fetchAiNewsAggregator.mjs'
import fetchCnyes from '../src/fetchCnyes.mjs'
import fetchHackerNews from '../src/fetchHackerNews.mjs'
import fetchTaifex from '../src/fetchTaifex.mjs'
import fetchTpex3insti, { TPEX_FIELD_MAP } from '../src/fetchTpex3insti.mjs'
import fetchTpexMargin from '../src/fetchTpexMargin.mjs'
import fetchTpexStock from '../src/fetchTpexStock.mjs'
import fetchTwDataHoliday from '../src/fetchTwDataHoliday.mjs'
import fetchTwseMargin from '../src/fetchTwseMargin.mjs'
import fetchTwseStock from '../src/fetchTwseStock.mjs'
import fetchTwseT86 from '../src/fetchTwseT86.mjs'
import encodeBig5 from './tools/encodeBig5.mjs'
import serveWith from './tools/serveWith.mjs'
import spyTimers from './tools/spyTimers.mjs'
import * as fx from './tools/fixtures.mjs'


//對應: README〈Error contract〉: API結構與預期不符時一律以既有之結構不符訊息拋錯, 不拋裸TypeError
describe('unit-回應結構不符之處置', function() {

    let svr = null
    let body = null

    before(async function() {
        svr = await serveWith(() => body)
    })

    after(async function() {
        await svr.close()
    })

    //回應一律以JSON送出(字串亦然)
    async function run(call, v) {
        body = v
        if (typeof v === 'string') {
            body = undefined
            let of = globalThis.fetch
            globalThis.fetch = async () => new Response(JSON.stringify(v), { status: 200 })
            try {
                return await call()
            }
            finally {
                globalThis.fetch = of
            }
        }
        return call()
    }

    let clone = (o, f) => {
        let r = structuredClone(o)
        f(r)
        return r
    }

    let opt = () => ({ baseUrl: svr.url(''), maxRetries: 0, useShowLog: false })

    let bads = [null, [], 'abc', 5, true, {}]

    //name, 呼叫, 上列各值之訊息(字串者全部相同), 個別欄位缺漏之案[說明,回應,訊息]
    let cases = [
        ['fetchTwseStock', () => fetchTwseStock('20260807', '2330', opt()), 'TWSE API returned: undefined', [
            ['列非陣列', clone(fx.twseStockDay, (v) => v.data.push(null)), 'TWSE 個股資料含非陣列之列，可能 API 格式變更'],
        ]],
        ['fetchTwseMargin', () => fetchTwseMargin('20260807', [], opt()), 'TWSE MI_MARGN API returned: undefined', [
            ['缺tables', { stat: 'OK' }, 'TWSE MI_MARGN: 找不到融資融券彙總資料表'],
            ['tables含null且無彙總表', { stat: 'OK', tables: [null, 1, { title: null, data: [[1]] }, { title: 5, data: [[1]], fields: ['x'] }] }, 'TWSE MI_MARGN: 找不到融資融券彙總資料表'],
            ['列非陣列', clone(fx.twseMargin, (v) => v.tables[1].data.push(null)), 'TWSE 融資融券資料含非陣列之列，可能 API 格式變更'],
        ]],
        ['fetchTwseT86', () => fetchTwseT86('20260807', [], opt()), 'TWSE T86 API returned: undefined', [
            ['缺data', { stat: 'OK', fields: [] }, 'TWSE T86: data not found in response.'],
            ['缺fields', { stat: 'OK', data: [[1]] }, 'TWSE T86: fields not found in response.'],
            ['列非陣列', clone(fx.twseT86, (v) => v.data.push(null)), 'TWSE T86: row is not an array in response.'],
        ]],
        ['fetchTpexStock', () => fetchTpexStock('20260807', [], opt()), 'TPEX API returned no data. Possibly a holiday or data not yet available.', [
            ['列非陣列', clone(fx.tpexStock, (v) => v.tables[1].data.push(null)), 'TPEX 行情資料含非陣列之列，可能 API 格式變更'],
            ['tables非陣列', { tables: { length: 1 } }, 'TPEX API returned no data. Possibly a holiday or data not yet available.'],
        ]],
        ['fetchTpexMargin', () => fetchTpexMargin('20260807', [], opt()), 'TPEX margin API returned no data. Possibly a holiday or data not yet available.', [
            ['列非陣列', clone(fx.tpexMargin, (v) => v.tables[0].data.push(null)), 'TPEX 融資融券資料含非陣列之列，可能 API 格式變更'],
            ['tables非陣列', { tables: { length: 1 } }, 'TPEX margin API returned no data. Possibly a holiday or data not yet available.'],
        ]],
        ['fetchTpex3insti', () => fetchTpex3insti('20260807', [], opt()), 'TPEX 3insti: tables not found in response. Possibly a holiday or no data.', [
            ['tables首項為null', { tables: [null, { a: 1 }] }, 'TPEX 3insti: data/fields not found in table.'],
            ['列非陣列', clone(fx.tpex3insti, (v) => v.tables[0].data.push(null)), 'TPEX 3insti: row is not an array in table.'],
        ]],
        ['fetchCnyes', () => fetchCnyes({ url: svr.url('/c'), pageDelayMs: 0, maxRetries: 0, useShowLog: false }), '鉅亨網回應缺少 items.data 陣列，可能 API 格式變更', [
            ['items.data非陣列', { items: { data: {} } }, '鉅亨網回應缺少 items.data 陣列，可能 API 格式變更'],
        ]],
    ]

    for (let [name, call, msg, details] of cases) {

        it(`${name}: 回應為null、非物件或空物件時以既有訊息reject`, async function() {
            for (let v of bads) {
                await assert.rejects(run(call, v), (err) => {
                    assert.equal(err.constructor, Error, `${JSON.stringify(v)}: ${err}`)
                    assert.equal(err.message, msg)
                    return true
                })
            }
        })

        it(`${name}: 缺必要欄位或列非陣列時以固定訊息reject`, async function() {
            for (let [title, v, m] of details) {
                await assert.rejects(run(call, v), { name: 'Error', message: m }, title)
            }
        })

    }

    it('表格中混有null之表或title為null者, 仍取得正確之資料表', async function() {
        let r = [
            await run(() => fetchTwseMargin('20260807', [], opt()), clone(fx.twseMargin, (v) => v.tables.unshift(null, { title: null, data: [[1]] }))),
            await run(() => fetchTpexStock('20260807', [], opt()), clone(fx.tpexStock, (v) => v.tables.unshift(null, { title: null, data: [[1]] }))),
            await run(() => fetchTpexMargin('20260807', [], opt()), clone(fx.tpexMargin, (v) => v.tables.unshift(null, { title: null, data: [[1]] }))),
            await run(() => fetchTpex3insti('20260807', [], opt()), clone(fx.tpex3insti, (v) => v.tables.unshift(null, { fields: null }))),
        ]
        let rr = [
            await run(() => fetchTwseMargin('20260807', [], opt()), fx.twseMargin),
            await run(() => fetchTpexStock('20260807', [], opt()), fx.tpexStock),
            await run(() => fetchTpexMargin('20260807', [], opt()), fx.tpexMargin),
            await run(() => fetchTpex3insti('20260807', [], opt()), fx.tpex3insti),
        ]
        assert.deepEqual(r, rr)
        assert.ok(rr.every((v) => JSON.stringify(v).length > 100))
    })

    it('名稱或欄位相符而沒有資料列之表在前時, 仍取得其後有資料之資料表', async function() {
        let cs = [
            [() => fetchTwseMargin('20260807', [], opt()), fx.twseMargin, { title: '融資融券彙總', fields: [], data: [] }],
            [() => fetchTpexStock('20260807', [], opt()), fx.tpexStock, { title: '上櫃股票行情', data: [] }],
            [() => fetchTpexMargin('20260807', [], opt()), fx.tpexMargin, { fields: ['資餘額', '券餘額'], data: [] }],
        ]
        for (let [call, v, empty] of cs) {
            let rr = await run(call, v)
            assert.ok(rr.length > 0 || rr.data.length > 0)
            assert.deepEqual(await run(call, clone(v, (t) => t.tables.unshift(empty))), rr)
        }
    })

    it('fetchHackerNews、fetchAiNewsAggregator、fetchTwDataHoliday: 回應結構不符時不拋裸TypeError', async function() {
        let o = () => ({ maxRetries: 0, useShowLog: false })
        let calls = [
            () => fetchHackerNews(3, { ...o(), apiBase: svr.url('/hn') }),
            () => fetchAiNewsAggregator({ ...o(), url: svr.url('/ai') }),
            () => fetchTwDataHoliday(undefined, { ...o(), url: svr.url('/h') }),
        ]
        for (let call of calls) {
            for (let v of bads) {
                let e = null
                await run(call, v).catch((err) => {
                    e = err
                })
                assert.ok(e === null || e.constructor === Error, `${call}: ${JSON.stringify(v)}: ${e}`)
            }
        }
    })

    it('fetchTaifex: 三支CSV缺所需欄位時各以固定訊息記為失敗, 不為裸TypeError, 亦不回傳全為null之成功結果', async function() {
        let of = globalThis.fetch
        let csv = '交易日期,契約,開盤價\n2026/08/07,TX,100\n'
        globalThis.fetch = async () => new Response(encodeBig5(csv), { status: 200 })
        try {
            await assert.rejects(fetchTaifex('20260807', { interRequestDelayMs: 0, maxRetries: 0, useShowLog: false }), (err) => {
                assert.deepEqual(err.errors, [
                    '台指期行情: 台指期行情：找不到到期月份欄位（可能官方變更欄位用語）',
                    '三大法人: 三大法人期貨未平倉：無法解析身份別（可能官方變更欄位用語）',
                    'Put/Call Ratio: Put/Call Ratio：找不到賣權與買權欄位（可能官方變更欄位用語）',
                ])
                return true
            })
        }
        finally {
            globalThis.fetch = of
        }
    })

    it('匯出之TPEX_FIELD_MAP為副本, 使用端改寫不影響解析', async function() {
        let call = () => fetchTpex3insti('20260807', [], opt())
        let rr = await run(call, fx.tpex3insti)
        let olds = [...TPEX_FIELD_MAP]
        assert.equal(olds.length, 24)
        try {
            TPEX_FIELD_MAP[0] = 'mutated'
            TPEX_FIELD_MAP.length = 1
            assert.deepEqual(await run(call, fx.tpex3insti), rr)
        }
        finally {
            TPEX_FIELD_MAP.splice(0, TPEX_FIELD_MAP.length, ...olds)
        }
    })

    it('fetchCnyes: 已達目標筆數時不再等待頁間延遲, 未達者每頁間等待一次; 空陣列為沒有更多資料', async function() {
        let pages = null
        let s2 = await serveWith((req, res, path) => {
            let i = Number(new URL(path, 'http://x').searchParams.get('page'))
            return { items: { data: Array.from({ length: pages[i - 1] || 0 }, (v, k) => ({ newsId: i * 100 + k, title: `t${i}-${k}`, publishAt: 1786000000 })) } }
        })
        let go = async (ps, targetTotal) => {
            pages = ps
            let n0 = s2.paths.length
            let sp = spyTimers((t) => t === 4321)
            let rs = null
            try {
                rs = await fetchCnyes({ url: s2.url('/c'), targetTotal, pageLimit: 2, pageDelayMs: 4321, maxRetries: 0, useShowLog: false })
            }
            finally {
                sp.restore()
            }
            return [rs.length, s2.paths.length - n0, sp.ms.filter((t) => t === 4321).length]
        }
        try {
            assert.deepEqual(await go([2, 2, 2], 2), [2, 1, 0])
            assert.deepEqual(await go([2, 2, 2], 4), [4, 2, 1])
            assert.deepEqual(await go([2, 2, 2], 3), [3, 2, 1])
            assert.deepEqual(await go([2], 10), [2, 2, 1])
            assert.deepEqual(await go([], 10), [0, 1, 0])
        }
        finally {
            await s2.close()
        }
    })

})
