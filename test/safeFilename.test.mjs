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
        //上限以碼位計: 第200個碼位恰為表情符號者整個保留, 其後捨去
        let r = safeFilename('a'.repeat(199) + '\u{1F600}'.repeat(5))
        let rr = 'a'.repeat(199) + '\u{1F600}'
        assert.strict.deepEqual(r, rr)
        assert.ok(r.isWellFormed())
    })

    //size, 取碼位數、UTF-16碼元數與UTF-8位元組數
    let size = (s) => [Array.from(s).length, s.length, Buffer.byteLength(s, 'utf8')]

    it('同時不超過200個碼位與240個UTF-8位元組, 恰為上限者不截斷', function() {
        let vs = [
            'a'.repeat(200), 'a'.repeat(201),
            '字'.repeat(80), '字'.repeat(81), '字'.repeat(300),
            '\u{1F600}'.repeat(60), '\u{1F600}'.repeat(300),
            'é'.repeat(120), 'é'.repeat(121),
        ]
        let r = vs.map((v) => size(safeFilename(v)))
        let rr = [
            [200, 200, 200], [200, 200, 200],
            [80, 80, 240], [80, 80, 240], [80, 80, 240],
            [60, 120, 240], [60, 120, 240],
            [120, 120, 240], [120, 120, 240],
        ]
        assert.strict.deepEqual(r, rr)
        assert.strict.deepEqual(safeFilename(vs[2]), vs[2])
    })

    it('上限不以UTF-16碼元計: 碼元超過200而碼位與位元組未超過者不截斷', function() {
        //180個ascii字加15個表情符號: 195個碼位、210個碼元、240個位元組
        let v = 'a'.repeat(180) + '\u{1F600}'.repeat(15)
        assert.strict.deepEqual(size(v), [195, 210, 240])
        assert.strict.deepEqual(safeFilename(v), v)
    })

    it('截斷以使用者所見之一個字為單位, 不切開組合字元與表情序列', function() {
        let family = '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}\u200D\u{1F466}'
        let r = [
            safeFilename('a'.repeat(199) + 'e\u0301x'),
            safeFilename('a'.repeat(198) + 'e\u0301x'),
            safeFilename(family.repeat(100)),
        ]
        let rr = [
            'a'.repeat(199),
            'a'.repeat(198) + 'e\u0301',
            family.repeat(9),
        ]
        assert.strict.deepEqual(r, rr)
    })

    it('截斷時保留副檔名, 主檔名一個字也放不下者自開頭截斷', function() {
        let r = [
            safeFilename('a'.repeat(300) + '.md'),
            safeFilename('字'.repeat(300) + '.md'),
            safeFilename('a.' + 'b'.repeat(300)),
            safeFilename('字.' + 'b'.repeat(197)),
            safeFilename('字.' + '乙'.repeat(79)),
        ]
        let rr = [
            'a'.repeat(197) + '.md',
            '字'.repeat(79) + '.md',
            'a.' + 'b'.repeat(198),
            '字.' + 'b'.repeat(197),
            '字.' + '乙'.repeat(78),
        ]
        assert.strict.deepEqual(r, rr)
    })

    it('截斷後之結果再去尾端之點與空格, 並避開保留裝置名', function() {
        let r = [
            safeFilename('a'.repeat(198) + '. .b' + '字'.repeat(80)),
            safeFilename('字'.repeat(79) + '.. ' + '字'.repeat(80)),
            safeFilename('CON.' + 'b'.repeat(300)),
        ]
        let rr = [
            'a'.repeat(198),
            '字'.repeat(79),
            '_CON.' + 'b'.repeat(195),
        ]
        assert.strict.deepEqual(r, rr)
    })

    it('隨機字串(含代理字元對、組合字元、點與空格)之結果皆符合兩個上限且可再次套用而不變', function() {
        let units = ['a', '字', '\u{1F600}', 'e\u0301', '.', ' ', '/', 'é', '\u{1F468}\u200D\u{1F469}', '\n']
        let seed = 7
        let rnd = () => {
            seed = (Math.imul(seed, 1103515245) + 12345) >>> 0
            return seed / 4294967296
        }
        let bads = []
        for (let i = 0; i < 300; i++) {
            let n = 1 + Math.floor(rnd() * 260)
            let s = Array.from({ length: n }, () => units[Math.floor(rnd() * units.length)]).join('')
            let t = safeFilename(s)
            let [cps, , bs] = size(t)
            if (cps > 200 || bs > 240 || t === '' || /[. ]$/.test(t) || !t.isWellFormed() || safeFilename(t) !== t) {
                bads.push(JSON.stringify(s))
            }
        }
        assert.strict.deepEqual(bads, [])
    })

})
