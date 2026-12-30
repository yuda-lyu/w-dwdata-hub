import assert from 'assert/strict'
import readTagAttrs from '../src/readTagAttrs.mjs'


//對應: README〈Text fields〉連結與圖片網址接受雙引號、單引號與不加引號之寫法
describe('readTagAttrs', function() {

    //run, 自標籤名稱之後起讀, 回傳[屬性之名稱=值陣列, 標籤結尾之後之文字]
    let run = (html, pos) => {
        let { attrs, end } = readTagAttrs(html, pos)
        return [attrs.map((v) => `${v.name}=${v.value}`), end === -1 ? null : html.slice(end)]
    }

    it('屬性值可為雙引號、單引號或不加引號, 等號前後可有空白, 名稱轉為小寫', function() {
        assert.deepEqual(run('<a HREF="x y" title=\'a "b"\' id = z>t', 2), [['href=x y', 'title=a "b"', 'id=z'], 't'])
        assert.deepEqual(run('<a\nhref\n=\n"x"\n>t', 2), [['href=x'], 't'])
    })

    it('無值之屬性與空值者其值為空字串', function() {
        assert.deepEqual(run('<a disabled href="" x=>t', 2), [['disabled=', 'href=', 'x='], 't'])
    })

    it('引號內之大於符號不是標籤結尾', function() {
        assert.deepEqual(run('<a title="1>0" href=\'a>b\'>t', 2), [['title=1>0', 'href=a>b'], 't'])
    })

    it('自閉合標籤與無屬性者', function() {
        assert.deepEqual(run('<img src="a"/>t', 4), [['src=a'], 't'])
        assert.deepEqual(run('<img src=a />t', 4), [['src=a'], 't'])
        assert.deepEqual(run('<br/>t', 3), [[], 't'])
        assert.deepEqual(run('<a>t', 2), [[], 't'])
    })

    it('標籤未結束者end為-1, 已讀到之屬性照樣回傳', function() {
        assert.deepEqual(['<a href="x"', '<a href="x', '<a ', '<a'].map((v) => readTagAttrs(v, 2)), [
            { attrs: [{ name: 'href', value: 'x' }], end: -1 },
            { attrs: [{ name: 'href', value: '"x' }], end: -1 },
            { attrs: [], end: -1 },
            { attrs: [], end: -1 },
        ])
    })

    it('以等號起首或含引號之名稱照樣讀過而不停滯', function() {
        assert.deepEqual(run('<a =x "y" href="z">t', 2), [['=x=', '"y"=', 'href=z'], 't'])
    })

    it('長度隨輸入增加時, 屬性數成比例而不重複走訪', function() {
        for (let n of [100, 1000]) {
            let html = `<a ${'x="1" '.repeat(n)}>`
            let r = readTagAttrs(html, 2)
            assert.deepEqual([r.attrs.length, r.end], [n, html.length])
        }
    })

})
