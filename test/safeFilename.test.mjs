import assert from 'assert'
import safeFilename from '../src/safeFilename.mjs'


describe('safeFilename', function() {

    it('替換Windows與POSIX不允許之字元為底線', function() {
        let r = safeFilename('a\\b/c:d*e?f"g<h>i|j')
        let rr = 'a_b_c_d_e_f_g_h_i_j'
        assert.strict.deepEqual(r, rr)
    })

    it('保留中文與一般字元', function() {
        let r = safeFilename('葛兆光：禅宗与中国文化 (2026)')
        let rr = '葛兆光：禅宗与中国文化 (2026)'
        assert.strict.deepEqual(r, rr)
    })

    it('截斷至200字元', function() {
        let r = safeFilename('a'.repeat(300)).length
        let rr = 200
        assert.strict.deepEqual(r, rr)
    })

    it('非字串轉為字串處理; 無可用名稱者(空字串、null、undefined、點與空格)回傳unknown', function() {
        let r = [
            safeFilename(null),
            safeFilename(undefined),
            safeFilename(123),
            safeFilename(''),
            safeFilename('.'),
            safeFilename('..'),
            safeFilename('  '),
        ]
        let rr = ['unknown', 'unknown', '123', 'unknown', 'unknown', 'unknown', 'unknown']
        assert.strict.deepEqual(r, rr)
    })

    it('保留裝置名前加底線, 去尾端之點與空格, 控制字元換為底線', function() {
        let r = ['CON', 'nul.md', 'a.', 'end. ', 'a\nb\u0000c'].map(safeFilename)
        let rr = ['_CON', '_nul.md', 'a', 'end', 'a_b_c']
        assert.strict.deepEqual(r, rr)
    })

    it('斜線與反斜線換為底線而不取最末段', function() {
        let r = ['../a/b', 'C:\\x\\y'].map(safeFilename)
        let rr = ['.._a_b', 'C__x_y']
        assert.strict.deepEqual(r, rr)
    })

    it('截斷處為表情符號時不留下孤立之代理碼元', function() {
        let r = safeFilename('a'.repeat(199) + '\u{1F600}'.repeat(5))
        let rr = 'a'.repeat(199) + '\u{1F600}'
        assert.strict.deepEqual(r, rr)
        assert.ok(r.isWellFormed())
    })

})
