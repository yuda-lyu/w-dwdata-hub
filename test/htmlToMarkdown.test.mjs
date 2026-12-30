import assert from 'assert'
import htmlToMarkdown from '../src/htmlToMarkdown.mjs'


describe('htmlToMarkdown', function() {

    it('段落轉為空行分隔', function() {
        let r = htmlToMarkdown('<p>第一段</p><p>第二段</p>')
        let rr = '第一段\n\n第二段'
        assert.strict.deepEqual(r, rr)
    })

    it('粗體與斜體轉為Markdown標記', function() {
        let r = htmlToMarkdown('<p>a<b>粗</b>b<strong>體</strong>c<i>斜</i>d<em>體</em></p>')
        let rr = 'a**粗**b**體**c*斜*d*體*'
        assert.strict.deepEqual(r, rr)
    })

    it('標題轉為粗體段落', function() {
        let r = htmlToMarkdown('<h1>標題</h1><p>內文</p>')
        let rr = '**標題**\n\n內文'
        assert.strict.deepEqual(r, rr)
    })

    it('連結轉為Markdown連結, 無文字之連結被移除', function() {
        let r = [
            htmlToMarkdown('<p><a href="https://a.example/">連結</a></p>'),
            htmlToMarkdown('<p>x<a href="https://a.example/"></a>y</p>'),
        ]
        let rr = ['[連結](https://a.example/)', 'xy']
        assert.strict.deepEqual(r, rr)
    })

    it('br轉為換行', function() {
        let r = htmlToMarkdown('<p>一<br/>二<br>三</p>')
        let rr = '一\n二\n三'
        assert.strict.deepEqual(r, rr)
    })

    it('移除script、style與註解', function() {
        let r = htmlToMarkdown('<p>前</p><script>var a=1</script><style>.a{}</style><!--註解--><p>後</p>')
        let rr = '前\n\n後'
        assert.strict.deepEqual(r, rr)
    })

    it('解碼HTML實體並收斂多重空行', function() {
        let r = htmlToMarkdown('<p>a&amp;b</p><p></p><p></p><p>c</p>')
        let rr = 'a&b\n\nc'
        assert.strict.deepEqual(r, rr)
    })

    it('預設移除img, image為true時轉為Markdown圖片', function() {
        let r = [
            htmlToMarkdown('<p><img src="https://a.example/1.png" />文字</p>'),
            htmlToMarkdown('<p><img src="https://a.example/1.png" />文字</p>', { image: true }),
        ]
        let rr = ['文字', '![](https://a.example/1.png)文字']
        assert.strict.deepEqual(r, rr)
    })

    //check, 逐列比對[輸入,期望]
    let check = (list, opt) => {
        let r = list.map(([html]) => htmlToMarkdown(html, opt))
        let rr = list.map(([, v]) => v)
        assert.strict.deepEqual(r, rr)
    }

    it('div、li、tr、blockquote之結尾與br換行, 標題與段落之後空一行', function() {
        check([
            ['<div>甲</div><div>乙</div>', '甲\n乙'],
            ['<div class="a">甲</div>乙', '甲\n乙'],
            ['前<blockquote>引言</blockquote>後', '前引言\n後'],
            ['<blockquote><p>引言</p></blockquote>後', '引言\n\n後'],
            ['<h2>標題</h2>內文<br>下', '**標題**\n\n內文\n下'],
            ['前<h6 class="x">標題</h6>後', '前\n\n**標題**\n\n後'],
            ['<h3> &nbsp;<br></h3>後', '後'],
            ['<p>甲</p>乙<p>丙</p>', '甲\n\n乙丙'],
        ])
    })

    it('連續三個以上之換行收為兩個, 與stripHtml之規則相同', function() {
        check([
            ['<div>甲</div><div></div><div></div><div></div><div>乙</div>', '甲\n\n乙'],
            ['甲<br><br><br><br>乙', '甲\n\n乙'],
            ['<div><p>甲</p></div><div>乙</div>', '甲\n\n乙'],
        ])
    })

    it('清單項目各佔一行並以- 起首, 有序者亦同, 巢狀者不縮排', function() {
        check([
            ['<ul><li>甲</li><li>乙</li></ul>', '- 甲\n- 乙'],
            ['<ol class="n">\n  <li class="i">甲</li>\n  <li>乙</li>\n</ol>', '- 甲\n- 乙'],
            ['<ol><li>一<ul><li>內</li><li>外</li></ul></li><li>二</li></ol>', '- 一\n- 內\n- 外\n\n- 二'],
            ['前<ul><li>甲</li></ul>後', '前\n- 甲\n後'],
            ['<div>前</div> <ul>\t<li>甲</li></ul>', '前\n- 甲'],
            ['<ul><li><p>甲</p></li><li><p>乙</p></li></ul>', '- 甲\n\n- 乙'],
            ['<ul><li><b>甲</b>：a</li><li><a href="/x">乙</a></li></ul>', '- **甲**：a\n- [乙](/x)'],
        ])
    })

    it('沒有內容之清單項目不留標記', function() {
        check([
            ['<ul><li>甲</li><li></li><li> &nbsp;<br/></li><li><span></span></li><li>乙</li></ul>', '- 甲\n- 乙'],
            ['<ul><li></li></ul>', ''],
        ])
    })

    it('內文之&lt;li&gt;不視為清單標記', function() {
        check([
            ['<p>寫法為&lt;li&gt;甲</p>', '寫法為<li>甲'],
        ])
    })

    it('表格之每一列各佔一行, 儲存格之間為一個空白, 列末不留空白', function() {
        check([
            ['<table><tr><th>名</th><th>值</th></tr><tr><td>甲</td><td>1</td></tr></table>後', '名 值\n甲 1\n後'],
            ['<table>\n<tr class="r">\n<td class="c">甲</td>\n<td>1</td>\n</tr>\n<tr>\n<td>乙</td>\n<td>2</td>\n</tr>\n</table>', '甲 1\n乙 2'],
            ['<table><tr><td><p>甲</p></td><td><div>1</div></td><td>x<br></td></tr></table>', '甲 1 x'],
            ['<tr><td>甲<p>乙</p><br/> </td><td>1</td></tr>', '甲乙 1'],
            ['<tr><td>甲</td><td>乙</tr><tr><td>丙</td><td>丁', '甲 乙\n丙 丁'],
            ['<tr><td>甲<br            ></td><td>1</td></tr>', '甲 1'],
            ['<tr><td>甲</td><td>1</td></tr><tr><td></td><td>2</td></tr>', '甲 1\n2'],
            ['<tr><td>甲</td><td> </td><td>2</td></tr>', '甲 2'],
        ])
    })

    it('href與src接受雙引號、單引號與不加引號, 屬性值之實體解碼', function() {
        check([
            ['<a href=\'https://a.example/\'>連結</a>', '[連結](https://a.example/)'],
            ['<a class=x href=https://a.example/b target=_blank>連結</a>', '[連結](https://a.example/b)'],
            ['<a href = "https://a.example/c" >連結</a>', '[連結](https://a.example/c)'],
            ['<a href=\'/s?a=1&amp;b=2\'>連結</a>', '[連結](/s?a=1&b=2)'],
            ['<a href=/s?a=1&amp;b=2>連結</a>', '[連結](/s?a=1&b=2)'],
            ['<a title="a>b" href="/c">連結</a>', '[連結](/c)'],
            ['<A HREF="/d">連結</A>', '[連結](/d)'],
        ])
        check([
            ['<img src=\'a.png\' />', '![](a.png)'],
            ['<img src=a.png>', '![](a.png)'],
            ['<img alt=\'x\' src="a.png?x=1&amp;y=2"/>', '![](a.png?x=1&y=2)'],
            ['<img data-src="lazy.png">', '![](lazy.png)'],
            ['圖<img src="a.png">後', '圖![](a.png)後'],
            ['甲<img src="a.png"', '甲<img src="a.png"'],
        ], { image: true })
    })

    it('沒有網址之連結只留文字, 沒有網址之圖片不留標記', function() {
        check([
            ['x<a name="n">錨點</a>y', 'x錨點y'],
            ['x<a href="">空</a>y', 'x空y'],
            ['x<a href="/a">未結束', 'x未結束'],
            ['x<abbr href="/a">縮寫</abbr>y', 'x縮寫y'],
            ['<a href="/x"><span> </span></a>乙', '乙'],
        ])
        check([['x<img alt="a">y', 'xy'], ['x<img src="">y', 'xy']], { image: true })
    })

    it('連結包住區塊者, 區塊邊界移至連結之外, 連結文字內不留空行', function() {
        check([
            ['<a href="/a"><p>甲</p></a><a href="/b"><p>乙</p></a>', '[甲](/a)\n\n[乙](/b)'],
            ['<a href="/a"><div>甲</div></a>乙', '[甲](/a)\n乙'],
            ['<a href="/a"><p>甲</p><p>乙</p></a>', '[甲\n乙](/a)'],
            ['<a href="/a"><p>甲</p>\n<p>乙</p></a>', '[甲\n乙](/a)'],
            ['甲<a href="/x">乙</a>丙', '甲[乙](/x)丙'],
            ['甲<a href="/x"><h2>標題</h2></a>', '甲\n\n[**標題**](/x)'],
        ])
    })

    it('相鄰之標題與粗體段落各自成段, 同一行內相鄰之粗體標記仍互相抵銷', function() {
        assert.strict.deepEqual([
            htmlToMarkdown('<h2>甲</h2><h2>乙</h2>'),
            htmlToMarkdown('<h2>甲</h2>\n<p><strong>乙</strong>丙</p>'),
            htmlToMarkdown('<p><strong>甲</strong></p><p><strong>乙</strong></p>'),
            htmlToMarkdown('<p><strong>甲</strong> <strong>乙</strong></p>'),
        ], ['**甲**\n\n**乙**', '**甲**\n\n**乙**丙', '**甲**\n\n**乙**', '**甲乙**'])
    })

    it('粗體內只有空白或換行者不留標記, 其換行保留', function() {
        check([
            ['甲<b> </b>乙', '甲乙'],
            ['甲<strong><br></strong>乙', '甲\n乙'],
            ['甲<b><br><br></b>乙', '甲\n\n乙'],
            ['甲<b><span>&nbsp;</span></b>乙', '甲乙'],
            ['<b>甲</b><b>乙</b>', '**甲乙**'],
        ])
    })

    it('屬性值內之大於符號不使標籤提早結束, 屬性不成為內文', function() {
        let r = [
            htmlToMarkdown('<p>甲<img alt="a>b" src="a.png">乙</p>'),
            htmlToMarkdown('<p>甲<img alt="a>b" src="a.png">乙</p>', { image: true }),
            htmlToMarkdown('<h2 title=">">標題</h2><p title=">">段</p><ul><li title=">">項</li></ul>'),
            htmlToMarkdown('<a title="1>0" href="x?q=a>b">t</a>'),
        ]
        let rr = ['甲乙', '甲![](a.png)乙', '**標題**\n\n段\n\n- 項', '[t](x?q=a>b)']
        assert.strict.deepEqual(r, rr)
    })

    it('大量未結束之圖片不逐一重掃至文末', function() {
        this.timeout(10000)
        let r = htmlToMarkdown('<p>甲</p>' + '<img alt="'.repeat(10000), { image: true })
        assert.strict.equal(r.startsWith('甲\n\n<img alt="'), true)
    })

    it('非字串回傳空字串', function() {
        let r = [
            htmlToMarkdown(null),
            htmlToMarkdown(undefined),
            htmlToMarkdown(123),
        ]
        let rr = ['', '', '']
        assert.strict.deepEqual(r, rr)
    })

})
