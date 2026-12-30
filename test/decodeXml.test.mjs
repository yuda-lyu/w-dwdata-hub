import assert from 'assert/strict'
import decodeXml from '../src/decodeXml.mjs'
import encodeBig5 from './tools/encodeBig5.mjs'


//對應: README〈Options for fetchRSS〉編碼次序: BOM、HTTP標頭之charset、XML宣告之encoding、UTF-8; 標籤無法辨認者以UTF-8處理
describe('decodeXml', function() {

    //「中文」之GBK位元組
    let GBK = Buffer.from([0xD6, 0xD0, 0xCE, 0xC4])

    //「日本」之Shift_JIS位元組
    let SJIS = Buffer.from([0x93, 0xFA, 0x96, 0x7B])

    //xml, 以指定之宣告與內容位元組組成
    let xml = (decl, body) => Buffer.concat([Buffer.from(`${decl}<t>`, 'latin1'), body, Buffer.from('</t>')])

    //swap, UTF-16LE轉為UTF-16BE
    let swap = (buf) => Buffer.from(buf).swap16()

    //run, 回傳[標籤t之內容, 提示次數]
    let run = (buf, contentType) => {
        let n = 0
        let ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length)
        let s = decodeXml(ab, contentType, () => {
            n++
        })
        return [s.slice(s.indexOf('<t>') + 3, s.indexOf('</t>')), n]
    }

    it('依XML宣告之encoding解碼, 雙引號、單引號與大小寫皆可', function() {
        assert.deepEqual(run(xml('<?xml version="1.0" encoding="GBK"?>', GBK), ''), ['中文', 0])
        assert.deepEqual(run(xml('<?xml version=\'1.0\' encoding=\'gb2312\' ?>', GBK), ''), ['中文', 0])
        assert.deepEqual(run(xml('\n<?XML version="1.0" ENCODING = "Big5"?>', encodeBig5('中文')), ''), ['中文', 0])
        assert.deepEqual(run(xml('<?xml version="1.0" encoding="Shift_JIS"?>', SJIS), ''), ['日本', 0])
    })

    it('依標頭之charset解碼, 可加引號, 大小寫不分, 其後可接其他參數', function() {
        for (let ct of ['application/xml; charset=GBK', 'text/xml;charset="gbk"', 'text/xml; Charset=\'GBK\'', 'text/xml; charset = gbk ; q=1']) {
            assert.deepEqual(run(xml('<?xml version="1.0"?>', GBK), ct), ['中文', 0], ct)
        }
    })

    it('標頭與宣告不一致時以標頭為準; 標頭未給或為空者取宣告', function() {
        assert.deepEqual(run(xml('<?xml version="1.0" encoding="UTF-8"?>', GBK), 'text/xml; charset=GBK'), ['中文', 0])
        assert.deepEqual(run(xml('<?xml version="1.0" encoding="GBK"?>', Buffer.from('中文')), 'text/xml; charset=utf-8'), ['中文', 0])
        for (let ct of ['text/xml', 'text/xml; charset=', 'text/xml; charset=""', undefined]) {
            assert.deepEqual(run(xml('<?xml version="1.0" encoding="GBK"?>', GBK), ct), ['中文', 0], ct)
        }
    })

    it('BOM優先於標頭與宣告, 結果不含BOM', function() {
        let s = '<?xml version="1.0" encoding="GBK"?><t>中文</t>'
        let le = Buffer.from(s, 'utf16le')
        for (let buf of [
            Buffer.concat([Buffer.from([0xEF, 0xBB, 0xBF]), Buffer.from(s)]),
            Buffer.concat([Buffer.from([0xFF, 0xFE]), le]),
            Buffer.concat([Buffer.from([0xFE, 0xFF]), swap(le)]),
        ]) {
            assert.deepEqual(run(buf, 'text/xml; charset=Big5'), ['中文', 0])
            assert.equal(decodeXml(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length))[0], '<')
        }
    })

    it('開頭只有部分位元組與BOM相同者不視為BOM', function() {
        let cases = [
            [[0xEF, 0xBB, 0x41], 'ï»A'],
            [[0xEF, 0x41, 0xBF], 'ïA¿'],
            [[0x41, 0xBB, 0xBF], 'A»¿'],
            [[0x41, 0x41, 0xBF], 'AA¿'],
            [[0xEF, 0x41, 0x41], 'ïAA'],
            [[0xFF, 0x41], 'ÿA'],
            [[0x41, 0xFE], 'Aþ'],
            [[0xFE, 0x41], 'þA'],
            [[0x41, 0xFF], 'Aÿ'],
        ]
        for (let [bs, rr] of cases) {
            assert.equal(decodeXml(new Uint8Array(bs).buffer, 'text/xml; charset=windows-1252'), rr)
        }
    })

    it('宣告之encoding為空者視為未標示; 宣告須在開頭1024位元組以內', function() {
        assert.deepEqual(run(xml('<?xml version="1.0" encoding=""?>', Buffer.from('中文')), ''), ['中文', 0])

        //pad, 以空白使encoding之結尾引號為第n個位元組
        let pad = (n) => {
            let [a, b] = ['<?xml version="1.0"', 'encoding="GBK"']
            return `${a}${' '.repeat(n - a.length - b.length)}${b}?>`
        }
        assert.deepEqual(run(xml(pad(1024), GBK), ''), ['中文', 0])
        assert.notEqual(run(xml(pad(1025), GBK), '')[0], '中文')
    })

    it('無BOM而標頭為UTF-16者照標頭解碼', function() {
        let le = Buffer.from('<t>中文</t>', 'utf16le')
        assert.deepEqual(run(le, 'text/xml; charset=utf-16le'), ['中文', 0])
        assert.deepEqual(run(swap(le), 'text/xml; charset=utf-16be'), ['中文', 0])
    })

    it('標為UTF-16而內容實為單位元組編碼者略過該標示, 依序取其次者', function() {
        assert.deepEqual(run(xml('<?xml version="1.0" encoding="UTF-16"?>', Buffer.from('中文')), ''), ['中文', 0])
        assert.deepEqual(run(xml('<?xml version="1.0" encoding="GBK"?>', GBK), 'text/xml; charset=utf-16'), ['中文', 0])
    })

    it('標籤無法辨認者以UTF-8解碼並提示一次, 不改取次一來源', function() {
        assert.deepEqual(run(xml('<?xml version="1.0" encoding="x-none"?>', Buffer.from('中文')), ''), ['中文', 1])
        assert.deepEqual(run(xml('<?xml version="1.0" encoding="GBK"?>', Buffer.from('中文')), 'text/xml; charset=x-none'), ['中文', 1])
        let buf = xml('', Buffer.from('中文'))
        assert.equal(decodeXml(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), 'text/xml; charset=x-none'), '<t>中文</t>')
    })

    it('皆未標示者以UTF-8解碼; 內文中之encoding字樣不是宣告', function() {
        assert.deepEqual(run(xml('', Buffer.from('中文')), ''), ['中文', 0])
        assert.deepEqual(run(xml('<?xml version="1.0"?><a encoding="GBK"/>', Buffer.from('中文')), ''), ['中文', 0])
        assert.deepEqual(run(xml('<a/><?xml version="1.0" encoding="GBK"?>', Buffer.from('中文')), ''), ['中文', 0])
        assert.equal(decodeXml(new ArrayBuffer(0)), '')
    })

})
