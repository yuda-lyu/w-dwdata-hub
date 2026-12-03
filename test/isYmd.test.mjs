import assert from 'assert'
import isYmd from '../src/isYmd.mjs'
import runInTz from './tools/runInTz.mjs'


describe('isYmd', function() {

    it('年份0000~0099依格里曆判定, 不因兩位數年份被視為19xx而誤拒', function() {
        //對應: 日曆合法性依格里曆(wsemi之isday); 年0與4為閏年, 5與99非閏年
        let r = [
            isYmd('00000101'),
            isYmd('00000229'),
            isYmd('00040229'),
            isYmd('00500101'),
            isYmd('00991231'),
            isYmd('00050229'),
            isYmd('00990229'),
        ]
        let rr = [true, true, true, true, true, false, false]
        assert.strict.deepEqual(r, rr)
    })

    it('閏年、月末、跨年與上下限之邊界', function() {
        //對應: 另檢核日曆合法性
        let r = [
            isYmd('20240229'),
            isYmd('20250229'),
            isYmd('19000229'),
            isYmd('20260430'),
            isYmd('20260431'),
            isYmd('20260100'),
            isYmd('20260001'),
            isYmd('99991231'),
        ]
        let rr = [true, false, false, true, false, false, false, true]
        assert.strict.deepEqual(r, rr)
    })

    it('主機時區整日被跳過之日(Pacific/Apia之2011-12-30)仍為合法日期', function() {
        //對應: 日曆合法性不受執行環境時區影響
        let r = runInTz('Pacific/Apia', [-780, -780], new URL('../src/isYmd.mjs', import.meta.url), ['20111229', '20111230', '20111231'])
        let rr = [true, true, true]
        assert.strict.deepEqual(r, rr)
    })

    it('合法之YYYYMMDD字串為true', function() {
        let r = [
            isYmd('20260807'),
            isYmd('20000229'),
            isYmd('19110101'),
            isYmd('20261231'),
        ]
        let rr = [true, true, true, true]
        assert.strict.deepEqual(r, rr)
    })

    it('格式為8碼數字但日曆不存在之日期為false', function() {
        let r = [
            isYmd('20260230'),
            isYmd('20260231'),
            isYmd('20261301'),
            isYmd('20260732'),
            isYmd('20260000'),
            isYmd('21000229'),
        ]
        let rr = [false, false, false, false, false, false]
        assert.strict.deepEqual(r, rr)
    })

    it('非8碼數字格式為false', function() {
        let r = [
            isYmd('2026-08-07'),
            isYmd('2026080'),
            isYmd('202608071'),
            isYmd('2026080a'),
            isYmd(' 20260807'),
        ]
        let rr = [false, false, false, false, false]
        assert.strict.deepEqual(r, rr)
    })

    it('非有效字串為false', function() {
        let r = [
            isYmd(''),
            isYmd(null),
            isYmd(undefined),
            isYmd(20260807),
            isYmd({}),
            isYmd([]),
        ]
        let rr = [false, false, false, false, false, false]
        assert.strict.deepEqual(r, rr)
    })

})
