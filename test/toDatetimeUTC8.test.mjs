import assert from 'assert'
import toDatetimeUTC8 from '../src/toDatetimeUTC8.mjs'
import runInTz from './tools/runInTz.mjs'


let urlModule = new URL('../src/toDatetimeUTC8.mjs', import.meta.url)


describe('toDatetimeUTC8', function() {

    it('主機時區跨日光節約時間轉換時, 絕對時點仍換算為正確之UTC+8時刻與日期', function() {
        //對應: 帶有時刻資訊者代表絕對時點, 換算為UTC+8, 不受執行環境時區影響
        //2025-04-05T16:30:00Z為智利(Santiago)當日結束日光節約時間之前後, UTC+8為4月6日00:30
        let atSantiago = [
            '2025-04-05T16:30:00.000Z',
            'Sat, 05 Apr 2025 16:30:00 GMT',
            1743870600,
            { dateMs: Date.UTC(2025, 3, 5, 16, 30) },
        ]
        //2025-03-08T21:00:00Z加8小時跨過紐約3月9日開始日光節約時間之轉換
        let atNewYork = ['2025-03-08T21:00:00.000Z']
        let r = [
            runInTz('America/Santiago', [180, 240], urlModule, atSantiago),
            runInTz('America/New_York', [300, 240], urlModule, atNewYork),
            runInTz('Asia/Taipei', [-480, -480], urlModule, [...atSantiago, ...atNewYork]),
        ]
        let w = '2025-04-06 00:30:00'
        let rr = [[w, w, w, w], ['2025-03-09 05:00:00'], [w, w, w, w, '2025-03-09 05:00:00']]
        assert.strict.deepEqual(r, rr)
    })

    it('主機時區當日00:00不存在(日光節約時間起始)時, 純數字日期仍為當日00:00:00', function() {
        //對應: 純日期字串直接視為UTC+8當日之00:00:00, 不因執行環境時區而位移; 前後空白不影響日期
        let r = [
            runInTz('America/Havana', [300, 240], urlModule, ['2000-04-02', '20000402', '2000/04/02', ' 2000-04-02', '2000-04-02 ']),
            runInTz('America/Santiago', [180, 240], urlModule, ['2000-10-15', '2000-10-14']),
            runInTz('America/Asuncion', [180, 180], urlModule, ['2000-10-01']),
        ]
        let d = '2000-04-02 00:00:00'
        let rr = [
            [d, d, d, d, d],
            ['2000-10-15 00:00:00', '2000-10-14 00:00:00'],
            ['2000-10-01 00:00:00'],
        ]
        assert.strict.deepEqual(r, rr)
    })

    it('帶時區之罕見寫法(單碼分秒、結尾多組註記、時差在前)仍依其時區換算', function() {
        //對應: 帶時區之時間字串代表絕對時點, 換算為UTC+8; 不得因寫法罕見而被當作未帶時區
        let inputs = [
            '2026-08-07 01:02:3-05:00',
            '2026-08-07 1:2-05:00',
            'Aug 7, 2026 1:2 PM-0500',
            'Fri, 07 Aug 2026 01:02:03 -0500 (a) (b)',
            '01:02:03 -0500 Aug 7, 2026',
            'Fri, 07 Aug 2026 01:02:03 Z (a) (b)',
        ]
        let w = [
            '2026-08-07 14:02:03',
            '2026-08-07 14:02:00',
            '2026-08-08 02:02:00',
            '2026-08-07 14:02:03',
            '2026-08-07 14:02:03',
            '2026-08-07 09:02:03',
        ]
        let r = [
            runInTz('UTC', [0, 0], urlModule, inputs),
            runInTz('Pacific/Kiritimati', [-840, -840], urlModule, inputs),
        ]
        let rr = [w, w]
        assert.strict.deepEqual(r, rr)
    })

    it('超出Date可表示範圍者回傳空字串', function() {
        //對應: 輸入為空或無法解析時回傳''
        let inputs = [{ dateMs: 8640000000000000 }, 8640000000000]
        let r = [
            runInTz('Asia/Taipei', [-480, -480], urlModule, inputs),
            runInTz('Pacific/Kiritimati', [-840, -840], urlModule, inputs),
        ]
        let rr = [['', ''], ['', '']]
        assert.strict.deepEqual(r, rr)
    })

    it('各主機時區下各寫法之純日期(年、年月、跨月跨年、閏日)輸出字串所寫之欄位', function() {
        //對應: 純日期字串直接視為UTC+8當日之00:00:00; 文字寫法與帶時之數字寫法沿用原欄位
        let inputs = ['2024', '202408', '2026-8-7', '2026-12-31', '2028-02-29', 'Aug 7, 2026', '2026-08-07 12', 'August 2026']
        let w = [
            '2024-01-01 00:00:00',
            '2024-08-01 00:00:00',
            '2026-08-07 00:00:00',
            '2026-12-31 00:00:00',
            '2028-02-29 00:00:00',
            '2026-08-07 00:00:00',
            '2026-08-07 12:00:00',
            '2026-08-01 00:00:00',
        ]
        let r = [
            runInTz('Pacific/Kiritimati', [-840, -840], urlModule, inputs),
            runInTz('Etc/GMT+12', [720, 720], urlModule, inputs),
        ]
        let rr = [w, w]
        assert.strict.deepEqual(r, rr)
    })

    it('未帶時區之時刻字串視作台北牆鐘時間, 結果不隨主機時區改變', function() {
        //對應: 未帶時區之時刻字串一律視作台北牆鐘時間, 輸出所寫之年月日時分秒
        let inputs = [
            '2026-08-07T09:00:00',
            '2026-08-07 09:00:00',
            '2026/08/07 09:00',
            '2026-08-07T09',
            '20260807T090203',
            '2026-08-07 09:02:03.456',
            ' 2026-12-31 23:59:59 ',
            'Aug 7, 2026 09:02:03',
            'Fri, 07 Aug 2026 09:02:03',
            'August 7, 2026 9:02 PM',
            'Fri Aug 07 2026 09:02:03 (台北標準時間)',
            '2026-08-07 9:02 PM',
            '2026.08.07 09:02:03',
            '2026-08-07 09:00:00 (UTC) (note)',
        ]
        let w = [
            '2026-08-07 09:00:00',
            '2026-08-07 09:00:00',
            '2026-08-07 09:00:00',
            '2026-08-07 09:00:00',
            '2026-08-07 09:02:03',
            '2026-08-07 09:02:03',
            '2026-12-31 23:59:59',
            '2026-08-07 09:02:03',
            '2026-08-07 09:02:03',
            '2026-08-07 21:02:00',
            '2026-08-07 09:02:03',
            '2026-08-07 21:02:00',
            '2026-08-07 09:02:03',
            '2026-08-07 09:00:00',
        ]
        let r = [
            runInTz('Asia/Taipei', [-480, -480], urlModule, inputs),
            runInTz('UTC', [0, 0], urlModule, inputs),
            runInTz('Pacific/Kiritimati', [-840, -840], urlModule, inputs),
            runInTz('Etc/GMT+12', [720, 720], urlModule, inputs),
        ]
        let rr = [w, w, w, w]
        assert.strict.deepEqual(r, rr)
    })

    it('主機時區不存在之牆鐘時刻(日光節約時間起始)仍照所寫輸出', function() {
        //對應: 視作台北牆鐘時間, 結果不隨主機時區改變; 文字寫法之純日期亦同
        let r = [
            runInTz('America/New_York', [300, 240], urlModule, ['2026-03-08 02:30:00', 'Mar 8, 2026 02:30:00']),
            runInTz('America/Havana', [300, 240], urlModule, ['2000-04-02 00:30', 'Apr 2, 2000', '2 Apr 2000', '2000-04-02 00']),
        ]
        let rr = [
            ['2026-03-08 02:30:00', '2026-03-08 02:30:00'],
            ['2000-04-02 00:30:00', '2000-04-02 00:00:00', '2000-04-02 00:00:00', '2000-04-02 00:00:00'],
        ]
        assert.strict.deepEqual(r, rr)
    })

    it('帶時區標示之各寫法仍為絕對時點換算', function() {
        //對應: 帶有時刻資訊且帶時區者代表絕對時點, 換算為UTC+8
        let inputs = [
            'Fri, 07 Aug 2026 01:02:03 +0000',
            'Fri, 07 Aug 2026 09:02:03 +0800',
            '2026-08-07T09:02:03+0800',
            '2026-08-07 09:02:03 +08:00',
            '2026-08-07T09:02:03.000+08:00',
            '2026-08-06T20:02:03-05:00',
            '2026-08-07T01:02:03z',
            '2026-08-07 01:02:03 UTC',
            'Fri, 07 Aug 2026 01:02:03 UT',
            '06 Aug 2026 21:02:03 EDT',
            'Aug 6, 2026 8:02:03 PM -0500',
            'Fri Aug 07 2026 09:02:03 GMT+0800 (台北標準時間)',
            'Fri, 07 Aug 2026 01:02:03 +0000 (備註)',
        ]
        let w = Array(inputs.length).fill('2026-08-07 09:02:03')
        let r = [
            runInTz('UTC', [0, 0], urlModule, inputs),
            runInTz('Pacific/Kiritimati', [-840, -840], urlModule, inputs),
        ]
        let rr = [w, w]
        assert.strict.deepEqual(r, rr)
    })

    it('ISO時間字串轉UTC+8', function() {
        let r = [
            toDatetimeUTC8('2026-08-07T01:02:03Z'),
            toDatetimeUTC8('2026-08-06T16:00:00Z'),
            toDatetimeUTC8('2026-12-31T20:00:00Z'),
        ]
        let rr = ['2026-08-07 09:02:03', '2026-08-07 00:00:00', '2027-01-01 04:00:00']
        assert.strict.deepEqual(r, rr)
    })

    it('RFC822時間字串轉UTC+8', function() {
        let r = [
            toDatetimeUTC8('Fri, 07 Aug 2026 01:02:03 GMT'),
            toDatetimeUTC8('Fri, 07 Aug 2026 02:03:04 GMT'),
        ]
        let rr = ['2026-08-07 09:02:03', '2026-08-07 10:03:04']
        assert.strict.deepEqual(r, rr)
    })

    it('數值視為unix秒數轉UTC+8', function() {
        let r = [
            toDatetimeUTC8(1786000000),
            toDatetimeUTC8(1786000060),
        ]
        let rr = ['2026-08-06 15:06:40', '2026-08-06 15:07:40']
        assert.strict.deepEqual(r, rr)
    })

    it('Date物件轉UTC+8', function() {
        let r = toDatetimeUTC8(new Date('2026-08-07T01:02:03Z'))
        let rr = '2026-08-07 09:02:03'
        assert.strict.deepEqual(r, rr)
    })

    it('不受執行環境時區影響, 一律以UTC+8輸出', function() {
        //以UTC+0與UTC+8之等價時刻做交叉驗證, 兩者應得相同結果
        let r = [
            toDatetimeUTC8('2026-08-07T01:02:03Z'),
            toDatetimeUTC8('2026-08-07T09:02:03+08:00'),
        ]
        let rr = ['2026-08-07 09:02:03', '2026-08-07 09:02:03']
        assert.strict.deepEqual(r, rr)
    })

    it('數值字串為日期字串而非unix秒數, 不得解成1970年', function() {
        //wsemi之isnum對數值字串亦回true, 若以其做型別分派會使日期字串被誤當unix秒數
        let r = [
            toDatetimeUTC8('2024'),
            toDatetimeUTC8('20260807'),
            toDatetimeUTC8('2026-08-07'),
        ]
        let rr = ['2024-01-01 00:00:00', '2026-08-07 00:00:00', '2026-08-07 00:00:00']
        assert.strict.deepEqual(r, rr)
    })

    it('純日期字串視為UTC+8當日00:00:00, 不受執行環境時區位移日期', function() {
        //在UTC+14環境下若以當地時區解析, '2024'會位移為2023-12-31而跳年
        let r = [
            toDatetimeUTC8('2024'),
            toDatetimeUTC8('20260807'),
            toDatetimeUTC8('2026/08/07'),
        ]
        let rr = ['2024-01-01 00:00:00', '2026-08-07 00:00:00', '2026-08-07 00:00:00']
        assert.strict.deepEqual(r, rr)
    })

    it('帶時刻資訊者仍為絕對時點換算, 不套用保留當地時間', function() {
        let r = [
            toDatetimeUTC8('2026-08-07T01:02:03Z'),
            toDatetimeUTC8('Fri, 07 Aug 2026 01:02:03 GMT'),
            toDatetimeUTC8(1786000000),
        ]
        let rr = ['2026-08-07 09:02:03', '2026-08-07 09:02:03', '2026-08-06 15:06:40']
        assert.strict.deepEqual(r, rr)
    })

    it('無法解析或為空時回傳空字串', function() {
        let r = [
            toDatetimeUTC8('not-a-date'),
            toDatetimeUTC8(''),
            toDatetimeUTC8(0),
            toDatetimeUTC8(null),
            toDatetimeUTC8(undefined),
            toDatetimeUTC8({}),
            toDatetimeUTC8([]),
            toDatetimeUTC8('2026-08-07T09:02:03 (台北標準時間)'), //ISO寫法附括號註記無法解析
            toDatetimeUTC8('Aug 99, 2026'), //寫法屬未帶時區者但日期無法解析
        ]
        let rr = ['', '', '', '', '', '', '', '', '']
        assert.strict.deepEqual(r, rr)
    })

})
