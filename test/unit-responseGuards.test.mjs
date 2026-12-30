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
            ['缺data', { stat: 'OK' }, 'TWSE 個股資料缺少 data 陣列，可能 API 格式變更'],
            ['data非陣列', { stat: 'OK', data: { length: 1 }, tables: [] }, 'TWSE 個股資料缺少 data 陣列，可能 API 格式變更'],
            ['列非陣列', clone(fx.twseStockDay, (v) => v.data.push(null)), 'TWSE 個股資料含非陣列之列，可能 API 格式變更'],
        ]],
        ['fetchTwseStock(全市場)', () => fetchTwseStock('20260807', 'all', opt()), 'TWSE API returned: undefined', [
            ['缺tables', { stat: 'OK' }, 'TWSE 全市場資料缺少 tables 陣列，可能 API 格式變更'],
            ['tables非陣列', { stat: 'OK', data: [], tables: { length: 1 } }, 'TWSE 全市場資料缺少 tables 陣列，可能 API 格式變更'],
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

    //dropColumn, 去除CSV之一欄(首列為欄名, 夾具之引號內千分位先去除)
    let dropColumn = (csv, i) => csv
        .replace(/"([\d,]+)"/g, (m, v) => v.replace(/,/g, ''))
        .split('\n')
        .map((line) => line.split(',').filter((v, k) => k !== i).join(','))
        .join('\n')

    //runTaifex, 三支皆以夾具回應, 其一以指定之CSV取代, 回傳結果物件
    let runTaifex = async (path, csv) => {
        let of = globalThis.fetch
        globalThis.fetch = async (u) => {
            let d = [['futDataDown', fx.taifexFuturesCsv], ['futContractsDateDown', fx.taifexInstitutionalCsv], ['pcRatioDown', fx.taifexPcRatioCsv]]
                .find(([k]) => String(u).includes(k))
            return new Response(encodeBig5(d[0] === path ? csv : d[1]), { status: 200 })
        }
        try {
            return await fetchTaifex('20260807', { interRequestDelayMs: 0, maxRetries: 0, useShowLog: false })
        }
        finally {
            globalThis.fetch = of
        }
    }

    //[說明, 所屬網址之檔名, 原CSV, 結果物件之鍵, 不屬必要之欄, 缺欄時之訊息]
    let csvs = [
        ['台指期行情', 'futDataDown', fx.taifexFuturesCsv, 'futures', ['交易日期', '契約', '到期月份(週別)'], '台指期行情: 台指期行情：缺少必要欄位（可能官方變更欄位用語）'],
        ['三大法人', 'futContractsDateDown', fx.taifexInstitutionalCsv, 'institutional', ['日期', '商品名稱', '身份別'], '三大法人: 三大法人期貨未平倉：缺少必要欄位（可能官方變更欄位用語）'],
        ['Put/Call Ratio', 'pcRatioDown', fx.taifexPcRatioCsv, 'pcRatio', ['日期'], 'Put/Call Ratio: Put/Call Ratio：找不到賣權與買權欄位（可能官方變更欄位用語）'],
    ]

    for (let [title, path, csv, key, others, msg] of csvs) {

        it(`fetchTaifex之${title}: 缺任一數值欄位即記為該項失敗, 其餘兩項照常`, async function() {
            let ok = await runTaifex(path, csv)
            assert.deepEqual(ok.errors, [])
            let fields = csv.split('\n')[0].split(',')
            let names = fields.filter((v) => !others.includes(v))
            assert.ok(names.length >= 6)
            for (let name of names) {
                let t = await runTaifex(path, dropColumn(csv, fields.indexOf(name)))
                assert.deepEqual(t.errors, [msg], name)
                assert.deepEqual({ ...t, errors: null, [key]: null }, { ...ok, errors: null, [key]: null }, name)
                assert.equal(t[key], null, name)
            }
        })

        it(`fetchTaifex之${title}: 只有一列資料時照常成功`, async function() {
            let t = await runTaifex(path, csv.split('\n').slice(0, 2).join('\n'))
            assert.deepEqual(t.errors, [])
            assert.ok(t[key])
        })

    }

    it('fetchTwseMargin、fetchTpexMargin: 指定代號時, 沒有代號之列不選入', async function() {
        let noCode = (o) => clone(o, (v) => v.tables.forEach((t) => (t.data || []).forEach((row) => {
            row[0] = null
        })))
        let codes = ['null', 'true', 'x']
        await assert.rejects(run(() => fetchTwseMargin('20260807', codes, opt()), noCode(fx.twseMargin)), { message: '指定個股不在上市融資融券資料中（可能為上櫃股或代碼有誤）' })
        await assert.rejects(run(() => fetchTpexMargin('20260807', codes, opt()), noCode(fx.tpexMargin)), { message: '指定個股不在上櫃融資融券資料中（可能為上市股或代碼有誤）' })
    })

    it('fetchTwseMargin: 各欄之名稱與位置皆須相符, 不符者拒絕而不解析', async function() {
        let msg = (i, key, name) => `TWSE 融資融券資料欄位佈局與預期不符（index${i} 應含「${key}」實為「${name}」）；可能 API 格式變更，停止解析以免產生錯誤資料`
        let keys = ['代號', '名稱', '買進', '賣出', '現金償還', '前日餘額', '今日餘額', '限額', '買進', '賣出', '現券償還', '前日餘額', '今日餘額', '限額', '資券互抵', '註記']
        let go = (f) => run(() => fetchTwseMargin('20260807', [], opt()), clone(fx.twseMargin, f))
        for (let i = 0; i < keys.length; i++) {
            await assert.rejects(go((v) => {
                v.tables[1].fields[i] = 'x'
            }), { message: msg(i, keys[i], 'x') })
        }
        //欄數相符而次序不同
        await assert.rejects(go((v) => {
            let f = v.tables[1].fields
            f.splice(2, 2, f[3], f[2])
        }), { message: msg(2, '買進', '賣出') })
        //欄名缺值
        await assert.rejects(go((v) => {
            v.tables[1].fields[15] = null
        }), { message: msg(15, '註記', '') })
        //欄數不足者照既有訊息
        await assert.rejects(go((v) => {
            v.tables[1].fields.pop()
        }), { message: 'TWSE 融資融券資料欄數不符預期（fields 15 欄，應 >= 16），可能 API 格式變更' })
    })

    it('fetchTwseMargin: 標題改名時取欄位佈局相符之表, 只有欄名含融資與融券而佈局不同之表不採用', async function() {
        let other = { title: '其他資料表', fields: ['融資', '融券', ...Array(14).fill('x')], data: [['c', 'n', ...Array(14).fill('1')]] }
        let rr = await run(() => fetchTwseMargin('20260807', [], opt()), fx.twseMargin)
        let r = await run(() => fetchTwseMargin('20260807', [], opt()), clone(fx.twseMargin, (v) => {
            v.tables[1].title = '信用交易明細'
            v.tables.unshift(null, other, { title: '同佈局而無資料', fields: v.tables[1].fields, data: [] }, { title: '缺欄名', data: [[1]] })
        }))
        assert.ok(rr.data.length > 0)
        assert.deepEqual(r, rr)
        //只有一列資料者照樣採用
        let one = await run(() => fetchTwseMargin('20260807', [], opt()), clone(fx.twseMargin, (v) => {
            v.tables[1].title = '信用交易明細'
            v.tables[1].data.length = 1
        }))
        assert.deepEqual(one.data, rr.data.slice(0, 1))
        await assert.rejects(run(() => fetchTwseMargin('20260807', [], opt()), { stat: 'OK', tables: [other] }), { message: 'TWSE MI_MARGN: 找不到融資融券彙總資料表' })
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
