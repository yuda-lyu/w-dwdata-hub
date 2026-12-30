import assert from 'assert/strict'
import toOneLine from '../src/toOneLine.mjs'


//對應: README〈Text fields〉標題、作者、日期與來源等欄位皆為單行
describe('toOneLine', function() {

    it('含換行之連續空白收為一個空白, 去首尾空白', function() {
        let r = ['甲\n乙', '甲  \r\n\t 乙', ' \n甲\n\n乙\n ', '甲\r乙', '甲\u2028乙', '甲\u2029乙'].map(toOneLine)
        assert.deepEqual(r, ['甲 乙', '甲 乙', '甲 乙', '甲 乙', '甲 乙', '甲 乙'])
    })

    it('行內之空白照留', function() {
        let r = ['a  b', 'a\tb', 'a\u3000b', '  a  b  '].map(toOneLine)
        assert.deepEqual(r, ['a  b', 'a\tb', 'a\u3000b', 'a  b'])
    })

})
