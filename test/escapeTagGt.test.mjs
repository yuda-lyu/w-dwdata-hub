import assert from 'assert/strict'
import escapeTagGt from '../src/escapeTagGt.mjs'


//對應: README〈Text fields〉屬性值內之'>'不影響內文
describe('escapeTagGt', function() {

    it('屬性值內之大於符號改為實體, 雙引號與單引號皆同, 一個標籤可有多處', function() {
        let r = [
            escapeTagGt('<img alt="a>b" src="c.png">'),
            escapeTagGt(`<a title='1>0 >>' href="x">t</a>`),
            escapeTagGt('<P\nTITLE = "x>y">t</P>'),
        ]
        let rr = [
            '<img alt="a&gt;b" src="c.png">',
            `<a title='1&gt;0 &gt;&gt;' href="x">t</a>`,
            '<P\nTITLE = "x&gt;y">t</P>',
        ]
        assert.deepEqual(r, rr)
    })

    it('標籤以外之文字、結束標籤與無此情形之標籤不變', function() {
        let t = '1>0 && a < b<p class="x">c > d</p><br/><b>e</b>"f>g" i="j>k"<!-- h -->'
        assert.equal(escapeTagGt(t), t)
    })

    it('連續之標籤各自處理, 前後文字完整保留', function() {
        let r = escapeTagGt('前<i title=">">甲</i>中<b title=">">乙</b>後')
        assert.equal(r, '前<i title="&gt;">甲</i>中<b title="&gt;">乙</b>後')
    })

    it('屬性值內形如標籤之文字屬該屬性值, 不另作標籤', function() {
        let r = escapeTagGt('<a title="<b title=\'x\'>" id="y">t</a>')
        assert.equal(r, '<a title="<b title=\'x\'&gt;" id="y">t</a>')
    })

    it('引號未成對者以第一個大於符號為標籤結尾, 其後之文字不變', function() {
        let t = `<p title=it's>don't</p><p title="x>y`
        assert.equal(escapeTagGt(t), t)
    })

    it('標籤至文末仍未結束者自該處起不變, 其前之標籤照樣處理', function() {
        assert.equal(escapeTagGt('<i title=">">甲</i><img alt="a>" <b title=">"'), '<i title="&gt;">甲</i><img alt="a>" <b title=">"')
        assert.equal(escapeTagGt('<'), '<')
        assert.equal(escapeTagGt(''), '')
    })

    it('大量未結束之標籤不逐一重掃至文末', function() {
        this.timeout(10000)
        let t = '<img alt="'.repeat(40000)
        assert.ok(escapeTagGt(t) === t)
    })

})
